// Tests for a video capture's working directory (makeCapturesDir in src/capture.ts), which
// both video drivers make for each run, and for `sprintshow run` and `assemble` over it.
//
// Each run makes a directory of its own in `.captures`, named for its video, the time it
// starts and six random characters, so two runs of one video that start in the same
// millisecond under one capture root never share one: a proof capture and a walkthrough of
// one video, started under a fixed clock, each keep or remove only their own. Making a
// run's directory gives a `.captures` that has no `.gitignore` one that ignores everything
// in it, the runs an older version left there included, and leaves a `.gitignore` already
// there as it is. So in a git checkout with no rule of its own for `.captures`, a run the
// CLI keeps shows nothing in `git status`, stages nothing with `git add -A`, and leaves a
// worktree that `git worktree remove` removes without `--force`. `--capture-root` makes
// `.captures` in the directory it names, the run names the working directory it keeps by
// a path from the directory it ran in, and `assemble` names the video it makes of a kept
// run for that run's video.
//
// The tests that capture need a headless Chromium and skip without one, and the
// walkthrough needs a real ffmpeg as well (see browser-fixture.ts and assemble.test.ts).
// A CLI run assembles over a stand-in ffmpeg. git runs with no configuration of the host's
// or the user's, so no ignore rule of theirs hides a run.

import { test, describe, after } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, readFileSync, realpathSync } from 'node:fs';
import path from 'node:path';

import { captureProof, capturedVideoName, makeCapturesDir } from '../src/capture.ts';
import { captureWalkthrough } from '../src/walkthrough.ts';
import { parseDemoScript } from '../src/demo-script.ts';
import { ffmpegBin } from '../src/ffmpeg.ts';
import { launchBrowser, scratchDir, serveSite, writeFiles, runCli, runDirs, stubFfmpeg } from './browser-fixture.ts';

const { browser, skip } = await launchBrowser();
after(() => browser?.close());

const needsFfmpeg = ffmpegBin() ? false : "ffmpeg un-provisioned (npm ≥12 blocks ffmpeg-static's install script) — `npm run provision:ffmpeg`";
const quiet = (): void => {};

const CARD_PAGE = '<!doctype html><div class="card">card</div>';
/** A one-step script on the card page, whose proof holds at once. */
const CARD = '# Demo: Card\n\n**Start:** `/card.html`\n\n## Steps\n\n1. **The card shows**\n   `waitFor .card`\n   _Prove:_ the card shows — `visible .card`\n';

/** The environment of a git that reads no configuration of the host's or the user's, and whose user ignore file would be in `home`, where there is none. */
function gitEnv(home: string): NodeJS.ProcessEnv {
  return {
    ...Object.fromEntries(Object.entries(process.env).filter(([name]) => !name.startsWith('GIT_'))),
    GIT_CONFIG_GLOBAL: '/dev/null',
    GIT_CONFIG_NOSYSTEM: '1',
    XDG_CONFIG_HOME: home,
    GIT_AUTHOR_NAME: 'sprintshow test',
    GIT_AUTHOR_EMAIL: 'test@example.com',
    GIT_COMMITTER_NAME: 'sprintshow test',
    GIT_COMMITTER_EMAIL: 'test@example.com',
  };
}

/** What `git <args>` run in `cwd` prints. Throws when git fails. */
function git(cwd: string, env: NodeJS.ProcessEnv, ...args: string[]): string {
  return execFileSync('git', args, { cwd, env, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
}

test("each run's working directory is its own, also beside a run of the same video that starts in the same millisecond, and is named for its video", (t) => {
  const { dir, cleanup } = scratchDir();
  try {
    const now = Date.now();
    t.mock.method(Date, 'now', () => now);
    const runs = [makeCapturesDir(path.join(dir, 'a', 'Board demo.mp4'), dir), makeCapturesDir(path.join(dir, 'b', 'board-demo.mp4'), dir)];
    assert.notEqual(runs[0], runs[1]);
    for (const run of runs) {
      assert.match(path.basename(run), new RegExp(`^board-demo-${now}-[A-Za-z0-9]{6}$`));
      assert.equal(capturedVideoName(run), 'board-demo');
    }
    assert.deepEqual(readdirSync(path.join(dir, '.captures')).sort(), ['.gitignore', ...runs.map((run) => path.basename(run))].sort());
    assert.equal(capturedVideoName(path.join(dir, '.captures', 'agent-run')), 'agent-run', 'a directory no run made keeps its own name');
  } finally {
    cleanup();
  }
});

test('a .captures with no .gitignore gets one that ignores the runs an older version left there, and one already there is left as it is', () => {
  const { dir, cleanup } = scratchDir();
  try {
    const env = gitEnv(dir);
    const repo = path.join(dir, 'repo');
    writeFiles(repo, { 'README.md': 'an app\n', '.captures/demo-1796018410000/manifest.json': '{}' });
    git(repo, env, 'init', '--quiet', '--initial-branch', 'main');
    assert.equal(git(repo, env, 'status', '--porcelain', '--untracked-files=all'), '?? .captures/demo-1796018410000/manifest.json\n?? README.md\n');
    makeCapturesDir('demo.mp4', repo);
    assert.equal(git(repo, env, 'status', '--porcelain', '--untracked-files=all'), '?? README.md\n');

    const own = path.join(dir, 'own');
    writeFiles(own, { '.captures/.gitignore': '!shared/\n' });
    makeCapturesDir('demo.mp4', own);
    assert.equal(readFileSync(path.join(own, '.captures', '.gitignore'), 'utf8'), '!shared/\n');
  } finally {
    cleanup();
  }
});

describe('a capture in a working directory of its own', { concurrency: true, skip }, () => {
  test('a proof capture and a walkthrough of one video, started in the same millisecond under one capture root, each keep or remove only their own', { skip: needsFfmpeg }, async (t) => {
    const site = await serveSite({ 'card.html': CARD_PAGE });
    const { dir, cleanup } = scratchDir();
    const context = await browser!.newContext();
    try {
      const demo = parseDemoScript(CARD);
      const page = await context.newPage();
      // Each driver makes its working directory before it first awaits, so both are named
      // under the fixed clock, and the clock is real again before either goes on.
      const now = Date.now();
      const clock = t.mock.method(Date, 'now', () => now);
      const proof = captureProof({ page, baseUrl: site.baseUrl, demo, outputPath: path.join(dir, 'proof', 'card.mp4'), noNarrate: true, captureRoot: dir, log: quiet });
      const walk = captureWalkthrough({ browser: browser!, baseUrl: site.baseUrl, demo, outputPath: path.join(dir, 'walk', 'card.mp4'), noNarrate: true, keep: true, captureRoot: dir, log: quiet });
      clock.mock.restore();
      const started = runDirs(dir).map((run) => path.basename(run));
      const [proofRun, walkRun] = await Promise.allSettled([proof, walk]);

      assert.equal(started.length, 2, `the two runs made ${started.join(', ')}`);
      for (const name of started) assert.match(name, new RegExp(`^card-${now}-`), 'both runs started in the same millisecond');
      assert.equal(proofRun.status, 'fulfilled', String(proofRun.status === 'rejected' && proofRun.reason));
      assert.equal(walkRun.status, 'fulfilled', String(walkRun.status === 'rejected' && walkRun.reason));
      if (proofRun.status !== 'fulfilled' || walkRun.status !== 'fulfilled') return;
      assert.equal(proofRun.value.failures + walkRun.value.failures, 0);
      assert.equal(proofRun.value.capturesDir, null, 'the proof capture kept no working directory');
      const kept = walkRun.value.capturesDir as string;
      assert.deepEqual(runDirs(dir), [kept], "the proof capture removed its own working directory, and the walkthrough's is still there");
      const files = readdirSync(kept);
      assert.ok(files.includes('manifest.json') && files.some((f) => f.endsWith('.webm')), `the walkthrough kept its recording and manifest: ${files.join(', ')}`);
      assert.deepEqual(files.filter((f) => f !== 'manifest.json' && !f.endsWith('.webm')), [], "the walkthrough's directory holds nothing of the proof capture's");
      assert.ok(existsSync(proofRun.value.outputPath) && existsSync(walkRun.value.outputPath), 'both videos are saved');
    } finally {
      await context.close();
      await site.close();
      cleanup();
    }
  });

  test('in a git checkout with no rule of its own for .captures, a run the CLI keeps shows nothing in git status, stages nothing, and leaves a worktree git removes without --force', async () => {
    const { dir, cleanup } = scratchDir();
    try {
      const env = gitEnv(dir);
      const repo = path.join(dir, 'repo');
      const tree = path.join(dir, 'tree');
      writeFiles(repo, { 'demo.md': CARD, 'site/card.html': CARD_PAGE });
      git(repo, env, 'init', '--quiet', '--initial-branch', 'main');
      git(repo, env, 'add', '--all');
      git(repo, env, 'commit', '--quiet', '--message', 'the demo');
      git(repo, env, 'worktree', 'add', '--quiet', '-b', 'demo', tree);

      const res = await runCli(['run', 'demo.md', '--serve-dir', 'site', '--mode', 'proof', '--no-narrate', '--keep', '-o', path.join(dir, 'card.mp4')], { cwd: tree, env: { ...env, FFMPEG_BIN: stubFfmpeg(dir), OPENAI_API_KEY: '' } });
      assert.equal(res.code, 0, `${res.stdout}${res.stderr}`);
      const [kept] = runDirs(tree);
      assert.ok(readdirSync(kept).includes('manifest.json'), 'the run kept its working directory in the checkout it ran in');

      assert.equal(git(tree, env, 'status', '--porcelain', '--untracked-files=all'), '');
      git(tree, env, 'add', '--all');
      assert.equal(git(tree, env, 'diff', '--cached', '--name-only'), '');
      git(repo, env, 'worktree', 'remove', tree);
      assert.equal(existsSync(tree), false);
    } finally {
      cleanup();
    }
  });

  test('--capture-root makes .captures in the directory it names, the run names the working directory it keeps, and assemble names its video for that run', async () => {
    const { dir, cleanup } = scratchDir();
    try {
      const app = path.join(dir, 'app');
      const elsewhere = path.join(dir, 'elsewhere');
      mkdirSync(elsewhere);
      writeFiles(app, { 'demo.md': CARD, 'site/card.html': CARD_PAGE });
      const env = { ...process.env, FFMPEG_BIN: stubFfmpeg(dir), OPENAI_API_KEY: '' };
      const res = await runCli(['run', 'demo.md', '--serve-dir', 'site', '--mode', 'proof', '--no-narrate', '--keep', '--capture-root', elsewhere, '-o', path.join(dir, 'Card.mp4')], { cwd: app, env });
      assert.equal(res.code, 0, `${res.stdout}${res.stderr}`);
      assert.deepEqual(readdirSync(app).sort(), ['demo.md', 'site'], 'the run made nothing where it ran');
      const [kept] = runDirs(elsewhere);
      const named = /^ {3}working dir kept: (.+)$/m.exec(res.stdout)?.[1];
      assert.ok(named, `the run names the working directory it kept: ${res.stdout}`);
      // The run names it by a path from the directory it ran in, as it names the video.
      assert.equal(realpathSync(path.resolve(realpathSync(app), named)), realpathSync(kept));

      // assemble makes no folder for the video it writes, so demos/ is made for it.
      mkdirSync(path.join(app, 'demos'));
      const assembled = await runCli(['assemble', kept, '--no-narrate'], { cwd: app, env });
      assert.equal(assembled.code, 0, `${assembled.stdout}${assembled.stderr}`);
      assert.deepEqual(readdirSync(path.join(app, 'demos')), ['card.mp4'], `assemble names the video for the run's: ${assembled.stdout}`);
    } finally {
      cleanup();
    }
  });
});
