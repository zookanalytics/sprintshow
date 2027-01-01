// The watcher that test/watched-device.ts starts for a test file. It creates a simulator
// device with `xcrun simctl create <arguments>`, and answers on fd 3 with a JSON line: the
// device's UDID and its own process id, or why the create failed. It then reads fd 3 until
// the file writes `done` on it, and ends. When fd 3 reads end-of-file first, the file's
// process has ended without finishing, so it deletes the device, removes the file's
// scratch dir, and ends.
//
//   node test/device-watcher.ts <scratch dir> <simctl create arguments...>

import { execFileSync } from 'node:child_process';
import { rmSync } from 'node:fs';
import { Socket } from 'node:net';

const [dir, ...create] = process.argv.slice(2);

// A stop that signals the test file's process tree, or its process group, reaches this
// process until it has left them, and would end it.
for (const signal of ['SIGTERM', 'SIGINT', 'SIGHUP'] as const) process.on(signal, () => {});

const file = new Socket({ fd: 3, readable: true, writable: true });
let udid = '';
let heard = '';

/** Delete the device, remove the scratch dir, and end. */
function cleanUp(): void {
  if (udid) {
    try {
      execFileSync('xcrun', ['simctl', 'delete', udid], { stdio: 'ignore' });
    } catch {
      // Nothing is left to tell: the file's process has ended.
    }
  }
  rmSync(dir, { recursive: true, force: true });
  process.exit(0);
}

file.on('data', (chunk) => {
  heard += chunk;
  if (heard.split('\n').includes('done')) process.exit(0);
});
file.on('end', cleanUp);
file.on('error', cleanUp);

try {
  udid = execFileSync('xcrun', ['simctl', 'create', ...create], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
  file.write(`${JSON.stringify({ udid, pid: process.pid })}\n`);
} catch (e) {
  const why = String((e as { stderr?: unknown }).stderr ?? '').trim().split('\n').filter(Boolean).pop() ?? (e as Error).message;
  file.write(`${JSON.stringify({ error: `xcrun simctl create: ${why}` })}\n`);
}
