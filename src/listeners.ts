// Whether the processes listening on a TCP port belong to one process group, so that a run
// that starts a `--serve` command can tell whether what answers on the port it waits on
// is the command's app (server.ts). Something else can answer there: a command that cannot
// take its port can exit or, as Vite does, move to the next one, and another server can
// take the port while the run waits. The command runs as the leader of a process group
// of its own, and what it starts stays in that group unless it leaves it, so a listener in
// the group is the command's.
//
// On macOS it asks lsof, which macOS ships, for each process that listens on the port, and
// lsof shows only the processes of the user the engine runs as. On Linux it reads /proc:
// /proc/net/tcp and tcp6 list every socket that listens in the engine's network
// namespace, whoever's it is, and the file descriptors of the group's processes say which
// of those sockets they hold. A host that is neither, or one whose lsof or /proc cannot be
// read, cannot say.

import { execFile } from 'node:child_process';
import { readdirSync, readFileSync, readlinkSync } from 'node:fs';
import path from 'node:path';

import { toolEnv } from './simulator.ts';

/**
 * Who listens on a port: `group` when process group `pgid` holds a listener there and no
 * process outside it holds one that the host shows, `other` when the group holds none or
 * another process holds one too.
 */
export type ListenerOwner = 'group' | 'other';

/** How long lsof has to answer. It reads every process the user runs, which takes it seconds on a loaded host, and a run whose lsof does not answer in time cannot say who listens. */
const LSOF_TIMEOUT_MS = 30_000;

/**
 * Who listens on TCP port `port`, measured against process group `pgid` (ListenerOwner),
 * or null when the host cannot say.
 */
export async function listenerOwner(port: number, pgid: number): Promise<ListenerOwner | null> {
  if (process.platform === 'darwin') return lsofOwner(port, pgid);
  if (process.platform === 'linux') return procOwner(port, pgid);
  return null;
}

/** The process groups lsof names as listening on TCP port `port`, or null when lsof cannot say. */
function lsofGroups(port: number): Promise<Set<number> | null> {
  return new Promise((resolve) => {
    execFile('lsof', ['-nP', `-iTCP:${port}`, '-sTCP:LISTEN', '-Fpg'], { env: toolEnv(), timeout: LSOF_TIMEOUT_MS, encoding: 'utf8' }, (err, stdout) => {
      // lsof exits 1, printing nothing, when no process it can see listens there.
      if (err && !((err as { code?: unknown }).code === 1 && !stdout)) return resolve(null);
      const groups = new Set<number>();
      for (const line of stdout.split('\n')) if (line.startsWith('g')) groups.add(Number(line.slice(1)));
      resolve(groups);
    });
  });
}

async function lsofOwner(port: number, pgid: number): Promise<ListenerOwner | null> {
  const groups = await lsofGroups(port);
  if (!groups) return null;
  return groups.has(pgid) && groups.size === 1 ? 'group' : 'other';
}

/** The inode of each socket that listens on TCP port `port` in the socket table `table`, as /proc/net/tcp and tcp6 print one. */
export function listeningInodes(table: string, port: number): string[] {
  const inodes: string[] = [];
  // A header line, then one line for each socket: its slot, local address, remote
  // address, state, queues, timer, retransmits, uid, timeout and inode, in hex where an
  // address or a state. An address is the IP, a colon and the port. State 0A is LISTEN.
  for (const line of table.split('\n').slice(1)) {
    const fields = line.trim().split(/\s+/);
    if (fields.length < 10) continue;
    const [, local, , state, , , , , , inode] = fields;
    if (state === '0A' && parseInt(local.slice(local.lastIndexOf(':') + 1), 16) === port) inodes.push(inode);
  }
  return inodes;
}

/** The process group of the process whose /proc/<pid>/stat is `stat`: its fifth field, the third after the command name in parentheses, which can hold spaces and parentheses. */
export function statGroup(stat: string): number {
  return Number(stat.slice(stat.lastIndexOf(')') + 1).trim().split(/\s+/)[2]);
}

/** Who listens on TCP port `port`, measured against process group `pgid`, read from the /proc at `root`, or null when it cannot be read. */
export function procOwner(port: number, pgid: number, root = '/proc'): ListenerOwner | null {
  const tables = ['tcp', 'tcp6'].flatMap((name) => {
    try {
      return [readFileSync(path.join(root, 'net', name), 'utf8')];
    } catch {
      return [];
    }
  });
  if (!tables.length) return null;
  const listening = tables.flatMap((table) => listeningInodes(table, port));
  let pids: string[];
  try {
    pids = readdirSync(root).filter((name) => /^\d+$/.test(name));
  } catch {
    return null;
  }
  const held = new Set<string>();
  // A process, or one of its descriptors, can end while it is read, and another user's
  // descriptors cannot be read.
  const read = <T>(act: () => T): T | null => {
    try {
      return act();
    } catch {
      return null;
    }
  };
  for (const pid of pids) {
    const stat = read(() => readFileSync(path.join(root, pid, 'stat'), 'utf8'));
    if (stat === null || statGroup(stat) !== pgid) continue;
    const fds = path.join(root, pid, 'fd');
    for (const fd of read(() => readdirSync(fds)) ?? []) {
      const socket = /^socket:\[(\d+)\]$/.exec(read(() => readlinkSync(path.join(fds, fd))) ?? '');
      if (socket) held.add(socket[1]);
    }
  }
  return listening.length > 0 && listening.every((inode) => held.has(inode)) ? 'group' : 'other';
}
