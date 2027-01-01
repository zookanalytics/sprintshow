// Tests for a capture as evidence (readCaptureEvidence in src/evidence.ts), and for request
// lint's capture cases that rest on how a capture's run reached its app (src/request-lint.ts).
//
// The evidence domain reads a capture's screenshots directory and the record of each step
// beside it, as `sprintshow run --screenshots` wrote them: the committed captures of the
// sample app's Clear done change (test/fixtures/captures), and captures these tests make at
// two commits of a repository of their own. A capture's revision is the commit its record
// holds when its run started the app in a checkout, and its facts say so. An app the caller
// named takes the revision a request states. A capture whose run found its app already
// answering is evidence of no revision, and lint refuses a revision stated for it, naming
// both ways to capture again. A capture of a checkout whose tracked files differed draws a
// warning, and a pair of captures of two scripts is refused.
//
// The tests that capture need a headless Chromium and skip without one (see
// browser-fixture.ts).

import { test, describe, after } from 'node:test';
import assert from 'node:assert/strict';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { existsSync, writeFileSync } from 'node:fs';
import path from 'node:path';

import { readEvidence, type CaptureEvidence } from '../src/evidence.ts';
import { lintRequest, type Resolution } from '../src/request-lint.ts';
import { launchBrowser, runCli, scratchDir, writeFiles, REPO } from './browser-fixture.ts';
import { commitAll, git, gitEnv } from './git-fixture.ts';

const { browser, skip } = await launchBrowser();
after(() => browser?.close());

const CAPTURES = path.join(REPO, 'test', 'fixtures', 'captures');
const BASE = 'a6737817904f5864ba556d24d10c180fa8d4cb98';

describe('a capture as evidence', () => {
  test('reads a capture as its record holds it: its steps with their PNGs, its result, and the commit its run started the app at', () => {
    const item = readEvidence(path.join(CAPTURES, 'base')) as CaptureEvidence;
    assert.equal(item.kind, 'capture');
    assert.equal(item.maker, `sprintshow ${item.madeWith.version}`);
    assert.deepEqual(item.revision, {
      recorded: BASE,
      knownFrom: "the record holds the commit of the checkout the run started its app in, by the built-in server over --serve-dir's directory, read before anything started there",
      changed: false,
      none: null,
    });
    assert.deepEqual(item.run, { outcome: 'failed', counts: { failed: 2, passed: 5 } });
    assert.deepEqual(item.script, { file: 'keyboard.md', sha256: (readEvidence(path.join(CAPTURES, 'proposed')) as CaptureEvidence).script?.sha256 });
    assert.deepEqual(
      item.steps.map((s) => [s.step, s.outcome, s.size]),
      [1, 2, 3, 4, 5, 6, 7].map((n) => [n, n === 5 || n === 6 ? 'failed' : 'passed', { width: 1280, height: 900 }]),
    );
    assert.equal(item.steps[0].file, path.join(CAPTURES, 'base', '01-tab-moves-focus-into-the-new-task-field.png'));
    assert.equal(item.steps[0].recordedFile, 'base/01-tab-moves-focus-into-the-new-task-field.png');
    assert.deepEqual(item.steps[5].checks.map((c) => [c.check, c.outcome]), [['prove', 'failed'], ['fail-if', 'not-reached']]);
    assert.deepEqual(item.fullResults, [path.join(CAPTURES, 'base.steps.json')]);
  });

  test('sprintshow evidence prints a capture, and its refusal of a location names captures among what it reads', async () => {
    const res = await runCli(['evidence', 'test/fixtures/captures/proposed']);
    assert.equal(res.code, 0, res.stderr);
    const item = JSON.parse(res.stdout);
    assert.deepEqual([item.kind, item.location, item.run.outcome, item.steps[0].file], ['capture', 'test/fixtures/captures/proposed', 'passed', 'test/fixtures/captures/proposed/01-tab-moves-focus-into-the-new-task-field.png']);
    // The record's paths start from the directory above the capture's, however the caller spells the capture's.
    for (const [cwd, location, above] of [[path.join(CAPTURES, 'base'), '.', '..'], [REPO, 'test/fixtures/captures/base/.', 'test/fixtures/captures']]) {
      const spelled = await runCli(['evidence', location], { cwd });
      assert.equal(spelled.code, 0, spelled.stderr);
      const read = JSON.parse(spelled.stdout);
      assert.deepEqual([read.steps[0].file, read.fullResults], [path.join(above, 'base', '01-tab-moves-focus-into-the-new-task-field.png'), [path.join(above, 'base.steps.json')]]);
      for (const file of [read.steps[0].file, ...read.fullResults]) assert.ok(existsSync(path.resolve(cwd, file)), file);
    }
    const none = await runCli(['evidence', 'test/fixtures/captures']);
    assert.equal(none.code, 1);
    assert.equal(none.stdout, '');
    assert.match(none.stderr, /holds nothing this version reads; it reads .*, and a capture's screenshots directory, which sprintshow run --screenshots saved with its record of each step beside it/);
  });
});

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
const script = (title: string): string => `# Demo: ${title}

**Start:** \`/\`

## Steps

1. **The board shows**
   _Prove:_ the board shows — \`visible #app\`

2. **The board reads two**
   _Fail if:_ \`#app\` still reads **one** — \`text #app ~ "one"\`
`;

describe('captures at two commits of a repository, and how each run reached its app', { skip }, () => {
  test("lint pairs a checkout's capture at each commit, takes a named app's revision from the request, warns of a changed checkout, and refuses a found app's capture as a side and a pair of two scripts", async () => {
    const { dir, cleanup } = scratchDir();
    // An app already answering on a port, which a run's --serve command would not start.
    const running: Server = createServer((_req, res) => res.end(page('two')));
    await new Promise<void>((resolve) => running.listen(0, resolve));
    try {
      const env = gitEnv(dir);
      const repo = path.join(dir, 'repo');
      writeFiles(repo, { 'server.mjs': DEV_SERVER, 'site/index.html': page('one'), 'demo.md': script('The board'), 'other.md': script('The board, again') });
      git(repo, env, 'init', '--quiet', '--initial-branch', 'main');
      const one = commitAll(repo, env, 'the board reads one');
      writeFiles(repo, { 'site/index.html': page('two') });
      const two = commitAll(repo, env, 'the board reads two');
      const tree = (name: string, commit: string): string => {
        const at = path.join(dir, name);
        git(repo, env, 'worktree', 'add', '--quiet', '--detach', at, commit);
        return at;
      };
      const [base, proposed, changed] = [tree('base', one), tree('proposed', two), tree('changed', one)];
      writeFiles(changed, { 'server.mjs': `${DEV_SERVER}// changed\n` });
      const { port: answering } = running.address() as AddressInfo;
      const ports = await freePorts(2);
      const quiet = { ...env, OPENAI_API_KEY: '' };
      const capture = (cwd: string, shots: string, ...how: string[]): Promise<{ code: number | null; stdout: string; stderr: string }> =>
        runCli(['run', how[0] === '--script' ? how[1] : 'demo.md', ...(how[0] === '--script' ? how.slice(2) : how), '--screenshots', `../shots/${shots}`, '--no-video'], { cwd, env: quiet });
      const runs = await Promise.all([
        capture(base, 'base', '--serve', `node server.mjs ${ports[0]}`, '--port', String(ports[0])),
        capture(proposed, 'proposed', '--serve', `node server.mjs ${ports[1]}`, '--port', String(ports[1])),
        capture(base, 'found', '--serve', `node server.mjs ${answering}`, '--port', String(answering)),
        capture(base, 'named', '--base-url', `http://127.0.0.1:${answering}`),
        capture(changed, 'changed', '--serve-dir', 'site'),
        capture(proposed, 'other', '--script', 'other.md', '--serve-dir', 'site'),
      ]);
      for (const res of runs) assert.ok(res.code === 0 || res.code === 3, `${res.stdout}${res.stderr}`);

      const shots = (name: string): string => path.join(dir, 'shots', name);
      assert.equal((readEvidence(shots('base')) as CaptureEvidence).revision.recorded, one);
      assert.equal((readEvidence(shots('found')) as CaptureEvidence).revision.recorded, null);
      assert.match((readEvidence(shots('named')) as CaptureEvidence).revision.knownFrom, /^the run captured an app its caller named with --base-url at http:\/\/127\.0\.0\.1:\d+, which records no revision, so a request states it$/);

      let written = 0;
      const lint = (evidence: Record<string, object>, story: object[]): Resolution => {
        const file = path.join(dir, `request-${++written}.json`);
        const change = { title: 'The board reads two', summary: ['The board reads two.'], base: { revision: one }, proposed: { revision: two } };
        writeFileSync(file, JSON.stringify({ showcase: 1, change, evidence, story }));
        return lintRequest(file);
      };
      const item = (name: string, revision: string | null, extra: object = {}): object => ({ kind: 'capture', screenshots: `shots/${name}`, revision, ...extra });
      const pair = (from: [string, string]): object[] => [{ caption: 'Before, one. After, two.', compare: { base: { from: from[0], step: 2 }, proposed: { from: from[1], step: 2 } } }];
      const findings = (r: Resolution, severity: 'error' | 'warn'): string[] => r.findings.filter((f) => f.severity === severity).map((f) => f.message);

      const paired = lint({ b: item('base', 'base'), p: item('proposed', 'proposed') }, pair(['b', 'p']));
      assert.deepEqual(paired.findings, []);
      assert.equal(paired.scenes[0]?.kind === 'compare' ? paired.scenes[0].definitions : null, 'script-digest');

      const found = lint({ b: item('found', 'base'), p: item('proposed', 'proposed') }, pair(['b', 'p']));
      assert.deepEqual(findings(found, 'error'), [
        `evidence "b" at shots/found is named at the base revision, where its run found an app answering at http://localhost:${answering} that it did not start, since something answered on the port before the run started anything, and that app can be another checkout's, so it is evidence of no revision: capture again on a port nothing answers on, or name the running app with --base-url`,
      ]);
      const setAside = lint({ b: item('base', 'base'), p: item('proposed', 'proposed'), f: item('found', null, { role: 'superseded-attempt', note: 'It captured the app already running.' }) }, pair(['b', 'p']));
      assert.deepEqual(findings(setAside, 'error'), []);

      const named = lint({ b: item('named', 'base'), p: item('proposed', 'proposed') }, pair(['b', 'p']));
      assert.deepEqual(findings(named, 'error'), []);

      const dirty = lint({ b: item('changed', 'base'), p: item('proposed', 'proposed') }, pair(['b', 'p']));
      assert.deepEqual(findings(dirty, 'warn'), [`evidence "b" at shots/changed: its run started the app in a checkout whose tracked files differed from commit ${one}, so it shows that commit with those changes`]);

      const scripts = lint({ b: item('base', 'base'), p: item('other', 'proposed') }, pair(['b', 'p']));
      assert.match(findings(scripts, 'error')[0], /^the two captures ran different scripts: the base capture ran demo\.md, SHA-256 [0-9a-f]{64}, and the proposed capture other\.md, SHA-256 [0-9a-f]{64}$/);
    } finally {
      running.close();
      cleanup();
    }
  });
});
