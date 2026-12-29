// The server seam — where the demo's pages come from. Three ways, in precedence order:
//
//   • base-url   reuse a server already running (this run does not own it, so it is not
//                torn down);
//   • serve      spawn an arbitrary dev-server command and wait for it to answer, then
//                tear it down on exit (the generalization of a pinned `npm run dev`);
//   • serve-dir  serve a static directory with a built-in file server, so a demo of a
//                plain static app — and this package's own sample — runs with no external
//                process at all. It listens on the loopback interface only, so no other
//                host can fetch what it serves. It listens on a free port unless one is
//                named, so captures running side by side on one host each get their own
//                server. It refuses a named port that something already answers on,
//                whose loopback connections it would otherwise take.
//
// The start URL in the demo script is always just a path (+ query); the origin comes
// from whichever of these is in effect.
//
// An iOS app script's app comes the same two ways, through the same options
// (ensureIosApp). `--base-url` takes the simulator URL of an app already running on a
// booted device, ios-simulator://<device UDID>/<bundle id> (simulator.ts). `--serve` takes
// the repo's command that brings the app up on a simulator: the engine starts it, waits
// until it prints the app's simulator URL on its standard output, which says the app is up
// and where, and stops it once the run ends, as it does a dev server. An app is not served
// from a directory, so `--serve-dir` is refused. `--port` names a port for each server the
// run starts to drive the app, Appium's, WebDriverAgent's and its stream of the screen's
// frames (iosPorts), and they are checked before the app is brought up, which a command can
// take minutes to do. The command runs with the engine's environment less the keys the
// engine holds, as every tool the engine starts for an iOS app does.
// Stopping it stops its whole process group, which runs on after the command itself
// while anything it started does, and can take as long as deleting a device does. The
// engine waits until every process in the group has exited, and kills what is left of it
// after a minute.
//
// Each handle says how the run reached its app (Reach), for the record of each step beside
// a run's screenshots (step-record.ts). An app at `--base-url` is one its caller named. The
// built-in server over `--serve-dir`'s directory and an iOS app's `--serve` command are
// apps the run started, in the checkout it reads before they start (checkout.ts). A page's
// `--serve` command counts as started only when the command's process group alone listens
// on its port (listeners.ts). Otherwise the run found its app: something answered on the
// port before the run started anything, or a process outside the command listens there,
// such as another run's server that took the port first, or the host cannot say which
// process listens there.

import { spawn, type ChildProcess } from 'node:child_process';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { createReadStream, existsSync, statSync } from 'node:fs';
import path from 'node:path';
import { createInterface } from 'node:readline';
import type { Readable } from 'node:stream';

import { portAnswers } from './appium.ts';
import { readCheckout, type CheckoutRead } from './checkout.ts';
import { iosPorts } from './ios.ts';
import { listenerOwner } from './listeners.ts';
import { findSimulatorUrl, isSimulatorUrl, parseSimulatorUrl, simulatorUrl, toolEnv, SIMULATOR_URL_FORM } from './simulator.ts';

/** The port a `serve` command is polled on when no port is named. */
export const DEFAULT_PORT = 5173;

/**
 * The address the built-in static server listens on, and the host its base URL names.
 * `localhost` can name ::1 first, where another process can listen on the same port, so
 * the URL names this address and the browser reaches this server.
 */
const LOOPBACK = '127.0.0.1';

export interface ServeOptions {
  /** Reuse a running server at this origin, or an iOS app at this simulator URL; nothing is spawned or torn down. */
  baseUrl?: string | null;
  /** Shell command to spawn as the dev server (e.g. `npm run dev`), or that brings an iOS app up on a simulator and prints its URL. */
  serve?: string | null;
  /** Directory to serve with the built-in static file server. */
  serveDir?: string | null;
  /**
   * The loopback port of each server the run starts, a whole number from 1 to 65535. A
   * page script's run starts one, for `serve` or `serveDir`: a `serve` command binds the
   * port it chooses, so it is polled on DEFAULT_PORT unless this names another, and
   * `serveDir` listens on a free port the system assigns unless this names one. An iOS app
   * script's run starts Appium's server, WebDriverAgent's and its stream of the screen's
   * frames, and this names a port for each, in that order, or none, so each listens on a
   * free port the system assigns (iosPorts).
   */
  port?: number | readonly number[];
  /**
   * Working directory for the `serve` command (default: process cwd). The capture
   * commands also start a terminal script's shell here.
   */
  cwd?: string;
  /** Path polled for readiness of a spawned `serve` command (default `/`). */
  readyPath?: string;
  log?: (m: string) => void;
}

/** What a run started its app or shell with: a `--serve` command, the built-in server over `--serve-dir`'s directory, or a terminal script's shell. */
export type StartedBy = 'serve' | 'serve-dir' | 'shell';

/**
 * Why a run counts its app as one it found: something answered on `--serve`'s port before
 * the run started anything (`already-answering`), the command the run started holds no
 * listener on the port, or another process holds one there too (`other-listener`), or the
 * host cannot say who listens there (`listener-unknown`).
 */
export type FoundWhy = 'already-answering' | 'other-listener' | 'listener-unknown';

/**
 * How a run reached the app or shell its script drives. `started`: the run started it, by
 * `by`, in the checkout it read before starting it, or in a directory that gives no commit
 * and says why (checkout.ts). `named`: its caller named it, at `address`: a web app's
 * origin, or an iOS app's simulator URL, and null for an address that is neither. `found`:
 * an app answered at `address` that the run cannot tie to anything it started, for `why`.
 */
export type Reach =
  | ({ how: 'started'; by: StartedBy } & CheckoutRead)
  | { how: 'named'; address: string | null }
  | { how: 'found'; address: string; why: FoundWhy };

export interface ServerHandle {
  /** Origin the driver joins the start path onto, e.g. `http://localhost:5173`. */
  baseUrl: string;
  /** How the run reached the app: one it started, one its caller named, or one it found answering. */
  reach: Reach;
  /** Tear down anything this run started; a no-op for a reused base-url. */
  stop(): Promise<void>;
}

/**
 * How a run reached an app its caller named at `baseUrl`. The record keeps a web app's
 * origin, with no path, query, user or password, and an iOS app's simulator URL, and no
 * address for any other.
 */
export function namedReach(baseUrl: string): Reach {
  const app = parseSimulatorUrl(baseUrl);
  if (app) return { how: 'named', address: simulatorUrl(app) };
  let origin: string | null = null;
  try {
    origin = new URL(baseUrl).origin;
  } catch {
    origin = null;
  }
  return { how: 'named', address: origin && origin !== 'null' ? origin : null };
}

/** How a run reached what it starts by `by` in `dir`, read before it starts there (readCheckout). */
export async function startedReach(by: StartedBy, dir: string, { served = false } = {}): Promise<Reach> {
  return { how: 'started', by, ...(await readCheckout(dir, { served })) };
}

const sleep = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms));

/** True once a GET to `url` succeeds. */
async function serverUp(url: string): Promise<boolean> {
  try {
    return (await fetch(url, { method: 'GET' })).ok;
  } catch {
    return false;
  }
}

async function waitForServer(url: string, timeoutMs: number): Promise<boolean> {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (await serverUp(url)) return true;
    await sleep(250);
  }
  return false;
}

const MIME: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.mp3': 'audio/mpeg',
  '.mp4': 'video/mp4',
  '.txt': 'text/plain; charset=utf-8',
};

/** Minimal static file server: resolves within `root`, serves `index.html` for a directory, 404s the rest. */
function staticServer(root: string): Server {
  const abs = path.resolve(root);
  return createServer((req, res) => {
    let urlPath: string;
    try {
      urlPath = decodeURIComponent((req.url ?? '/').split('?')[0]);
    } catch {
      // A malformed percent-escape would otherwise throw and take the server down.
      res.writeHead(400, { 'content-type': 'text/plain' }).end('bad request');
      return;
    }
    let file = path.join(abs, urlPath);
    // Contain traversal: anything resolving outside root is a 403. The `+ sep` guard
    // keeps a sibling whose name shares the root's prefix (…/app-x vs …/app) out; the
    // root directory itself (file === abs) is allowed.
    if (file !== abs && !file.startsWith(abs + path.sep)) {
      res.writeHead(403).end('forbidden');
      return;
    }
    if (existsSync(file) && statSync(file).isDirectory()) file = path.join(file, 'index.html');
    if (!existsSync(file)) {
      res.writeHead(404, { 'content-type': 'text/plain' }).end('not found');
      return;
    }
    res.writeHead(200, { 'content-type': MIME[path.extname(file).toLowerCase()] ?? 'application/octet-stream' });
    createReadStream(file).pipe(res);
  });
}

/** The one port a page script's server takes from `port`, or undefined when it names none. Throws when it names more than one, or one no server can listen on. */
function pagePort(port: ServeOptions['port']): number | undefined {
  if (port === undefined) return undefined;
  const ports = typeof port === 'number' ? [port] : [...port];
  if (ports.length !== 1) throw new Error(`server: a page script's server listens on one port, so --port names one (got ${ports.join(',')})`);
  const [named] = ports;
  if (!(Number.isInteger(named) && named >= 1 && named <= 65535)) throw new Error(`server: the port must be a whole number from 1 to 65535 (got ${named})`);
  return named;
}

/**
 * Bring up the server the demo runs against and return a handle. Throws when none of
 * base-url / serve / serve-dir is given, since the driver has nowhere to point, and
 * when the port named is not one a server can listen on, or is more than one, or is one
 * that something already answers on for serve-dir.
 */
export async function ensureServer(opts: ServeOptions): Promise<ServerHandle> {
  const log = opts.log ?? ((m: string) => console.log(m));
  // Checked before anything is served or spawned. Past this point a bad port reaches
  // listen(), or a `serve` command is spawned and its readiness URL polled for 30s.
  const port = pagePort(opts.port);

  if (opts.baseUrl && isSimulatorUrl(opts.baseUrl)) {
    throw new Error(`server: ${opts.baseUrl} names an iOS app on a simulator, which a script that declares **Platform:** iOS drives; this script drives a page, at a web app's origin`);
  }

  if (opts.baseUrl) {
    const baseUrl = opts.baseUrl.replace(/\/$/, '');
    log(`server: using ${baseUrl}`);
    return { baseUrl, reach: namedReach(baseUrl), stop: async () => {} };
  }

  if (opts.serveDir) {
    if (port !== undefined) {
      // On macOS a listen on the loopback address succeeds beside a server on every
      // interface of the same port, and takes that server's loopback connections, so only
      // a connection shows that the port is taken. The system assigns no port that such a
      // server holds.
      let answers: boolean;
      try {
        answers = await portAnswers(port);
      } catch (e) {
        throw new Error(`server: cannot serve ${opts.serveDir}: port ${port}, which --port names, cannot be reached: ${(e as Error).message}`);
      }
      if (answers) throw new Error(`server: cannot serve ${opts.serveDir}: something already answers on port ${port}, which --port names; name a port nothing listens on`);
    }
    const reach = await startedReach('serve-dir', opts.serveDir, { served: true });
    const server = staticServer(opts.serveDir);
    // Port 0 asks the system for a free one. A listen that fails rejects the start,
    // instead of raising an 'error' event nothing handles.
    await new Promise<void>((resolve, reject) => {
      const fail = (e: Error): void => reject(new Error(`server: cannot serve ${opts.serveDir}: ${e.message}`));
      server.once('error', fail);
      server.listen(port ?? 0, LOOPBACK, () => {
        server.off('error', fail);
        resolve();
      });
    });
    const baseUrl = `http://${LOOPBACK}:${(server.address() as AddressInfo).port}`;
    log(`server: serving ${path.resolve(opts.serveDir)} at ${baseUrl}`);
    return { baseUrl, reach, stop: () => new Promise<void>((resolve) => server.close(() => resolve())) };
  }

  if (opts.serve) {
    const polled = port ?? DEFAULT_PORT;
    const baseUrl = `http://localhost:${polled}`;
    const ready = baseUrl + (opts.readyPath ?? '/');
    if (await serverUp(ready)) {
      log(`server: reusing what is already serving on :${polled}`);
      return { baseUrl, reach: { how: 'found', address: baseUrl, why: 'already-answering' }, stop: async () => {} };
    }
    const cwd = opts.cwd ?? process.cwd();
    const checkout = await readCheckout(cwd);
    log(`server: starting \`${opts.serve}\` on :${polled}…`);
    // Detached so the whole process group can be torn down (a dev server spawns children).
    const child = spawn(opts.serve, { cwd, stdio: 'ignore', detached: true, shell: true });
    child.unref();
    const ok = await waitForServer(ready, 30000);
    if (!ok) {
      stopChild(child);
      throw new Error(`server: \`${opts.serve}\` did not answer on ${ready} within 30s`);
    }
    log(`server: ready on :${polled}`);
    // The command leads a process group of its own (detached), which is where its server runs.
    const owner = child.pid === undefined ? null : await listenerOwner(polled, child.pid);
    let reach: Reach;
    if (owner === 'group') {
      reach = { how: 'started', by: 'serve', ...checkout };
    } else {
      reach = { how: 'found', address: baseUrl, why: owner === 'other' ? 'other-listener' : 'listener-unknown' };
      log(
        owner === 'other'
          ? `server: \`${opts.serve}\` does not listen on :${polled}, or another process listens there too, so what answers may not be the app it started`
          : `server: this host cannot say which process listens on :${polled}, so what answers there may not be the app \`${opts.serve}\` started`,
      );
    }
    return { baseUrl, reach, stop: async () => stopChild(child) };
  }

  throw new Error('no server: pass --base-url <url>, --serve "<command>", or --serve-dir <dir>');
}

/** How long an iOS app's `--serve` command has to print its app's simulator URL. Building the app and booting a device can take minutes. */
export const IOS_READY_TIMEOUT_MS = 600_000;
/** How long the processes of an iOS app's `--serve` command have to exit once told to stop, which can mean deleting its device, before they are killed. */
export const IOS_STOP_TIMEOUT_MS = 60_000;
/** How many of the last lines a `--serve` command printed are kept, for the message of one that fails. */
const OUTPUT_LINES = 5;

/**
 * Bring up the iOS app an iOS app script drives, and return a handle whose base URL is the
 * app's simulator URL: the app `baseUrl` names, already running, or the app a `serve`
 * command brings up and names by printing its simulator URL on a line of its standard
 * output. Throws when neither is given, when the URL is not a simulator URL, when the
 * command exits or runs out of time before it prints one, when `serveDir` is given, or
 * when `port` names other than a port for each server the run starts (iosPorts).
 * `readyTimeout` is how long the command has to print the URL (IOS_READY_TIMEOUT_MS by
 * default), and `stopTimeout` how long its processes have to exit once told to stop
 * before they are killed (IOS_STOP_TIMEOUT_MS by default).
 */
export async function ensureIosApp(opts: ServeOptions & { readyTimeout?: number; stopTimeout?: number }): Promise<ServerHandle> {
  const log = opts.log ?? ((m: string) => console.log(m));
  if (opts.serveDir) throw new Error(`server: an iOS app is not served from a directory; pass --base-url ${SIMULATOR_URL_FORM}, or --serve "<command>" that brings the app up and prints that URL`);
  iosPorts(opts.port);
  if (opts.baseUrl) {
    const app = parseSimulatorUrl(opts.baseUrl);
    if (!app) throw new Error(`server: an iOS app script takes its app's simulator URL, ${SIMULATOR_URL_FORM}, as --base-url (got "${opts.baseUrl}")`);
    log(`app: using ${simulatorUrl(app)}`);
    return { baseUrl: simulatorUrl(app), reach: namedReach(simulatorUrl(app)), stop: async () => {} };
  }
  if (opts.serve) return serveIosApp(opts.serve, opts.cwd ?? process.cwd(), opts.readyTimeout ?? IOS_READY_TIMEOUT_MS, opts.stopTimeout ?? IOS_STOP_TIMEOUT_MS, log);
  throw new Error(`no app: pass --base-url ${SIMULATOR_URL_FORM}, or --serve "<command>" that brings the app up and prints that URL`);
}

/** Start `command`, and resolve once it prints a simulator URL, with a handle that stops it and what it started. */
async function serveIosApp(command: string, cwd: string, readyTimeout: number, stopTimeout: number, log: (m: string) => void): Promise<ServerHandle> {
  const reach = await startedReach('serve', cwd);
  log(`app: starting \`${command}\`…`);
  // Detached, so its whole process group can be stopped: the command starts children.
  const child = spawn(command, { cwd, env: toolEnv(), stdio: ['ignore', 'pipe', 'pipe'], detached: true, shell: true });
  child.unref();
  const output: string[] = [];
  const keep = (line: string): void => {
    if (!line.trim()) return;
    output.push(line.trim());
    output.splice(0, Math.max(0, output.length - OUTPUT_LINES));
  };
  let found: string | null = null;
  // Each stream is read a whole line at a time, and its last line once the stream ends,
  // newline or none. A stream is read to its end, so a command that keeps printing never
  // blocks on a full pipe.
  const read = (stream: Readable | null, scan: boolean): void => {
    if (!stream) return;
    createInterface({ input: stream, crlfDelay: Infinity }).on('line', (line) => {
      keep(line);
      if (scan && !found) {
        const app = findSimulatorUrl(line);
        if (app) found = simulatorUrl(app);
      }
    });
  };
  read(child.stdout, true);
  read(child.stderr, false);
  let exit: string | null = null;
  // The command's last lines, its URL among them, can reach the engine after its exit, so
  // it has ended once its output is read to the end ('close'), not once it exits.
  child.once('close', (code, signal) => {
    exit = signal ? `was ended by ${signal}` : `exited ${code}`;
  });
  child.once('error', (e) => {
    exit = `could not start: ${e.message}`;
  });

  const stop = async (): Promise<void> => {
    if (!(await stopGroup(child, stopTimeout))) log(`app: what \`${command}\` started did not all exit within ${stopTimeout / 1000}s of SIGTERM, so what was left was killed`);
  };
  const said = (): string => (output.length ? `; its last output: ${output.join(' / ')}` : '');
  const deadline = Date.now() + readyTimeout;
  while (!found) {
    if (exit) {
      // What the command started can run on after it, its output sent elsewhere.
      await stop();
      throw new Error(`server: \`${command}\` ${exit} before it printed its app's simulator URL, ${SIMULATOR_URL_FORM}${said()}`);
    }
    if (Date.now() > deadline) {
      await stop();
      throw new Error(`server: \`${command}\` printed no simulator URL, ${SIMULATOR_URL_FORM}, within ${readyTimeout / 1000}s${said()}`);
    }
    await sleep(100);
  }
  log(`app: ready at ${found}`);
  return { baseUrl: found, reach, stop };
}

/**
 * Whether process group `pgid` still has a process in it. A group whose processes the
 * engine may not signal still has them.
 */
function groupAlive(pgid: number): boolean {
  try {
    process.kill(-pgid, 0);
    return true;
  } catch (e) {
    return (e as NodeJS.ErrnoException).code === 'EPERM';
  }
}

/**
 * Stop `child`'s process group with SIGTERM, and resolve once every process in it has
 * exited, or with SIGKILL to what is left of it `ms` later. Resolves whether SIGTERM ended
 * it. The group outlives `child` while anything `child` started runs, so it is the group
 * that is waited for.
 */
async function stopGroup(child: ChildProcess, ms: number): Promise<boolean> {
  const pgid = child.pid;
  if (!pgid) return true;
  stopChild(child);
  const deadline = Date.now() + ms;
  while (groupAlive(pgid) && Date.now() < deadline) await sleep(100);
  if (!groupAlive(pgid)) return true;
  try {
    process.kill(-pgid, 'SIGKILL');
  } catch {
    /* it has ended */
  }
  return false;
}

function stopChild(child: ChildProcess): void {
  if (!child?.pid) return;
  try {
    process.kill(-child.pid, 'SIGTERM'); // the process group
  } catch {
    try {
      child.kill('SIGTERM');
    } catch {
      /* ignore */
    }
  }
}
