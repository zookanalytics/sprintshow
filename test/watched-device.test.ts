// Tests for a watched device (test/watched-device.ts), the live iOS tests' device, which
// goes with its scratch dir once the test file's process ends, however it ends. A holder
// process stands in for the test file, and a stand-in xcrun, first on PATH, records each
// command the watcher runs, so these need no simulator and run where the live tests skip.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn, spawnSync, type ChildProcess } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

// What `xcrun simctl create` printed with Xcode 27.0 on macOS 27.2.
const UDID = '0982D4E5-9D5A-481A-A330-93D998C7324A';
const CREATE = ['sprintshow-live-4242', 'com.apple.CoreSimulator.SimDeviceType.iPhone-18-Pro', 'com.apple.CoreSimulator.SimRuntime.iOS-27-0'];

/** A stand-in xcrun: it records its arguments, and prints a device's UDID for a create, as simctl does. */
const XCRUN = `#!/bin/sh
printf '%s\\n' "$*" >> "$XCRUN_RECORD"
if [ "$1 $2" = 'simctl create' ]; then echo ${UDID}; fi
`;

/**
 * A holder: it creates a watched device for the dir it is given, and prints the device's
 * UDID and its watcher's process id. Then it runs until it is killed, says it is done and
 * exits, or ends on its own without saying so, as its mode says.
 */
const HOLDER = `import { createWatchedDevice } from ${JSON.stringify(pathToFileURL(path.join(import.meta.dirname, 'watched-device.ts')).href)};
const [dir, mode, ...create] = process.argv.slice(2);
const device = await createWatchedDevice(dir, create);
console.log(JSON.stringify({ udid: device.udid, watcher: device.watcher }));
if (mode === 'wait') setInterval(() => {}, 1 << 30);
if (mode === 'done') {
  device.done();
  process.exit(0);
}
`;

interface Held {
  holder: ChildProcess;
  dir: string;
  udid: string;
  watcher: number;
  /** The commands the watcher has run, one per line. */
  commands(): string[];
}

/** Start a holder in `mode`, with the stand-in xcrun first on PATH, and run `fn` once it has its device. */
async function withHolder(mode: 'wait' | 'done' | 'end', fn: (held: Held) => Promise<void>): Promise<void> {
  const scratch = mkdtempSync(path.join(tmpdir(), 'sprintshow-test-'));
  const bin = path.join(scratch, 'bin');
  mkdirSync(bin);
  writeFileSync(path.join(bin, 'xcrun'), XCRUN, { mode: 0o755 });
  writeFileSync(path.join(scratch, 'holder.mjs'), HOLDER);
  const record = path.join(scratch, 'record');
  writeFileSync(record, '');
  const dir = path.join(scratch, 'watched');
  mkdirSync(dir);
  writeFileSync(path.join(dir, 'build'), 'what a run builds');
  // A process group of its own, so a kill of the group reaches the holder and whatever it
  // left in it.
  const holder = spawn(process.execPath, [path.join(scratch, 'holder.mjs'), dir, mode, ...CREATE], {
    detached: true,
    stdio: ['ignore', 'pipe', 'pipe'],
    env: { ...process.env, PATH: `${bin}${path.delimiter}${process.env.PATH ?? ''}`, XCRUN_RECORD: record },
  });
  let watcher = 0;
  try {
    let err = '';
    holder.stderr.on('data', (d) => (err += d));
    const line = await new Promise<string>((resolve, reject) => {
      let out = '';
      const timer = setTimeout(() => reject(new Error(`the holder printed no device within 10s: ${out}${err}`)), 10_000);
      holder.stdout.on('data', (d) => {
        out += d;
        if (out.includes('\n')) {
          clearTimeout(timer);
          resolve(out.slice(0, out.indexOf('\n')));
        }
      });
      holder.stdout.on('end', () => {
        clearTimeout(timer);
        reject(new Error(`the holder printed no device: ${out}${err}`));
      });
    });
    const printed = JSON.parse(line) as { udid: string; watcher: number };
    watcher = printed.watcher;
    await fn({ holder, dir, udid: printed.udid, watcher, commands: () => readFileSync(record, 'utf8').split('\n').filter(Boolean) });
  } finally {
    // A holder or a watcher that a failing test leaves running would outlive the file.
    const left = [holder.exitCode === null && holder.signalCode === null ? -(holder.pid as number) : 0, watcher && runs(watcher) ? watcher : 0];
    for (const pid of left.filter(Boolean)) {
      try {
        process.kill(pid, 'SIGKILL');
      } catch {
        // It ended since.
      }
    }
    rmSync(scratch, { recursive: true, force: true, maxRetries: 10 });
  }
}

/**
 * Whether process `pid` runs. One that has ended can stay a zombie until the process that
 * adopted it reaps it, which for a watcher is not the test's process.
 */
function runs(pid: number): boolean {
  const state = spawnSync('ps', ['-o', 'stat=', '-p', String(pid)], { encoding: 'utf8' }).stdout.trim();
  return state !== '' && !state.startsWith('Z');
}

/** The process id of `pid`'s parent. */
function parentOf(pid: number): number {
  return Number(spawnSync('ps', ['-o', 'ppid=', '-p', String(pid)], { encoding: 'utf8' }).stdout.trim());
}

/** Resolve once `check` holds, or fail naming `what` after `ms`. */
async function until(check: () => boolean, what: string, ms = 10_000): Promise<void> {
  const deadline = Date.now() + ms;
  while (!check()) {
    if (Date.now() > deadline) assert.fail(`${what} did not happen within ${ms / 1000}s`);
    await new Promise((r) => setTimeout(r, 50));
  }
}

test("a device whose test file's process is killed is deleted, and its scratch dir removed, though a stop's signals reached the watcher first", async () => {
  await withHolder('wait', async ({ holder, dir, udid, watcher, commands }) => {
    assert.equal(udid, UDID);
    assert.deepEqual(commands(), [`simctl create ${CREATE.join(' ')}`]);
    assert.notEqual(parentOf(watcher), holder.pid, "the watcher is not the holder's child");
    // What a stop sends every process in a run's tree: the watcher ignores it, and goes on
    // watching.
    for (const signal of ['SIGTERM', 'SIGINT', 'SIGHUP'] as const) process.kill(watcher, signal);
    await new Promise((r) => setTimeout(r, 300));
    assert.ok(runs(watcher), 'the watcher still runs');
    assert.deepEqual(commands(), [`simctl create ${CREATE.join(' ')}`], 'and has deleted nothing');
    assert.ok(existsSync(dir), 'nor removed the dir');

    process.kill(-(holder.pid as number), 'SIGKILL');
    await until(() => !existsSync(dir), 'the removal of the scratch dir');
    assert.deepEqual(commands(), [`simctl create ${CREATE.join(' ')}`, `simctl delete ${UDID}`]);
    await until(() => !runs(watcher), 'the end of the watcher');
  });
});

test('a device whose test file says it is done is left alone when the file exits at once', async () => {
  await withHolder('done', async ({ holder, dir, watcher, commands }) => {
    await until(() => holder.exitCode !== null || holder.signalCode !== null, 'the end of the holder');
    assert.equal(holder.exitCode, 0);
    await until(() => !runs(watcher), 'the end of the watcher');
    assert.deepEqual(commands(), [`simctl create ${CREATE.join(' ')}`], 'no delete');
    assert.ok(existsSync(dir), 'the dir stays');
  });
});

test('a test file that ends on its own without saying it is done is not kept running by its watcher, which deletes the device and removes the dir', async () => {
  await withHolder('end', async ({ holder, dir, watcher, commands }) => {
    await until(() => holder.exitCode !== null || holder.signalCode !== null, 'the end of the holder');
    assert.equal(holder.exitCode, 0);
    await until(() => !existsSync(dir), 'the removal of the scratch dir');
    assert.deepEqual(commands(), [`simctl create ${CREATE.join(' ')}`, `simctl delete ${UDID}`]);
    await until(() => !runs(watcher), 'the end of the watcher');
  });
});
