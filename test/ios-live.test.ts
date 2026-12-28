// Live tests of an iOS app script: demos/ios.md, driven through Appium on a real iOS
// Simulator device, against the sample app (examples/sample-ios). They run where a capture
// of an iOS app can, on macOS with Xcode, an iOS Simulator runtime, and Appium and its
// runner app provisioned, and skip elsewhere with the reason, as CI's Linux runners do.
// There, test/ios.test.ts drives the surface against a stand-in.
//
// The first test does what a caller does with an app already running: it builds the
// sample, creates and boots a device of its own, installs and launches the app, and hands
// sprintshow the app's simulator URL as --base-url. The device is set dark first, so the
// run's light appearance and its putting the device back both show. sprintshow runs there
// with a copy of the active Xcode's folder whose Simulator UI app no process runs from, as
// on a host where nobody opened the UI, which is where Appium's driver restarts a device
// it is told to show in a window (simulatorUiRuns). The second hands
// sprintshow the sample's start command as --serve, which brings the app up on a device of
// its own and deletes the device once sprintshow stops it. The third connects to the app
// as a run does, and reads the addresses the runner app's servers listen on. The fourth
// relaunches the app and hands sprintshow its ports with --port, inside a sandbox that
// denies every other loopback port, as a caller that lets a run reach only the ports it
// chose does.
//
// Each run must save its MP4 and a PNG of each step, at the device's own size. The first
// two must leave the device as it was given: the app installed and running in the same
// process, no runner app, and its appearance and status bar as before.
//
// The file's device and its scratch dir go once the file's process ends, however it ends:
// after deletes them, and when the process ends before after has, such as at a stop of the
// run, the device's watcher does (watched-device.ts).

import { describe, test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import { chmodSync, existsSync, mkdirSync, readdirSync, readFileSync, symlinkSync, writeFileSync } from 'node:fs';
import { createServer, type AddressInfo } from 'node:net';
import path from 'node:path';

import { freePorts } from '../src/appium.ts';
import { parseDemoScript } from '../src/demo-script.ts';
import { connectIosApp } from '../src/ios.ts';
import { stepFileName } from '../src/screenshot.ts';
import { ffmpegBin, probeDuration } from '../src/ffmpeg.ts';
import { simulatorUiRuns, simulatorUrl, statusBarOverrides, toolEnv, userApps } from '../src/simulator.ts';
import { runnerApp, RUNNER_BUNDLE_NAME } from '../src/webdriveragent.ts';
import { launchBrowser, scratchDir, runCli, pngSize, pngPixels, REPO } from './browser-fixture.ts';
import { createWatchedDevice, type WatchedDevice } from './watched-device.ts';

const BUNDLE_ID = 'com.zookanalytics.sprintshow.SprintBoard';
const DEMO = path.join(REPO, 'demos', 'ios.md');
const STEPS = parseDemoScript(readFileSync(DEMO, 'utf8')).steps;

/** Run a tool with the environment the engine gives its iOS tools, and return what it printed. */
const tool = (command: string, args: string[]): string => execFileSync(command, args, { encoding: 'utf8', env: toolEnv(), stdio: ['ignore', 'pipe', 'pipe'] });
const simctl = (...args: string[]): string => tool('xcrun', ['simctl', ...args]);

interface Runtime {
  identifier: string;
  version: string;
  platform: string;
  isAvailable: boolean;
  supportedDeviceTypes: { identifier: string; name: string; productFamily: string }[];
}

/** The newest iOS Simulator runtime on this host, or null. */
function newestRuntime(): Runtime | null {
  const runtimes = (JSON.parse(simctl('list', 'runtimes', '--json')) as { runtimes: Runtime[] }).runtimes.filter((r) => r.platform === 'iOS' && r.isAvailable);
  return runtimes.sort((a, b) => a.version.localeCompare(b.version, undefined, { numeric: true })).pop() ?? null;
}

/** Why the live tests cannot run on this host, or false when they can. */
async function liveSkip(): Promise<string | false> {
  if (process.platform !== 'darwin') return 'needs macOS with Xcode and an iOS Simulator runtime';
  try {
    if (!newestRuntime()) return 'this host has no iOS Simulator runtime';
  } catch {
    return 'needs Xcode: `xcrun simctl` did not run';
  }
  try {
    await runnerApp();
  } catch (e) {
    return (e as Error).message;
  }
  if (!ffmpegBin()) return 'ffmpeg un-provisioned — `npm run provision:ffmpeg`';
  const { browser, skip } = await launchBrowser();
  await browser?.close();
  return skip;
}

const skip = await liveSkip();

/** A sandbox-exec profile that lets a process reach no loopback port but `ports`. */
function loopbackOnly(ports: number[]): string {
  return ['(version 1)', '(allow default)', '(deny network-outbound (remote ip "localhost:*"))', ...ports.map((p) => `(allow network-outbound (remote ip "localhost:${p}"))`)].join('\n');
}

/** Why this host cannot run a command inside a sandbox-exec profile, or false when it can. */
function sandboxSkip(): string | false {
  try {
    execFileSync('sandbox-exec', ['-p', loopbackOnly([]), 'true'], { stdio: 'ignore' });
    return false;
  } catch {
    return 'needs sandbox-exec, which macOS ships';
  }
}

/** The exit status of a node process, run as the last arguments of the command `prefix` names, that connects to loopback port `port`: 0 once it connects, 1 when it cannot. */
function reaches(prefix: string[], port: number): Promise<number | null> {
  const knock = `require('node:net').connect(${port}, '127.0.0.1').on('connect', () => process.exit(0)).on('error', () => process.exit(1))`;
  return new Promise((resolve, reject) => {
    const [command, ...rest] = [...prefix, process.execPath, '-e', knock];
    spawn(command, rest, { stdio: 'ignore' }).on('error', reject).on('close', resolve);
  });
}

/** The process the app runs in on device `udid`, or null when it is not running. */
function appProcess(udid: string): number | null {
  const line = simctl('spawn', udid, 'launchctl', 'list')
    .split('\n')
    .find((l) => l.includes(`UIKitApplication:${BUNDLE_ID}`));
  const pid = Number(line?.trim().split(/\s+/)[0]);
  return Number.isInteger(pid) && pid > 0 ? pid : null;
}

/** The addresses that the process listening on TCP port `port` listens on, as lsof names them, such as `127.0.0.1:8100` or `*:8100`. */
function listenerAddresses(port: number): string[] {
  const pids = tool('lsof', ['-nP', `-iTCP:${port}`, '-sTCP:LISTEN', '-t']).trim().split('\n');
  assert.equal(pids.length, 1, `one process listens on port ${port}: ${pids.join(', ')}`);
  return tool('lsof', ['-nP', '-a', '-p', pids[0], '-iTCP', '-sTCP:LISTEN', '-Fn'])
    .split('\n')
    .filter((l) => l.startsWith('n'))
    .map((l) => l.slice(1));
}

/** Check that a run saved its video, and a PNG of each step at the device's size, light as a run sets the appearance. */
async function checkOutputs(video: string, shots: string): Promise<void> {
  assert.ok(probeDuration(video) > 5, `${video} is a video of the walk`);
  assert.deepEqual(readdirSync(shots).sort(), STEPS.map((s) => stepFileName(s, STEPS.length)));
  const sizes = readdirSync(shots).map((f) => pngSize(path.join(shots, f)));
  for (const size of sizes) assert.deepEqual(size, sizes[0], 'every PNG is the device screen at its own size');
  assert.ok(sizes[0].height > sizes[0].width * 1.5, `a phone's screen in portrait, not the engine's frame: ${JSON.stringify(sizes[0])}`);
  // The board's background, below the summary: light, though the device was dark.
  const [[r, g, b]] = await pngPixels(path.join(shots, readdirSync(shots).sort()[0]), [{ x: Math.round(sizes[0].width / 2), y: Math.round(sizes[0].height * 0.6) }]);
  assert.ok(r > 200 && g > 200 && b > 200, `the run's appearance is light: rgb(${r},${g},${b})`);
}

/**
 * The environment of a run, made under `dir`, on a host whose Simulator UI does not run.
 * DEVELOPER_DIR names a copy of the active Xcode's folder whose parts and apps link to the
 * active Xcode's, so no process runs from its UI app's path. PATH leads with an `open`
 * that opens nothing, because a driver that restarts the device to show it opens the UI
 * first, and a run that did would otherwise open a window on the host.
 */
function withoutSimulatorUi(dir: string): Record<string, string> {
  const contents = path.dirname(process.env.DEVELOPER_DIR || tool('xcode-select', ['-p']).trim());
  const copy = path.join(dir, 'Xcode.app', 'Contents');
  mkdirSync(path.join(copy, 'Applications'), { recursive: true });
  for (const entry of readdirSync(contents)) {
    if (entry !== 'Applications') symlinkSync(path.join(contents, entry), path.join(copy, entry));
  }
  const apps = path.join(contents, 'Applications');
  for (const entry of existsSync(apps) ? readdirSync(apps) : []) symlinkSync(path.join(apps, entry), path.join(copy, 'Applications', entry));
  const bin = path.join(dir, 'bin');
  mkdirSync(bin);
  writeFileSync(path.join(bin, 'open'), '#!/bin/sh\nexit 0\n');
  chmodSync(path.join(bin, 'open'), 0o755);
  return { DEVELOPER_DIR: path.join(copy, 'Developer'), PATH: `${bin}${path.delimiter}${process.env.PATH ?? ''}` };
}

describe('an iOS app on a simulator, through Appium', { skip }, () => {
  const { dir, cleanup } = scratchDir();
  const app = path.join(dir, 'derived', 'Build', 'Products', 'Debug-iphonesimulator', 'SprintBoard.app');
  let device: WatchedDevice | null = null;
  let udid = '';
  let pid: number | null = null;

  before(async () => {
    // The device is created first, so its watcher also removes the build, should the run
    // end during it.
    const runtime = newestRuntime() as Runtime;
    const type = runtime.supportedDeviceTypes.find((t) => t.productFamily === 'iPhone');
    assert.ok(type, `iOS ${runtime.version} runs no iPhone`);
    device = await createWatchedDevice(dir, [`sprintshow-live-${process.pid}`, type.identifier, runtime.identifier]);
    udid = device.udid;
    tool('xcodebuild', [
      'build',
      '-project', path.join(REPO, 'examples', 'sample-ios', 'SprintBoard.xcodeproj'),
      '-scheme', 'SprintBoard',
      '-configuration', 'Debug',
      '-destination', 'generic/platform=iOS Simulator',
      '-derivedDataPath', path.join(dir, 'derived'),
      '-quiet',
      'CODE_SIGNING_ALLOWED=NO',
    ]);
    simctl('bootstatus', udid, '-b');
    simctl('install', udid, app);
    simctl('launch', udid, BUNDLE_ID);
    simctl('ui', udid, 'appearance', 'dark');
    pid = appProcess(udid);
    assert.ok(pid, 'the app runs');
  });

  after(() => {
    if (udid) simctl('delete', udid);
    cleanup();
    device?.done();
  });

  test('--base-url: an app already running is filmed with a PNG of each step, and the device is left as it was given, on a host whose Simulator UI does not run', async () => {
    const before = { appearance: simctl('ui', udid, 'appearance').trim(), overrides: statusBarOverrides(simctl('status_bar', udid, 'list')) };
    assert.deepEqual(before, { appearance: 'dark', overrides: [] });
    const noUi = withoutSimulatorUi(path.join(dir, 'no-ui'));
    assert.equal(await simulatorUiRuns(noUi), false, "no process runs from the copy of Xcode's Simulator UI");
    const out = path.join(dir, 'base-url');
    const run = await runCli(['run', DEMO, '--base-url', simulatorUrl({ udid, bundleId: BUNDLE_ID }), '--no-narrate', '--screenshots', path.join(out, 'shots'), '-o', path.join(out, 'ios.mp4')], { cwd: dir, env: { ...process.env, ...noUi, OPENAI_API_KEY: '' } });
    assert.equal(run.code, 0, run.stdout + run.stderr);
    assert.equal((run.stdout.match(/✓ proof held/g) ?? []).length, STEPS.length, run.stdout);
    await checkOutputs(path.join(out, 'ios.mp4'), path.join(out, 'shots'));

    assert.deepEqual({ appearance: simctl('ui', udid, 'appearance').trim(), overrides: statusBarOverrides(simctl('status_bar', udid, 'list')) }, before);
    assert.deepEqual((await userApps(udid)).filter((a) => a.name === RUNNER_BUNDLE_NAME), [], 'the runner app is removed');
    assert.ok((await userApps(udid)).some((a) => a.bundleId === BUNDLE_ID), 'the app is still installed');
    assert.equal(appProcess(udid), pid, 'the app runs in the process it ran in before');
  });

  test("--serve: the repo's command brings the app up on a device of its own, and the device is gone once the run ends", async () => {
    const out = path.join(dir, 'serve');
    const serve = `node ${JSON.stringify(path.join(REPO, 'examples', 'sample-ios', 'serve.mjs'))} ${JSON.stringify(app)}`;
    const run = await runCli(['run', DEMO, '--serve', serve, '--mode', 'proof', '--no-narrate', '--screenshots', path.join(out, 'shots'), '-o', path.join(out, 'ios.mp4')], { cwd: dir, env: { ...process.env, OPENAI_API_KEY: '' } });
    assert.equal(run.code, 0, run.stdout + run.stderr);
    const served = run.stdout.match(/app: ready at ios-simulator:\/\/([0-9A-F-]{36})\//)?.[1];
    assert.ok(served, run.stdout);
    assert.notEqual(served, udid);
    await checkOutputs(path.join(out, 'ios.mp4'), path.join(out, 'shots'));
    assert.ok(!simctl('list', 'devices').includes(served), `the command deleted its device ${served}`);
    assert.ok(existsSync(app), "the build the command took is the caller's, and stays");
  });

  test("the runner app's servers, for Appium's commands and for the frames, listen on the loopback interface only", async () => {
    const conn = await connectIosApp(simulatorUrl({ udid, bundleId: BUNDLE_ID }), () => {});
    try {
      const frames = Number(new URL(conn.frames).port);
      const listening = listenerAddresses(frames);
      const ports = new Set(listening.map((a) => Number(a.slice(a.lastIndexOf(':') + 1))));
      assert.ok(ports.has(frames) && ports.size >= 2, `a server for the commands and one for the frames: ${listening.join(', ')}`);
      assert.deepEqual(listening.filter((a) => !a.startsWith('127.0.0.1:')), [], `every server is on loopback: ${listening.join(', ')}`);
    } finally {
      await conn.close();
    }
  });

  test('--port: a run given its ports films the app in a sandbox that denies every other loopback port', { skip: sandboxSkip() }, async () => {
    // A launch of its own, with no task on the board: the --base-url run added some.
    simctl('terminate', udid, BUNDLE_ID);
    simctl('launch', udid, BUNDLE_ID);
    const ports = await freePorts(3);
    const sandbox = ['sandbox-exec', '-p', loopbackOnly(ports)];
    // The sandbox denies a loopback port it does not open: a server that answers outside it does not answer inside it.
    const outside = createServer();
    await new Promise<void>((resolve) => outside.listen(0, '127.0.0.1', resolve));
    try {
      const { port } = outside.address() as AddressInfo;
      assert.deepEqual([await reaches([], port), await reaches(sandbox, port)], [0, 1], `port ${port} answers outside the sandbox, and not inside it`);
    } finally {
      await new Promise<void>((resolve) => outside.close(() => resolve()));
    }

    const out = path.join(dir, 'port');
    const run = await runCli(['run', DEMO, '--base-url', simulatorUrl({ udid, bundleId: BUNDLE_ID }), '--port', ports.join(','), '--no-narrate', '--screenshots', path.join(out, 'shots'), '-o', path.join(out, 'ios.mp4')], { cwd: dir, env: { ...process.env, OPENAI_API_KEY: '' }, prefix: sandbox });
    assert.equal(run.code, 0, run.stdout + run.stderr);
    assert.match(run.stdout, new RegExp(`appium: server on http://127\\.0\\.0\\.1:${ports[0]}\n`), 'Appium listens on the first port');
    assert.equal((run.stdout.match(/✓ proof held/g) ?? []).length, STEPS.length, run.stdout);
    await checkOutputs(path.join(out, 'ios.mp4'), path.join(out, 'shots'));
  });
});
