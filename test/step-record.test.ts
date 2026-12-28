// Tests for the record of each step a run writes beside its screenshots
// (src/step-record.ts): what the claim of a screenshot directory does with it
// (stepScreenshots in src/screenshot.ts), and what `sprintshow run` writes, in
// repositories the tests make.
//
// The record sits beside the directory, at its path with .steps.json added, and the
// directory holds the run's PNGs alone. The claim removes the record an earlier run left
// there before it saves anything, and fails, making nothing, when it cannot. A record
// that cannot be written fails the save, and discarding a capture removes the record it
// wrote.
//
// Two runs of one script at two commits, each from a worktree of its own with a `--serve`
// command, record the same script digest, the commit each started its app at, and how
// each step came out there. A run records a checkout whose tracked files differ, its
// untracked files, and whether the directory it serves holds one. A run whose port
// something already answers on records its app as found, and one at `--base-url` as named,
// at its origin. A terminal script's run records the checkout its shell started in as it
// was before the script's commands ran, and its text record's name. Each outcome a step and
// a check can have is recorded, and a step with no machine check is not passed. A check's
// sentence is its line as the script writes it, code spans and bold markers included. The
// record holds no absolute path, no command line, and no user, password or query of a URL.
//
// The tests need a headless Chromium and skip without one (see browser-fixture.ts).

import { test, describe, after } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readdirSync, readFileSync, realpathSync, writeFileSync } from 'node:fs';
import { createServer, type Server } from 'node:http';
import { createRequire } from 'node:module';
import type { AddressInfo } from 'node:net';
import path from 'node:path';

import { parseDemoScript } from '../src/demo-script.ts';
import { stepScreenshots } from '../src/screenshot.ts';
import { stepEntry, stepRecordPath, type StepRecord } from '../src/step-record.ts';
import type { StepProof } from '../src/browser.ts';
import { launchBrowser, scratchDir, writeFiles, runCli } from './browser-fixture.ts';
import { commitAll, git, gitEnv } from './git-fixture.ts';

const { browser, skip } = await launchBrowser();
after(() => browser?.close());

const quiet = (): void => {};
const PACKAGE = createRequire(import.meta.url)('../package.json') as { name: string; version: string };
/** A page's surface, which holds nothing and whose stills the page gives. */
const PAGE = { settle: async () => {}, close: async () => {} };

/** The record beside the screenshots in `dir`. */
function recordOf(dir: string): StepRecord {
  return JSON.parse(readFileSync(stepRecordPath(dir), 'utf8')) as StepRecord;
}

/** The SHA-256 of `file`'s bytes. */
function sha256(file: string): string {
  return createHash('sha256').update(readFileSync(file)).digest('hex');
}

/** `n` ports nothing listened on a moment ago, on any address, each another. */
async function freePorts(n: number): Promise<number[]> {
  const probes = Array.from({ length: n }, () => createServer());
  await Promise.all(probes.map((p) => new Promise<void>((resolve) => p.listen(0, resolve))));
  const ports = probes.map((p) => (p.address() as AddressInfo).port);
  await Promise.all(probes.map((p) => new Promise<void>((resolve) => p.close(() => resolve()))));
  return ports;
}

/** The board's page, which reads `text`. */
const page = (text: string): string => `<!doctype html><body style="margin:0;background:#fff"><main id="app">${text}</main></body>`;

/** A dev server, as a `--serve` command starts one: it serves the board's page on the port it is given. */
const DEV_SERVER = `import { readFileSync } from 'node:fs';
import { createServer } from 'node:http';
createServer((req, res) => res.end(readFileSync('site/index.html'))).listen(Number(process.argv[2]));
`;

/** A script whose second step fails while the board reads one, and passes once it reads two. */
const BOARD = `# Demo: The board

**Start:** \`/\`

## Steps

1. **The board shows**
   _Prove:_ the board shows — \`visible #app\`

2. **The board reads two**
   _Fail if:_ \`#app\` still reads **one** — \`text #app ~ "one"\`
`;

test("a check's sentence is its line as the script writes it, code spans and bold markers included, beside its assertion", () => {
  const [step] = parseDemoScript('# Demo: X\n\n**Terminal:** 60x10\n\n## Steps\n\n1. **Tests pass**\n   `run npm test`\n   _Prove:_ `npm test` reports **no** failures — `screen ~ "passing"`\n').steps;
  const proof: StepProof = { proved: true, manual: false, reason: '', checks: [{ check: 'prove', outcome: 'passed' }] };
  assert.deepEqual(stepEntry('shots', step, path.join('shots', '01-tests-pass.png'), proof).checks, [{ check: 'prove', sentence: '`npm test` reports **no** failures — `screen ~ "passing"`', assertion: 'screen ~ "passing"', outcome: 'passed' }]);
});

describe('the claim of a screenshot directory and its record', { skip }, () => {
  const DEMO = parseDemoScript(BOARD);
  const HELD: StepProof = { proved: true, manual: false, reason: '', checks: [{ check: 'prove', outcome: 'passed' }] };
  const NAMED = { how: 'named', address: 'http://127.0.0.1:4173' } as const;

  test('the claim removes the record an earlier run left before it saves anything, and discarding the capture removes the record it wrote', async () => {
    const { dir, cleanup } = scratchDir();
    const tab = await browser!.newPage();
    try {
      await tab.setContent(page('one'));
      const shots = path.join(dir, 'shots');
      writeFileSync(stepRecordPath(shots), '{"an earlier run": true}\n');
      const claim = stepScreenshots(DEMO, shots, quiet, NAMED);
      assert.equal(existsSync(stepRecordPath(shots)), false, "the earlier run's record is gone once the directory is claimed");
      await claim.take(tab, PAGE, DEMO.steps[0], HELD);
      claim.saveRecords();
      const record = recordOf(shots);
      assert.deepEqual(record.reach, NAMED);
      assert.deepEqual(
        record.steps.map((s) => [s.step, s.file, s.outcome]),
        [[1, path.join('shots', '01-the-board-shows.png'), 'passed']],
      );
      assert.equal(record.script, null, 'a demo passed parsed has no file to digest');
      claim.discard();
      assert.deepEqual(readdirSync(dir), [], 'the capture leaves neither its screenshots nor its record, nor the directory it made');
    } finally {
      await tab.close();
      cleanup();
    }
  });

  test('a record that cannot be removed fails the claim, making nothing, and one that cannot be written fails the save', async () => {
    const { dir, cleanup } = scratchDir();
    const tab = await browser!.newPage();
    try {
      await tab.setContent(page('one'));
      const stuck = path.join(dir, 'stuck');
      mkdirSync(stepRecordPath(stuck));
      assert.throws(() => stepScreenshots(DEMO, stuck, quiet, NAMED), /^Error: screenshots: could not remove the record of each step an earlier run left beside .*stuck: /);
      assert.equal(existsSync(stuck), false, 'the claim made no directory');

      const shots = path.join(dir, 'shots');
      const claim = stepScreenshots(DEMO, shots, quiet, NAMED);
      await claim.take(tab, PAGE, DEMO.steps[0], HELD);
      mkdirSync(stepRecordPath(shots));
      assert.throws(() => claim.saveRecords(), /^Error: screenshots: could not write the record of each step beside .*shots: /);
    } finally {
      await tab.close();
      cleanup();
    }
  });
});

describe('the record `sprintshow run` writes beside its screenshots', { concurrency: true, skip }, () => {
  test('two runs of one script at two commits each record the script, the commit its app was started at, and how each step came out there', async () => {
    const { dir, cleanup } = scratchDir();
    try {
      const env = gitEnv(dir);
      const repo = path.join(dir, 'repo');
      writeFiles(repo, { 'server.mjs': DEV_SERVER, 'site/index.html': page('one'), 'demo.md': BOARD });
      git(repo, env, 'init', '--quiet', '--initial-branch', 'main');
      const one = commitAll(repo, env, 'the board reads one');
      writeFiles(repo, { 'site/index.html': page('two') });
      const two = commitAll(repo, env, 'the board reads two');
      const ports = await freePorts(2);
      const runs = await Promise.all(
        [one, two].map((commit, i) => {
          const tree = path.join(dir, `tree-${i + 1}`);
          git(repo, env, 'worktree', 'add', '--quiet', '--detach', tree, commit);
          const serve = `node server.mjs ${ports[i]}`;
          return runCli(['run', 'demo.md', '--serve', serve, '--port', String(ports[i]), '--screenshots', `../shots-${i + 1}`, '--no-video'], { cwd: tree, env: { ...env, OPENAI_API_KEY: '' } });
        }),
      );
      assert.equal(runs[0].code, 3, `${runs[0].stdout}${runs[0].stderr}`);
      assert.equal(runs[1].code, 0, `${runs[1].stdout}${runs[1].stderr}`);
      for (const run of runs) assert.match(run.stdout, /^screenshots: each step's outcome, and how the run reached its app → shots-\d\.steps\.json$/m);

      const [first, second] = [recordOf(path.join(dir, 'shots-1')), recordOf(path.join(dir, 'shots-2'))];
      const browserBuild = first.maker.browser?.version ?? '';
      assert.match(browserBuild, /^\d+\.\d+\.\d+\.\d+$/, 'the browser is named by its build');
      const check = (check: 'prove' | 'fail-if', sentence: string, assertion: string, outcome: string): object => ({ check, sentence, assertion, outcome });
      const expected = (shots: string, commit: string, readsOne: boolean): StepRecord => ({
        capture: 1,
        title: 'The board',
        script: { file: 'demo.md', sha256: sha256(path.join(repo, 'demo.md')) },
        surface: 'page',
        maker: { name: PACKAGE.name, version: PACKAGE.version, browser: { name: 'chromium', version: browserBuild }, platform: process.platform, arch: process.arch },
        reach: { how: 'started', by: 'serve', checkout: { commit, changed: false, untracked: 0, dir: '' } },
        steps: [
          { step: 1, caption: 'The board shows', file: path.join(shots, '01-the-board-shows.png'), outcome: 'passed', reason: '', checks: [check('prove', 'the board shows — `visible #app`', 'visible #app', 'passed')] },
          {
            step: 2,
            caption: 'The board reads two',
            file: path.join(shots, '02-the-board-reads-two.png'),
            outcome: readsOne ? 'failed' : 'passed',
            reason: readsOne ? '_Fail if:_ condition matched: `text #app ~ "one"`' : '',
            checks: [check('fail-if', '`#app` still reads **one** — `text #app ~ "one"`', 'text #app ~ "one"', readsOne ? 'failed' : 'passed')],
          },
        ],
        text: null,
      }) as StepRecord;
      assert.deepEqual(first, expected('shots-1', one, true));
      assert.deepEqual(second, expected('shots-2', two, false));

      for (const shots of ['shots-1', 'shots-2']) {
        assert.deepEqual(readdirSync(path.join(dir, shots)).sort(), ['01-the-board-shows.png', '02-the-board-reads-two.png'], 'the directory holds the PNGs alone');
        const raw = readFileSync(stepRecordPath(path.join(dir, shots)), 'utf8');
        for (const absolute of [dir, realpathSync(dir)]) assert.equal(raw.includes(absolute), false, `${shots}'s record names no absolute path`);
        assert.equal(raw.includes('server.mjs'), false, `${shots}'s record holds no command line`);
      }
    } finally {
      cleanup();
    }
  });

  test('a run records the tracked files that differ in its checkout, its untracked files, and whether the directory it serves holds one', async () => {
    const { dir, cleanup } = scratchDir();
    try {
      const env = gitEnv(dir);
      const repo = path.join(dir, 'repo');
      writeFiles(repo, { 'server.mjs': DEV_SERVER, 'site/index.html': page('two'), 'demo.md': BOARD });
      git(repo, env, 'init', '--quiet', '--initial-branch', 'main');
      const commit = commitAll(repo, env, 'the board');
      writeFiles(repo, { 'server.mjs': `${DEV_SERVER}// changed\n`, 'site/new.html': 'new\n', 'notes.txt': 'notes\n' });
      const res = await runCli(['run', 'demo.md', '--serve-dir', 'site', '--screenshots', '../shots', '--no-video'], { cwd: repo, env: { ...env, OPENAI_API_KEY: '' } });
      assert.equal(res.code, 0, `${res.stdout}${res.stderr}`);
      assert.deepEqual(recordOf(path.join(dir, 'shots')).reach, { how: 'started', by: 'serve-dir', checkout: { commit, changed: true, untracked: 2, dir: 'site', servedUntracked: true } });
    } finally {
      cleanup();
    }
  });

  test('a run whose port something already answers on records its app as found, and one at --base-url as named, at its origin alone', async () => {
    const { dir, cleanup } = scratchDir();
    const running: Server = createServer((_req, res) => res.end(page('two')));
    await new Promise<void>((resolve) => running.listen(0, resolve));
    try {
      const { port } = running.address() as AddressInfo;
      writeFiles(dir, { 'demo.md': BOARD });
      const env = { ...process.env, OPENAI_API_KEY: '' };
      const [found, named] = await Promise.all([
        runCli(['run', 'demo.md', '--serve', 'node server.mjs', '--port', String(port), '--screenshots', 'found', '--no-video'], { cwd: dir, env }),
        runCli(['run', 'demo.md', '--base-url', `http://tester:secret@127.0.0.1:${port}`, '--screenshots', 'named', '--no-video'], { cwd: dir, env }),
      ]);
      for (const res of [found, named]) assert.equal(res.code, 0, `${res.stdout}${res.stderr}`);
      assert.deepEqual(recordOf(path.join(dir, 'found')).reach, { how: 'found', address: `http://localhost:${port}`, why: 'already-answering' });
      assert.deepEqual(recordOf(path.join(dir, 'named')).reach, { how: 'named', address: `http://127.0.0.1:${port}` });
      assert.equal(readFileSync(stepRecordPath(path.join(dir, 'named')), 'utf8').includes('secret'), false, "the record holds no password of the app's URL");
    } finally {
      running.close();
      cleanup();
    }
  });

  test("a terminal script's run records the checkout its shell started in, as it was before the script's commands ran, and the name of its text record", async () => {
    const { dir, cleanup } = scratchDir();
    try {
      const env = gitEnv(dir);
      const repo = path.join(dir, 'repo');
      const script = '# Demo: In the checkout\n\n**Terminal:** 60x10\n\n## Steps\n\n1. **The demo makes a file**\n   `run touch made-by-the-demo.txt`\n   _Prove:_ the prompt is back — `screen ~ "$"`\n';
      writeFiles(repo, { 'demo.md': script, 'sub/README.md': 'a directory\n' });
      git(repo, env, 'init', '--quiet', '--initial-branch', 'main');
      const commit = commitAll(repo, env, 'the demo');
      const res = await runCli(['run', 'demo.md', '--cwd', 'sub', '--screenshots', '../shots', '--no-video'], { cwd: repo, env: { ...env, OPENAI_API_KEY: '' } });
      assert.equal(res.code, 0, `${res.stdout}${res.stderr}`);
      assert.ok(existsSync(path.join(repo, 'sub', 'made-by-the-demo.txt')), "the script's command made its file in the checkout");
      const record = recordOf(path.join(dir, 'shots'));
      assert.deepEqual(record.reach, { how: 'started', by: 'shell', checkout: { commit, changed: false, untracked: 0, dir: 'sub' } });
      assert.equal(record.surface, 'terminal');
      assert.equal(record.text, 'shots.text.json');
      assert.ok(existsSync(path.join(dir, record.text)), 'the text record is beside the record of each step');
      assert.equal(record.maker.browser?.name, 'chromium', "the browser draws a terminal script's screenshots");
      assert.deepEqual(record.steps.map((s) => [s.file, s.outcome]), [[path.join('shots', '01-the-demo-makes-a-file.png'), 'passed']]);
    } finally {
      cleanup();
    }
  });

  test('each outcome a step and each of its checks can have is recorded, and a step with no machine check is manual, not passed', { timeout: 300_000 }, async () => {
    const { dir, cleanup } = scratchDir();
    try {
      const script = [
        '# Demo: Every outcome',
        '',
        '**Start:** `/`',
        '',
        '## Steps',
        '',
        '1. **A proof that holds**',
        '   _Prove:_ the board shows — `visible #app`',
        '',
        '2. **A guard that does not match**',
        '   _Fail if:_ an error shows — `visible #error`',
        '',
        '3. **A proof in words alone**',
        '   _Prove:_ the board reads well',
        '',
        '4. **A step with no proof**',
        '   `wait 10`',
        '',
        '5. **A proof that does not hold leaves its guard unchecked**',
        '   _Prove:_ an error shows — `visible #error`',
        '   _Fail if:_ the board shows — `visible #app`',
        '',
        '6. **A proof that cannot be checked**',
        "   _Prove:_ the missing element reads good — `eval document.querySelector('#missing').dataset.state === 'good'`",
        '',
        '7. **A guard that matches**',
        '   _Fail if:_ the board shows — `visible #app`',
        '',
      ].join('\n');
      writeFiles(dir, { 'demo.md': script, 'site/index.html': page('one') });
      // The scratch directory is in no checkout, which git is not to look above it for.
      const env = { ...process.env, OPENAI_API_KEY: '', GIT_CEILING_DIRECTORIES: realpathSync(path.dirname(dir)) };
      const res = await runCli(['run', 'demo.md', '--serve-dir', 'site', '--screenshots', 'shots', '--no-video'], { cwd: dir, env });
      assert.equal(res.code, 3, `${res.stdout}${res.stderr}`);
      const record = recordOf(path.join(dir, 'shots'));
      assert.deepEqual(record.reach, { how: 'started', by: 'serve-dir', checkout: null, noCheckout: 'not-a-checkout' });
      assert.deepEqual(
        record.steps.map((s) => ({ outcome: s.outcome, checks: s.checks.map((c) => `${c.check} ${c.outcome}${c.assertion === null ? ' (words alone)' : ''}`) })),
        [
          { outcome: 'passed', checks: ['prove passed'] },
          { outcome: 'passed', checks: ['fail-if passed'] },
          { outcome: 'manual', checks: ['prove manual (words alone)'] },
          { outcome: 'manual', checks: [] },
          { outcome: 'failed', checks: ['prove failed', 'fail-if not-reached'] },
          { outcome: 'failed', checks: ['prove error'] },
          { outcome: 'failed', checks: ['fail-if failed'] },
        ],
      );
      assert.equal(record.steps[2].checks[0].sentence, 'the board reads well');
      assert.equal(record.steps[4].reason, '_Prove:_ did not hold: `visible #error`');
      assert.match(record.steps[5].reason, /^_Prove:_ could not be checked: `eval document\.querySelector\('#missing'\)\.dataset\.state === 'good'` \(page\.evaluate: TypeError: .+\)$/);
    } finally {
      cleanup();
    }
  });
});
