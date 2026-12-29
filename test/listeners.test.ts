// Tests for whether the processes listening on a port belong to one process group
// (listenerOwner in src/listeners.ts), against real servers: one a shell starts in a
// process group of its own, as a run starts a `--serve` command, and one in the test's own
// process. On macOS the answer is lsof's, and on Linux /proc's.
//
// A server that a command's shell starts listens for the command's group alone, and for
// no other group. Once another process listens on the same port too, at another address,
// the port is not the group's alone. A process's group is read from its stat line, whose
// command name can hold spaces and parentheses. A host that is neither macOS nor Linux
// cannot say.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn, type ChildProcess } from 'node:child_process';
import { once } from 'node:events';
import { readFileSync } from 'node:fs';
import { createServer, type AddressInfo, type ListenOptions, type Server } from 'node:net';

import { listenerOwner, listeningInodes, statGroup } from '../src/listeners.ts';

const LINUX = process.platform === 'linux';
const skip = LINUX || process.platform === 'darwin' ? false : 'only macOS and Linux say who listens on a port';

/**
 * Where two servers on one host can listen on one port. On macOS one can listen on the
 * loopback address beside another on every address. On Linux neither can, but both can
 * once each asks to share the port.
 */
function sharedListen(port: number, beside: boolean): ListenOptions {
  if (LINUX) return { port, host: '127.0.0.1', reusePort: true };
  return beside ? { port, host: '127.0.0.1' } : { port };
}

/** A server started by a shell in a process group of its own, as a run starts a `--serve` command, which prints its port once it listens. */
async function groupServer(): Promise<{ child: ChildProcess; port: number; stop(): void }> {
  const server = `const s = require('node:net').createServer(); s.listen(${JSON.stringify(sharedListen(0, false))}, () => console.log(s.address().port));`;
  // The shell starts the server as a process of its own, in the shell's group, and waits for it.
  const child = spawn(`${JSON.stringify(process.execPath)} -e ${JSON.stringify(server)} & wait`, { shell: true, detached: true, stdio: ['ignore', 'pipe', 'inherit'] });
  const [line] = (await once(child.stdout!, 'data')) as [Buffer];
  return { child, port: Number(line.toString().trim()), stop: () => process.kill(-(child.pid as number), 'SIGKILL') };
}

test("a server a command's shell starts listens for the command's process group alone, and not another group's", { skip }, async () => {
  const { child, port, stop } = await groupServer();
  try {
    assert.equal(await listenerOwner(port, child.pid as number), 'group');
    assert.equal(await listenerOwner(port, process.pid), 'other');
  } finally {
    stop();
  }
});

test('a port another process listens on too, at another address, is not the group\'s alone', { skip }, async () => {
  const { child, port, stop } = await groupServer();
  const beside: Server = createServer();
  try {
    await new Promise<void>((resolve, reject) => {
      beside.once('error', reject);
      beside.listen(sharedListen(port, true), resolve);
    });
    assert.equal((beside.address() as AddressInfo).port, port);
    assert.equal(await listenerOwner(port, child.pid as number), 'other');
  } finally {
    beside.close();
    stop();
  }
});

test('a port nothing listens on is no group\'s', { skip }, async () => {
  const probe = createServer();
  await new Promise<void>((resolve) => probe.listen(0, '127.0.0.1', resolve));
  const { port } = probe.address() as AddressInfo;
  await new Promise<void>((resolve) => probe.close(() => resolve()));
  assert.equal(await listenerOwner(port, process.pid), 'other');
});

test("a process's group is the third field after its command name, which can hold spaces and parentheses", { skip: LINUX ? false : 'only Linux has /proc' }, () => {
  const own = readFileSync('/proc/self/stat', 'utf8');
  assert.equal(statGroup(own), Number(own.split(' ')[4]), 'the stat line of a process whose name holds neither');
  // proc(5): the pid, the command name in parentheses, the state, the parent's pid, then the group.
  assert.equal(statGroup('4242 (a (b) c) S 1 4100 4100 0 -1 4194560 0 0 0 0'), 4100);
});

test('the sockets that listen on a port are read from the socket table, in hex, whatever the address', { skip: LINUX ? false : 'only Linux has /proc' }, async () => {
  const server = createServer();
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  try {
    const { port } = server.address() as AddressInfo;
    const table = readFileSync('/proc/net/tcp', 'utf8');
    const [inode] = listeningInodes(table, port);
    assert.ok(inode, `the table lists a socket listening on port ${port}`);
    const line = table.split('\n').find((l) => l.trim().split(/\s+/)[9] === inode) as string;
    assert.match(line, new RegExp(`^\\s*\\d+: 0100007F:${port.toString(16).toUpperCase().padStart(4, '0')} 00000000:0000 0A `));
    assert.deepEqual(listeningInodes(table, port + 1).filter((i) => i === inode), [], 'nor on another port');
  } finally {
    server.close();
  }
});
