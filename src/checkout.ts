// The git checkout a run starts its app or shell in, read so that the record of each step
// beside a run's screenshots (step-record.ts) can say which revision the run captured. A
// run starts an app or a shell in a directory: a `--serve` command's, the directory
// `--serve-dir` serves, an iOS app's start command's, or a terminal script's shell's. Its
// caller reads the checkout that directory lies in before anything starts there, since a
// running app or a terminal script can write into its own checkout, such as a dev server's
// generated files or a demo whose commands commit.
//
// It runs the host's git and changes nothing: `git --no-optional-locks` takes no lock on
// the index, which another process working in the checkout at the same time would trip
// on. git gets the engine's environment less the keys the engine holds, less the variables
// that would point it at a repository other than the directory's own, which
// `git rev-parse --local-env-vars` lists, and with its messages in English, which tell a
// directory in no checkout from one git refuses to read.
//
// It reads the commit HEAD names, whether a tracked file differs from it, staged or not,
// and how many paths `git status` lists as untracked and not ignored, where a directory
// that holds nothing tracked counts once. A new file the app serves or imports changes the
// app with no tracked file changed, so it counts. A file the repository ignores, such as
// node_modules, a .env file or a build's output, does not, since nearly every checkout has
// some. For a directory the run serves itself, it also reads whether the directory holds a
// file git does not track, an ignored one included, which the commit does not pin.
//
// A directory in no checkout, a host with no git, a checkout with no commit yet, and a
// checkout git refuses to read, such as one whose owner git does not trust, give no
// commit, and the read says which.

import { execFile } from 'node:child_process';
import { statSync } from 'node:fs';
import path from 'node:path';

import { toolEnv } from './simulator.ts';

/** The checkout a run started its app or shell in, as git read it before the app or shell started. */
export interface Checkout {
  /** The commit HEAD named, in full. */
  commit: string;
  /** Whether a tracked file differed from the commit, in the index or in the working tree. */
  changed: boolean;
  /** How many paths `git status` listed as untracked and not ignored. A directory that holds nothing tracked counts once. */
  untracked: number;
  /** The directory the run started in, from the checkout's root, its names joined by `/`, or '' for the root itself. */
  dir: string;
  /** For a directory the run served itself: whether it held a file git does not track, an ignored one included, such as a build's output. */
  servedUntracked?: boolean;
}

/**
 * Why a directory gives no commit: it lies in no git checkout (`not-a-checkout`), the host
 * has no git (`no-git`), its checkout has no commit yet (`no-commit`), or git refused to
 * read it (`unreadable`).
 */
export type NoCheckout = 'not-a-checkout' | 'no-git' | 'no-commit' | 'unreadable';

/** What reading a directory's checkout gives: the checkout, or why there is none. */
export type CheckoutRead = { checkout: Checkout } | { checkout: null; noCheckout: NoCheckout };

/** How long one git command has. A status of the largest repositories takes seconds, and one that runs past this gives no commit, as unreadable. */
const GIT_TIMEOUT_MS = 60_000;

/** What one git command gave: its standard output, or how it failed. */
type GitResult = { ok: true; out: string } | { ok: false; code: number | string | null; stderr: string };

/** Run git with `args` in `env`, and resolve with what it printed or how it failed. */
function runGit(args: string[], env: NodeJS.ProcessEnv): Promise<GitResult> {
  return new Promise((resolve) => {
    execFile('git', args, { env, timeout: GIT_TIMEOUT_MS, maxBuffer: 64 * 1024 * 1024, encoding: 'utf8' }, (err, stdout, stderr) => {
      if (!err) return resolve({ ok: true, out: stdout });
      resolve({ ok: false, code: (err as NodeJS.ErrnoException).code ?? null, stderr: String(stderr) });
    });
  });
}

let localVars: Promise<string[] | null> | null = null;

/** The variables git reads as local to a repository, such as GIT_DIR, or null when git cannot be run. */
function gitLocalVars(): Promise<string[] | null> {
  localVars ??= runGit(['rev-parse', '--local-env-vars'], toolEnv()).then((res) => (res.ok ? res.out.split('\n').filter(Boolean) : null));
  return localVars;
}

/**
 * Read the git checkout `dir` lies in, before anything starts there. Given `served`, also
 * read whether `dir`, a directory the run serves itself, holds a file git does not track.
 * Never throws: a directory that gives no commit says why.
 */
export async function readCheckout(dir: string, { served = false } = {}): Promise<CheckoutRead> {
  const none = (noCheckout: NoCheckout): CheckoutRead => ({ checkout: null, noCheckout });
  const abs = path.resolve(dir);
  let isDir = false;
  try {
    isDir = statSync(abs).isDirectory();
  } catch {
    isDir = false;
  }
  if (!isDir) return none('not-a-checkout');
  const local = await gitLocalVars();
  if (!local) return none('no-git');
  const env: NodeJS.ProcessEnv = toolEnv();
  for (const name of local) delete env[name];
  env.LC_ALL = 'C';
  const git = (...args: string[]): Promise<GitResult> => runGit(['-C', abs, '--no-optional-locks', ...args], env);

  // A directory inside a repository's .git, or a bare repository, is in no work tree.
  const where = await git('rev-parse', '--is-inside-work-tree', '--show-prefix');
  if (!where.ok) {
    if (where.code === 'ENOENT') return none('no-git');
    return none(/not a git repository/.test(where.stderr) ? 'not-a-checkout' : 'unreadable');
  }
  const [inside, prefix = ''] = where.out.split('\n');
  if (inside !== 'true') return none('not-a-checkout');
  const head = await git('rev-parse', '--verify', '--quiet', 'HEAD^{commit}');
  if (!head.ok) return none(head.code === 1 && !head.stderr.trim() ? 'no-commit' : 'unreadable');
  const status = await git('status', '--porcelain=v1', '-z', '--untracked-files=normal');
  if (!status.ok) return none('unreadable');
  const { changed, untracked } = statusCounts(status.out);
  const checkout: Checkout = { commit: head.out.trim(), changed, untracked, dir: prefix.replace(/\/$/, '') };
  if (served) {
    const others = await git('ls-files', '--others', '--directory', '--no-empty-directory', '-z');
    if (!others.ok) return none('unreadable');
    checkout.servedUntracked = others.out.length > 0;
  }
  return { checkout };
}

/**
 * Whether `git status --porcelain=v1 -z` printed a tracked file that differs, and how many
 * untracked paths it printed. Each entry is two status letters, a space and a path, ended
 * by a NUL, and a rename or a copy is followed by the path it came from, ended by another.
 */
export function statusCounts(out: string): { changed: boolean; untracked: number } {
  let changed = false;
  let untracked = 0;
  const entries = out.split('\0');
  for (let i = 0; i < entries.length; i++) {
    const xy = entries[i].slice(0, 2);
    if (!xy) continue;
    if (xy === '??') {
      untracked++;
    } else if (xy !== '!!') {
      changed = true;
      if (/[RC]/.test(xy)) i++;
    }
  }
  return { changed, untracked };
}
