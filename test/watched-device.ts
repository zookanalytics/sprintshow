// A simulator device for a test file that goes when the file's process goes, however it
// goes. A test file deletes its device and removes its scratch dir in its after hook, and a
// run that a stop ends first never runs it: Node's test runner ends a file's process on
// SIGTERM or SIGINT without it, nothing runs on a SIGKILL, and a signal handler of the
// file's own waits while the file blocks in a synchronous call, such as a build.
//
// So a process outside the file's process tree creates the device and watches the file
// (test/device-watcher.ts). The file's process holds the only other end of a socket pair
// with it, and the kernel closes that end when the process ends, however it ends, so the
// watcher learns of the end at once, with no process id the host could reuse and no poll.
// The watcher creates the device itself, so the device never exists without a watcher that
// knows its UDID.
//
// What it does not cover: the watcher ending first, such as at a host reboot, which shuts
// the device down but leaves it on disk, and a delete that fails. It also does not cover a
// process the file started that outlives the file, such as a build that runs on when a kill
// ends only the file's process. The device still goes then, but that process can write the
// scratch dir again after the watcher has removed it. Nothing notices any of these.

import { spawn } from 'node:child_process';
import { once } from 'node:events';
import type { Socket } from 'node:net';
import path from 'node:path';

import { toolEnv } from '../src/simulator.ts';

const WATCHER = path.join(import.meta.dirname, 'device-watcher.ts');

/** A device that a watcher deletes, with its test file's scratch dir, once the file's process ends without calling `done`, except in the cases this file's header names. */
export interface WatchedDevice {
  /** The device's UDID, as simctl prints it. */
  udid: string;
  /** The watcher's process id. */
  watcher: number;
  /** Say that the file has deleted the device and removed the scratch dir itself, so the watcher ends and leaves them. */
  done(): void;
}

/** The first line `stream` reads, once it has read it, after which the stream reads no more. */
function firstLine(stream: Socket): Promise<string> {
  return new Promise((resolve, reject) => {
    let text = '';
    const onData = (chunk: Buffer): void => {
      text += chunk;
      if (!text.includes('\n')) return;
      stream.off('data', onData).off('end', onEnd).off('error', reject).pause();
      resolve(text.slice(0, text.indexOf('\n')));
    };
    const onEnd = (): void => reject(new Error(`the device watcher ended before it answered${text ? `: ${text}` : ''}`));
    stream.on('data', onData).on('end', onEnd).on('error', reject);
  });
}

/**
 * Create a simulator device with `xcrun simctl create <create...>`, watched for this
 * process with `dir` as its scratch dir, as WatchedDevice says. `xcrun` runs with the
 * environment the engine gives its iOS tools (toolEnv).
 */
export async function createWatchedDevice(dir: string, create: string[]): Promise<WatchedDevice> {
  if (!path.isAbsolute(dir)) throw new Error(`a watched device's scratch dir is an absolute path, not ${dir}`);
  // /bin/sh starts the watcher in the background and ends, so the watcher's parent is the
  // process that adopts orphans, and `detached` puts it in a session and process group of
  // its own. So neither a stop that signals this process's tree nor one that signals its
  // process group reaches it. Its only descriptor from here is fd 3, so it holds none of
  // the pipes a test runner waits on.
  const sh = spawn('/bin/sh', ['-c', '"$@" &', 'sh', process.execPath, WATCHER, dir, ...create], { detached: true, stdio: ['ignore', 'ignore', 'ignore', 'pipe'], env: toolEnv() });
  const file = sh.stdio[3] as Socket;
  try {
    // Once sh has ended, the watcher is outside this process's tree.
    const [line] = await Promise.all([firstLine(file), once(sh, 'exit')]);
    const answer = JSON.parse(line) as { udid?: string; pid?: number; error?: string };
    if (answer.error || !answer.udid || !answer.pid) throw new Error(answer.error ?? `the device watcher answered ${line}`);
    // An error here means the watcher has ended, which leaves this process nothing to do
    // about it.
    file.on('error', () => {});
    // The socket stays open for as long as this process runs, and does not keep it running.
    file.unref();
    return { udid: answer.udid, watcher: answer.pid, done: () => void file.write('done\n') };
  } catch (e) {
    file.destroy();
    throw e;
  }
}
