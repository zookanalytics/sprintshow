// Tests for the read of the git checkout a run starts its app or shell in (readCheckout
// in src/checkout.ts), against repositories the host's git makes in scratch directories.
//
// It gives the commit HEAD names, from the checkout's root or a directory in it, and that
// directory from the root. A tracked file that differs from the commit, staged or not, a
// rename included, changes the checkout. An untracked path that is not ignored counts once,
// a directory of them once, and an ignored one not at all. A directory the run serves says
// whether it holds a file git does not track, an ignored one included. It takes no lock
// and writes nothing: the index is as it was, even once a tracked file's time has moved.
// A git variable of the engine's environment that names another repository does not move
// the read there. A path that is no directory, a directory in no checkout or inside a
// repository's .git, a checkout with no commit, one git cannot read and a host with no
// git give no commit, and say which.

import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFileSync, realpathSync, statSync, utimesSync, writeFileSync } from 'node:fs';
import path from 'node:path';

import { readCheckout, type CheckoutRead } from '../src/checkout.ts';
import { scratchDir, writeFiles, REPO } from './browser-fixture.ts';
import { commitAll, git, gitEnv } from './git-fixture.ts';

const home = scratchDir();
after(() => home.cleanup());
// readCheckout runs git in the engine's environment, which here is the test git's, and
// it looks for no repository above the scratch directories.
const env = gitEnv(home.dir);
for (const name of Object.keys(process.env)) if (!(name in env)) delete process.env[name];
Object.assign(process.env, env, { GIT_CEILING_DIRECTORIES: realpathSync(path.dirname(home.dir)) });

/** A repository in a scratch directory, with an app, a README and an ignore file, committed once. */
function repo(): { dir: string; commit: string; cleanup(): void } {
  const { dir, cleanup } = scratchDir();
  writeFiles(dir, { 'README.md': 'an app\n', 'app/index.html': '<main id="app">app</main>\n', '.gitignore': 'dist/\n*.log\n' });
  git(dir, env, 'init', '--quiet', '--initial-branch', 'main');
  return { dir, commit: commitAll(dir, env, 'the app'), cleanup };
}

/** The checkout a read gave, failing on a read that gave none. */
function checkoutOf(read: CheckoutRead): NonNullable<CheckoutRead['checkout']> {
  assert.ok(read.checkout, `the read gave a checkout: ${JSON.stringify(read)}`);
  return read.checkout;
}

test('a checkout gives the commit HEAD names and the directory from its root, with nothing changed or untracked, and its ignored files count for nothing', async () => {
  const r = repo();
  try {
    assert.deepEqual(await readCheckout(r.dir), { checkout: { commit: r.commit, changed: false, untracked: 0, dir: '' } });
    writeFiles(r.dir, { 'dist/bundle.js': 'built\n', 'app/debug.log': 'log\n' });
    assert.deepEqual(await readCheckout(path.join(r.dir, 'app')), { checkout: { commit: r.commit, changed: false, untracked: 0, dir: 'app' } });
  } finally {
    r.cleanup();
  }
});

test('a tracked file that differs, staged or not, or a staged rename, changes the checkout, and an untracked path counts once, a directory of them once', async () => {
  const r = repo();
  try {
    writeFileSync(path.join(r.dir, 'README.md'), 'an app, changed\n');
    assert.deepEqual(checkoutOf(await readCheckout(r.dir)), { commit: r.commit, changed: true, untracked: 0, dir: '' });
    git(r.dir, env, 'add', 'README.md');
    assert.equal(checkoutOf(await readCheckout(r.dir)).changed, true, 'a staged change');
    git(r.dir, env, 'reset', '--quiet', '--hard');

    // A rename's entry is followed by the path it came from, here one that reads as an untracked entry would.
    writeFiles(r.dir, { '?? odd.md': 'odd\n' });
    const odd = commitAll(r.dir, env, 'an odd name');
    git(r.dir, env, 'mv', '?? odd.md', 'odd.md');
    assert.match(git(r.dir, env, 'status', '--porcelain=v1'), /^R {2}"\?\? odd\.md" -> odd\.md$/m, 'git reads the move as a rename');
    assert.deepEqual(checkoutOf(await readCheckout(r.dir)), { commit: odd, changed: true, untracked: 0, dir: '' }, 'the path a rename came from is not read as an entry of its own');
    git(r.dir, env, 'reset', '--quiet', '--hard');

    writeFiles(r.dir, { 'new.html': 'new\n', 'extra/a.txt': 'a\n', 'extra/b.txt': 'b\n' });
    assert.deepEqual(checkoutOf(await readCheckout(r.dir)), { commit: odd, changed: false, untracked: 2, dir: '' });
  } finally {
    r.cleanup();
  }
});

test('a directory the run serves says whether it holds a file git does not track, an ignored one included', async () => {
  const r = repo();
  try {
    const app = path.join(r.dir, 'app');
    assert.equal(checkoutOf(await readCheckout(app, { served: true })).servedUntracked, false);
    assert.equal('servedUntracked' in checkoutOf(await readCheckout(app)), false, 'a directory the run does not serve is not asked');
    writeFiles(r.dir, { 'app/dist/bundle.js': 'built\n', 'new.html': 'outside what is served\n' });
    assert.deepEqual(checkoutOf(await readCheckout(app, { served: true })), { commit: r.commit, changed: false, untracked: 1, dir: 'app', servedUntracked: true });
    writeFiles(r.dir, { 'dist/index.html': 'built\n' });
    assert.equal(checkoutOf(await readCheckout(path.join(r.dir, 'dist'), { served: true })).servedUntracked, true, 'a directory git ignores as a whole');
  } finally {
    r.cleanup();
  }
});

test('the read takes no lock and writes nothing, so the index is as it was once a tracked file has a new time', async () => {
  const r = repo();
  try {
    const index = path.join(r.dir, '.git', 'index');
    // git status refreshes the index when a tracked file's time no longer matches the one it holds.
    const later = new Date(Date.now() + 60_000);
    utimesSync(path.join(r.dir, 'README.md'), later, later);
    const before = { bytes: readFileSync(index), mtime: statSync(index).mtimeMs };
    assert.equal(checkoutOf(await readCheckout(r.dir)).changed, false, 'a file with a new time and the same content is unchanged');
    assert.deepEqual(readFileSync(index), before.bytes);
    assert.equal(statSync(index).mtimeMs, before.mtime);
  } finally {
    r.cleanup();
  }
});

test("a git variable of the engine's environment that names another repository does not move the read there", async () => {
  const r = repo();
  const other = repo();
  try {
    writeFileSync(path.join(other.dir, 'README.md'), 'another app, changed\n');
    process.env.GIT_DIR = path.join(other.dir, '.git');
    process.env.GIT_WORK_TREE = other.dir;
    assert.deepEqual(await readCheckout(r.dir), { checkout: { commit: r.commit, changed: false, untracked: 0, dir: '' } });
  } finally {
    delete process.env.GIT_DIR;
    delete process.env.GIT_WORK_TREE;
    other.cleanup();
    r.cleanup();
  }
});

test('a path that is no directory, a directory in no checkout or inside .git, a checkout with no commit and one git cannot read give no commit, and say which', async () => {
  const r = repo();
  const bare = scratchDir();
  const fresh = scratchDir();
  try {
    assert.deepEqual(await readCheckout(path.join(r.dir, 'README.md')), { checkout: null, noCheckout: 'not-a-checkout' });
    assert.deepEqual(await readCheckout(path.join(r.dir, 'missing')), { checkout: null, noCheckout: 'not-a-checkout' });
    assert.deepEqual(await readCheckout(bare.dir), { checkout: null, noCheckout: 'not-a-checkout' });
    assert.deepEqual(await readCheckout(path.join(r.dir, '.git')), { checkout: null, noCheckout: 'not-a-checkout' });
    git(fresh.dir, env, 'init', '--quiet', '--initial-branch', 'main');
    writeFiles(fresh.dir, { 'index.html': 'not committed\n' });
    assert.deepEqual(await readCheckout(fresh.dir), { checkout: null, noCheckout: 'no-commit' });
    writeFileSync(path.join(r.dir, '.git', 'index'), 'not an index');
    assert.deepEqual(await readCheckout(r.dir), { checkout: null, noCheckout: 'unreadable' });
  } finally {
    fresh.cleanup();
    bare.cleanup();
    r.cleanup();
  }
});

test('a host with no git gives no commit, and says so', () => {
  const r = repo();
  try {
    const script = `const { readCheckout } = await import(${JSON.stringify(path.join(REPO, 'src', 'checkout.ts'))}); console.log(JSON.stringify(await readCheckout(${JSON.stringify(r.dir)})));`;
    const res = spawnSync(process.execPath, ['--input-type=module', '--eval', script], { env: { ...process.env, PATH: path.join(r.dir, 'no-tools-here') }, encoding: 'utf8' });
    assert.equal(res.status, 0, res.stderr);
    assert.deepEqual(JSON.parse(res.stdout), { checkout: null, noCheckout: 'no-git' });
  } finally {
    r.cleanup();
  }
});
