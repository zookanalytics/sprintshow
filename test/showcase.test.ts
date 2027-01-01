// Tests for the showcase (src/showcase.ts), made from the sample-app request over the
// committed Attest runs (test/fixtures/attest). `showcase --stills` writes a still of each
// scene and the account, and the same request and evidence give the same stills byte for
// byte, and the same account in directories that reach them by the same relative path. The
// account lists every item shown with its maker, revision, outcomes and full results, every
// scenario of each item, the items set aside with the request's reason, what the request
// declared absent, and its limits. Each path the account holds starts from its own
// directory, so it leads to the evidence wherever the request, the runs and the account are,
// through a symbolic link too. A side that names no steps shows each
// step of its scenario, and the account lists the same steps. A request lint finds an error in stops
// the showcase before it draws anything. Without --stills the stills go to the encoder, and
// a directory holds one showcase's outputs: what an earlier showcase wrote and this one does
// not is removed, and a showcase that fails while it draws leaves none of an earlier one's
// outputs. No record a terminal capture left beside the showcase's video, its stills'
// directory or a still outlasts the showcase, and one that cannot be removed stops the
// showcase before it draws. A results table too long for one still continues on the next, each page
// holding whole rows. A scene's pictures take the room its text leaves them, so the README's
// example request, whose compare shows two whole phone-sized pictures, draws, and a scene or
// card that holds more than its still shows even so, an evidence panel's content included,
// is refused rather than saved cut off. A run that holds one scenario name more than once shows each
// instance in its results cell and in the account, by its instance id. A compare matches each
// check by its place in the named steps, so a sentence recorded twice keeps both outcomes, and
// it shows the values each side names in that side's panel. Every scene puts the base
// revision's item on the left and the proposed revision's on the right, an evidence scene and
// a results table whatever order the request names them in, and its header names what it
// compares. A scene's paired pictures share one canvas at one scale, so text above or below
// one of them, a side with no picture and a side with no counterpart move none of them. A
// side with no picture says the run recorded none only where its steps recorded none, so a
// picture that never landed still counts as recorded. A
// scene's panels name each item's role, scenario and outcome, and a line under the scene names
// whose outcomes they are, while the runs and pictures they came from are the account's. The
// change scene holds the change alone, and the closing card lists the limits, the absences
// and the items no scene shows. A
// run whose browser Attest simulated is tagged so wherever its result shows, a results table's
// repeats and set-aside runs included, and is never summed up with a real run. A showcase of
// the committed captures (test/fixtures/captures) shows each step by number in a capture's
// words and none of a run's, and its account gives each capture's facts as its record holds
// them.
//
// The tests that draw need a headless Chromium and skip without one (see browser-fixture.ts).
// The video goes through a stand-in ffmpeg, except where the narration is checked: there the
// speech service is stubbed, as in narration.test.ts, and a real ffmpeg is needed.

import { test, describe, after } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { cpSync, existsSync, linkSync, mkdirSync, readdirSync, readFileSync, realpathSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import path from 'node:path';

import { closingSections, makeShowcase, sceneDocuments } from '../src/showcase.ts';
import { lintRequest, type Resolution, type ResolvedScene } from '../src/request-lint.ts';
import { readEvidence, type CaptureEvidence, type ValidationRunEvidence } from '../src/evidence.ts';
import { VIEWPORT } from '../src/browser.ts';
import { ffmpegBin } from '../src/ffmpeg.ts';
import { textRecordPath } from '../src/capture-text.ts';
import { stepRecordPath } from '../src/step-record.ts';
import { launchBrowser, pngSize, readmeRequest, runCli, scratchDir, stubFfmpeg, REPO } from './browser-fixture.ts';

const { browser, skip } = await launchBrowser();
after(() => browser?.close());
const needsFfmpeg = ffmpegBin() ? false : "ffmpeg un-provisioned (npm ≥12 blocks ffmpeg-static's install script) — `npm run provision:ffmpeg`";

const FIXTURES = path.join(REPO, 'test', 'fixtures', 'attest');
const SAMPLE = path.join(FIXTURES, 'showcase.json');
const CAPTURES = path.join(REPO, 'test', 'fixtures', 'captures');
const CAPTURE_SAMPLE = path.join(CAPTURES, 'showcase.json');
const scratch = scratchDir();
after(() => scratch.cleanup());
const quiet = { ...process.env, OPENAI_API_KEY: '' };

const STILLS = [
  '01-with-this-change-the-board-can-clear-its-done.png',
  '02-before-the-board-offers-no-clear-done-after-it.png',
  '03-clear-done-asks-before-it-removes-anything.png',
  '04-remove-takes-away-the-done-task-and-keeps-the.png',
  '05-both-scenarios-failed-before-the-change-and-pass.png',
  '06-limits.png',
];

/** Every file under `dir`, by its path there, with its bytes. */
function files(dir: string): Map<string, Buffer> {
  const out = new Map<string, Buffer>();
  for (const entry of readdirSync(dir, { recursive: true, withFileTypes: true })) {
    if (entry.isFile()) out.set(path.relative(dir, path.join(entry.parentPath, entry.name)), readFileSync(path.join(entry.parentPath, entry.name)));
  }
  return out;
}

/**
 * Where `ref`, a path the account in `dir` holds, leads from `dir`, as the file system follows
 * it: a `..` out of a directory reached through a symbolic link climbs out of the link's
 * target. Throws when it leads nowhere.
 */
function follow(dir: string, ref: string): string {
  return realpathSync.native(`${dir}/${ref}`);
}

/** The real path of the committed run `name`. */
const fixtureRun = (name: string): string => realpathSync(path.join(FIXTURES, 'runs', name));

/**
 * A copy of the proposed run whose `count` scenarios are its first one under names of their
 * own, the last of them the base run's failed first scenario. It keeps no corpus snapshot,
 * whose scenarios would otherwise be listed as not run.
 */
function longRun(count: number): string {
  const dir = path.join(scratch.dir, `long-run-${count}`);
  cpSync(path.join(FIXTURES, 'runs', 'proposed'), dir, { recursive: true });
  rmSync(path.join(dir, 'corpus-snapshot.json'));
  const report = JSON.parse(readFileSync(path.join(dir, 'run-report.json'), 'utf8'));
  const failed = JSON.parse(readFileSync(path.join(FIXTURES, 'runs', 'base', 'run-report.json'), 'utf8')).scenarios[0];
  report.scenarios = Array.from({ length: count }, (_, i) => {
    const scenario = structuredClone(i === count - 1 ? failed : report.scenarios[0]);
    scenario.scenarioInstanceId = `${scenario.scenarioInstanceId}-${i + 1}`;
    scenario.report.scenario = `Scenario ${i + 1} of the long run`;
    return scenario;
  });
  report.finalizeStatus = 'failed';
  writeFileSync(path.join(dir, 'run-report.json'), JSON.stringify(report));
  return dir;
}

/** A copy of the proposed run that also holds the base run's failed first scenario, under the same name as its own first and an instance id of its own. */
function twiceRun(): string {
  const dir = path.join(scratch.dir, 'twice-run');
  cpSync(path.join(FIXTURES, 'runs', 'proposed'), dir, { recursive: true });
  const report = JSON.parse(readFileSync(path.join(dir, 'run-report.json'), 'utf8'));
  const failed = JSON.parse(readFileSync(path.join(FIXTURES, 'runs', 'base', 'run-report.json'), 'utf8')).scenarios[0];
  failed.scenarioInstanceId = `${failed.scenarioInstanceId}-again`;
  report.scenarios.push(failed);
  report.finalizeStatus = 'failed';
  writeFileSync(path.join(dir, 'run-report.json'), JSON.stringify(report));
  return dir;
}

/** A copy of the one-scenario repeat whose browser Attest simulated, so that it differs from the committed run in its browser alone. */
function simulatedRepeat(): string {
  const dir = path.join(scratch.dir, 'simulated-repeat');
  cpSync(path.join(FIXTURES, 'runs', 'proposed-one-scenario'), dir, { recursive: true });
  const report = JSON.parse(readFileSync(path.join(dir, 'run-report.json'), 'utf8'));
  report.browser.mode = 'simulated';
  writeFileSync(path.join(dir, 'run-report.json'), JSON.stringify(report));
  return dir;
}

/** The sample request written beside its runs' absolute paths, with `change` applied. */
function requestFile(name: string, change: (r: Record<string, any>) => void = () => {}): string {
  const request = JSON.parse(readFileSync(SAMPLE, 'utf8'));
  for (const entry of Object.values<any>(request.evidence)) entry.run = path.join(FIXTURES, entry.run);
  change(request);
  const file = path.join(scratch.dir, `${name}.json`);
  writeFileSync(file, JSON.stringify(request, null, 2));
  return file;
}

describe('sprintshow showcase --stills', { skip }, () => {
  test('writes a still of each scene and the account, the same byte for byte each time', async () => {
    const outs = [path.join(scratch.dir, 'stills-1'), path.join(scratch.dir, 'stills-2')];
    const runs = await Promise.all(outs.map((out) => runCli(['showcase', path.relative(REPO, SAMPLE), '-o', out, '--stills'], { env: quiet })));
    for (const res of runs) assert.equal(res.code, 0, res.stdout + res.stderr);
    const [first, second] = outs.map(files);
    assert.deepEqual([...first.keys()].sort(), ['account.json', ...STILLS.map((s) => path.join('scenes', s))]);
    for (const [name, bytes] of first) assert.ok(bytes.equals(second.get(name) as Buffer), `${name} differs between two showcases of one request`);
    for (const still of STILLS) assert.deepEqual(pngSize(path.join(outs[0], 'scenes', still)), { width: 1280, height: 900 });
    assert.match(runs[0].stdout, /⚠ scene 2: the two runs' corpus hashes differ/);
  });

  test('the account names each item shown with its maker, revision, outcomes and full results', async () => {
    const out = path.join(scratch.dir, 'account');
    const res = await runCli(['showcase', path.relative(REPO, SAMPLE), '-o', out, '--stills'], { env: quiet });
    assert.equal(res.code, 0, res.stderr);
    const account = JSON.parse(readFileSync(path.join(out, 'account.json'), 'utf8'));
    assert.match(account.madeBy, /^sprintshow \d+\.\d+\.\d+/);
    assert.deepEqual(account.scenes.map((s: any) => [s.scene, s.kind, s.stills]), STILLS.slice(0, 5).map((s, i) => [i + 1, ['change', 'compare', 'compare', 'evidence', 'results'][i], [`scenes/${s}`]]));

    const [base, proposed] = account.scenes[1].items;
    assert.equal(account.scenes[1].definitions, "the two runs' corpus hashes are not equal or not both recorded; they recorded the same step texts and definition files for the scenario, and the definitions' contents were not compared");
    assert.deepEqual(
      { ...base, ranIn: { ...base.ranIn, note: undefined }, fullResults: undefined },
      {
        side: 'base',
        kind: 'validation-run',
        evidence: 'base-run',
        role: 'base revision',
        revision: 'a6737817904f5864ba556d24d10c180fa8d4cb98',
        revisionKnownFrom: 'Attest records no revision of the app a run tested, so a request states it, and this request states the base revision',
        tool: 'Attest 0.5.2',
        run: 'run_my6ty5j0-a8a37aab79f27d08',
        runOutcome: 'failed',
        runCounts: { failed: 2 },
        browser: 'real',
        ranIn: { commit: 'a6737817904f5864ba556d24d10c180fa8d4cb98', branch: null, dirty: false, note: undefined },
        scenario: 'The board offers Clear done',
        scenarioOutcome: 'failed',
        session: 'completed',
        steps: [{ text: 'Sam is offered Clear done', status: 'failed', checks: [{ check: 'the board shows a Clear done button', outcome: 'failed', actual: false }] }],
        recorded: [],
        picture: 'web/002-inspect.png',
        pictureLabel: 'failure: Look for Clear done on the board',
        note: null,
        fullResults: undefined,
      },
    );
    assert.deepEqual(base.fullResults.map((ref: string) => follow(out, ref)), [path.join(fixtureRun('base'), 'run-report.json')]);
    // The account words a run's facts as `sprintshow evidence` prints them.
    const printed = readEvidence(fixtureRun('base')) as ValidationRunEvidence;
    assert.equal(base.ranIn.note, printed.ranIn?.note);
    assert.ok(base.revisionKnownFrom.startsWith(printed.revision.knownFrom));
    assert.equal(proposed.runOutcome, 'passed');
    assert.deepEqual(account.scenes[3].items[0].recorded, [
      { key: 'count', value: 1, from: 'result', step: 'only the open task is left' },
      { key: 'done', value: 0, from: 'result', step: 'only the open task is left' },
      { key: 'first', value: 'Fix the login bug', from: 'result', step: 'only the open task is left' },
    ]);
    assert.deepEqual(account.scenes[4].repeats.map((r: any) => [r.evidence, r.runOutcome, r.runCounts]), [['proposed-again', 'passed', { passed: 1 }]]);

    assert.deepEqual(account.evidence.map((e: any) => [e.evidence, follow(out, e.location), e.scenarios.length, e.notRun.length]), [
      ['base-run', fixtureRun('base'), 2, 0],
      ['proposed-run', fixtureRun('proposed'), 2, 0],
      ['proposed-again', fixtureRun('proposed-one-scenario'), 1, 1],
      ['dry-run', fixtureRun('proposed-simulated'), 2, 0],
    ]);
    assert.equal(account.evidence[3].browser, 'simulated');
    assert.deepEqual(account.setAside, [{ evidence: 'dry-run', run: 'run_my6u20am-02185af9b8af1297', reason: "A dry run, whose web outcomes Attest's stub decided, so it shows nothing of the app." }]);
    assert.equal(account.absent.length, 1);
    assert.equal(account.limits.length, 3);
    assert.deepEqual(account.outcomesNotShown, []);
  });

  test('the account names each path from its own directory, so it leads to the evidence wherever the request, the runs and the account are', async () => {
    // The request and the account are named through a symbolic link to a deeper directory, as /tmp is on macOS.
    const root = path.join(realpathSync(scratch.dir), 'paths');
    const home = path.join(root, 'real', 'home');
    const link = path.join(root, 'link');
    cpSync(path.join(FIXTURES, 'runs'), path.join(home, 'evidence', 'runs'), { recursive: true });
    mkdirSync(path.join(home, 'request'));
    mkdirSync(path.join(home, 'pictures'));
    symlinkSync(home, link);
    const request = JSON.parse(readFileSync(SAMPLE, 'utf8'));
    for (const entry of Object.values<any>(request.evidence)) entry.run = path.join('..', 'evidence', entry.run);
    request.absent[0].location = path.join('..', 'pictures');
    request.absent.push({ kind: 'capture', note: 'No capture of the board was made.', location: path.join('..', 'captures') });
    writeFileSync(path.join(home, 'request', 'showcase.json'), JSON.stringify(request, null, 2));
    const out = path.join(link, 'made', 'here');

    const res = await makeShowcase({ requestPath: path.join(link, 'request', 'showcase.json'), outDir: out, stills: true, log: () => {} });
    const fullResults: string[] = [];
    const account = JSON.parse(readFileSync(res.account, 'utf8'), (key, value) => {
      if (key === 'fullResults') fullResults.push(...value);
      return value;
    });
    const runs = ['base', 'proposed', 'proposed-one-scenario', 'proposed-simulated'];
    assert.deepEqual(account.evidence.map((e: any) => [e.location, e.fullResults]), runs.map((r) => [`../../evidence/runs/${r}`, [`../../evidence/runs/${r}/run-report.json`]]));
    const reports = runs.map((r) => path.join(home, 'evidence', 'runs', r, 'run-report.json'));
    assert.ok(fullResults.length > runs.length, `${fullResults.length} full results`);
    for (const ref of fullResults) assert.ok(reports.includes(follow(out, ref)), ref);
    for (const still of account.scenes.flatMap((s: any) => s.stills)) assert.ok(existsSync(`${out}/${still}`), still);
    assert.equal(account.absent[0].location, '../../pictures');
    assert.equal(follow(out, account.absent[0].location), path.join(home, 'pictures'));
    // A location that does not exist leads from the account's directory to where the request names it.
    assert.equal(path.resolve(realpathSync(out), account.absent[1].location), path.join(link, 'captures'));
  });

  test('a results table too long for one still continues on the next, and each page holds whole rows', async () => {
    const request = requestFile('long-results', (r) => {
      r.evidence = { 'long-run': { kind: 'validation-run', tool: 'attest', run: longRun(30), revision: 'proposed' } };
      r.story = [{ caption: 'Every scenario of the long run.', results: { runs: ['long-run'] } }];
    });
    const resolution = lintRequest(request);
    const page = await (browser as NonNullable<typeof browser>).newPage({ viewport: VIEWPORT });
    try {
      const pages = await sceneDocuments(page, resolution, resolution.scenes[0] as ResolvedScene);
      assert.ok(pages.length > 1, `${pages.length} page(s)`);
      const rows = (html: string): string[] => [...html.matchAll(/<tr><td>Scenario (\d+) of the long run<\/td>/g)].map((m) => m[1]);
      assert.deepEqual(pages.flatMap(rows), Array.from({ length: 30 }, (_, i) => String(i + 1)));
      assert.match(pages[pages.length - 1], /<tr><td>Scenario 30 of the long run<\/td><td><span class="tag failed">/);
      for (const html of pages) {
        await page.setContent(html);
        assert.ok(await page.evaluate(() => { const main = document.querySelector('main') as HTMLElement; return main.scrollHeight <= main.clientHeight; }), 'a page holds more than its still shows');
      }
    } finally {
      await page.close();
    }
    const out = path.join(scratch.dir, 'long-results');
    const res = await makeShowcase({ requestPath: request, outDir: out, stills: true, log: () => {} });
    const account = JSON.parse(readFileSync(res.account, 'utf8'));
    const named = account.scenes[0].stills as string[];
    assert.ok(named.length > 1);
    assert.deepEqual(named, named.map((_, i) => `scenes/01-every-scenario-of-the-long-run${i === 0 ? '' : `-${i + 1}`}.png`));
    assert.deepEqual(res.stills.map((s) => path.relative(out, s)), ['scenes/00-cover.png', ...named, 'scenes/02-limits.png']);
  });

  test('a results table and the account show each instance a run holds of one scenario name', async () => {
    const request = requestFile('twice-results', (r) => {
      r.evidence = { twice: { kind: 'validation-run', tool: 'attest', run: twiceRun(), revision: 'proposed' } };
      r.story = [{ caption: 'The run that holds one name twice.', results: { runs: ['twice'] } }];
    });
    const resolution = lintRequest(request);
    const page = await (browser as NonNullable<typeof browser>).newPage({ viewport: VIEWPORT });
    let html: string;
    try {
      [html] = await sceneDocuments(page, resolution, resolution.scenes[0] as ResolvedScene);
    } finally {
      await page.close();
    }
    const cell = /<tr><td>The board offers Clear done<\/td><td>(.*?)<\/td><\/tr>/.exec(html)?.[1] ?? '';
    const id = 'features-clear-done-the-board-offers-clear-done-i0-d59ba8dc';
    assert.match(cell, new RegExp(`^<div class="instance"><span class="quiet mono">${id}</span><span class="tag passed">passed</span></div><div class="instance"><span class="quiet mono">${id}-again</span><span class="tag failed">failed</span><span class="why-not">at “Sam is offered Clear done”: the board shows a Clear done button</span></div>$`));
    assert.match(html, /<tr><td>Clearing removes only the done tasks<\/td><td><span class="tag passed">passed<\/span><\/td><\/tr>/);

    const res = await makeShowcase({ requestPath: request, outDir: path.join(scratch.dir, 'twice-results'), stills: true, log: () => {} });
    const account = JSON.parse(readFileSync(res.account, 'utf8'));
    assert.deepEqual(account.evidence[0].scenarios.map((s: any) => [s.scenario, s.id, s.outcome]), [
      ['The board offers Clear done', id, 'passed'],
      ['Clearing removes only the done tasks', 'features-clear-done-clearing-removes-only-the-done-tasks-i1-d59ba8dc', 'passed'],
      ['The board offers Clear done', `${id}-again`, 'failed'],
    ]);
  });

  test('a results table tags each repeat and set-aside run whose browser Attest simulated, and sums up no simulated run with a real one', async () => {
    const request = requestFile('simulated-results', (r) => {
      r.evidence['simulated-again'] = { ...r.evidence['proposed-again'], run: simulatedRepeat() };
      r.story = [{ caption: 'Every run, the simulated ones as such.', results: { runs: ['base-run', 'proposed-run'], repeats: ['proposed-again', 'simulated-again'], excluded: ['dry-run'] } }];
    });
    const resolution = lintRequest(request);
    assert.deepEqual(resolution.findings.filter((f) => f.severity === 'error'), []);
    const page = await (browser as NonNullable<typeof browser>).newPage({ viewport: VIEWPORT });
    try {
      const [html] = await sceneDocuments(page, resolution, resolution.scenes[0] as ResolvedScene);
      await page.setContent(html);
      assert.deepEqual(await page.locator('.notes > div').allInnerTexts(), [
        'Repeated at the proposed revision: 2 more runs, run passed · 1 of 1 scenario passed; run passed · 1 of 1 scenario passed SIMULATED BROWSER.',
        "Set aside: run run_my6u20am-02185af9b8af1297, the superseded attempt at the proposed revision, run failed · 0 of 2 scenarios passed SIMULATED BROWSER. A dry run, whose web outcomes Attest's stub decided, so it shows nothing of the app.",
      ]);
    } finally {
      await page.close();
    }
  });

  test('a compare matches each check by its place, so a sentence a step recorded twice keeps both outcomes', async () => {
    // Attest records "verb completed" for an operation with no check of its own. Here an
    // operation of that kind passes before the step's own operation, whose one check reads the
    // same and fails at the base revision.
    const runs = Object.fromEntries(
      ['base', 'proposed'].map((name) => {
        const dir = path.join(scratch.dir, `checked-twice-${name}`);
        cpSync(path.join(FIXTURES, 'runs', name), dir, { recursive: true });
        const report = JSON.parse(readFileSync(path.join(dir, 'run-report.json'), 'utf8'));
        const step = report.scenarios[0].report.steps[1];
        const first = structuredClone(step.operations[0]);
        Object.assign(first, { status: 'passed', checks: [{ check: 'verb completed', outcome: 'passed' }], evidence: [] });
        step.operations[0].checks[0].check = 'verb completed';
        step.operations.unshift(first);
        writeFileSync(path.join(dir, 'run-report.json'), JSON.stringify(report));
        return [name, dir];
      }),
    );
    const request = requestFile('checked-twice', (r) => {
      r.evidence = { 'base-run': { ...r.evidence['base-run'], run: runs.base }, 'proposed-run': { ...r.evidence['proposed-run'], run: runs.proposed } };
      const side = (from: string) => ({ from, scenario: 'The board offers Clear done', steps: ['Sam is offered Clear done'] });
      r.story = [{ caption: 'The step that checked one sentence twice.', compare: { base: side('base-run'), proposed: side('proposed-run') } }];
    });
    const resolution = lintRequest(request);
    assert.deepEqual(resolution.findings.filter((f) => f.severity === 'error'), []);
    const page = await (browser as NonNullable<typeof browser>).newPage({ viewport: VIEWPORT });
    let html: string;
    try {
      [html] = await sceneDocuments(page, resolution, resolution.scenes[0] as ResolvedScene);
    } finally {
      await page.close();
    }
    const row = (operation: number, base: string): string =>
      `<div class="row"><span>“verb completed” <span class="where">operation ${operation} · <span class="mono">web/tasks/clearDoneOffered</span></span></span> base: <span class="tag ${base}">${base}</span> proposed: <span class="tag passed">passed</span></div>`;
    assert.ok(html.includes(row(1, 'passed') + row(2, 'failed')), html.slice(html.indexOf('WHAT THE RUNS CHECKED')));
  });

  test("a compare shows the values each side names in that side's panel, with room for them and a note beside a tall picture", async () => {
    const compare = (name: string, side: (from: string) => Record<string, unknown>): string =>
      requestFile(name, (r) => {
        r.evidence = { 'base-run': r.evidence['base-run'], 'proposed-run': r.evidence['proposed-run'] };
        r.story = [{ caption: 'What the step recorded at each revision.', compare: { base: side('base-run'), proposed: side('proposed-run') } }];
      });
    const request = compare('compare-recorded', (from) => ({ from, scenario: 'Clearing removes only the done tasks', steps: ['Sam clears the done tasks'], recorded: ['asked', 'confirmed'] }));
    const resolution = lintRequest(request);
    assert.deepEqual(resolution.findings.filter((f) => f.severity === 'error'), []);
    const page = await (browser as NonNullable<typeof browser>).newPage({ viewport: VIEWPORT });
    try {
      const [html] = await sceneDocuments(page, resolution, resolution.scenes[0] as ResolvedScene);
      await page.setContent(html);
      assert.deepEqual(await page.locator('.panel').evaluateAll((panels) => panels.map((p) => p.querySelector('.recorded')?.textContent ?? null)), [
        'What the step recorded: asked = false · confirmed = false',
        'What the step recorded: asked = true · confirmed = true',
      ]);
    } finally {
      await page.close();
    }

    // The whole phone-sized picture is as tall as the room lets it be, so the values and the
    // note fit only when the scene makes room for them beside it.
    const note = 'The whole screen as the step left it, uncropped, so the viewer sees where the button sits on the board and what else it shows.';
    const tall = compare('compare-recorded-tall', (from) => ({ from, scenario: 'The board offers Clear done', steps: ['Sam is offered Clear done'], picture: 'web/002-inspect.png', recorded: ['offered'], note }));
    const res = await makeShowcase({ requestPath: tall, outDir: path.join(scratch.dir, 'compare-recorded-tall'), stills: true, log: () => {} });
    const account = JSON.parse(readFileSync(res.account, 'utf8'));
    assert.deepEqual(account.scenes[0].items.map((i: any) => i.recorded.map((v: any) => `${v.key} = ${v.value}`)), [['offered = false'], ['offered = true']]);
  });

  test('each role keeps its place from scene to scene, and the header names what the scene compares', async () => {
    const request = requestFile('roles', (r) => {
      r.evidence = {
        'base-run': r.evidence['base-run'],
        'proposed-run': r.evidence['proposed-run'],
        'broken-copy': { kind: 'validation-run', tool: 'attest', run: path.join(FIXTURES, 'runs', 'proposed-one-scenario'), revision: null, role: 'deliberately-broken-copy', note: 'A copy whose Clear done was broken on purpose.' },
      };
      const side = (from: string) => ({ from, scenario: 'The board offers Clear done', steps: ['Sam is offered Clear done'], picture: 'web/002-inspect.png', crop: [0, 220, 390, 270] });
      r.story = [
        { caption: 'The proposed run named first, the broken copy second.', evidence: [side('proposed-run'), side('broken-copy')] },
        { caption: 'Three items, the proposed run named first.', evidence: [side('proposed-run'), side('base-run'), side('broken-copy')] },
        { caption: 'The proposed run named first.', results: { runs: ['proposed-run', 'base-run'] } },
      ];
    });
    const resolution = lintRequest(request);
    assert.deepEqual(resolution.findings.filter((f) => f.severity === 'error'), []);
    const page = await (browser as NonNullable<typeof browser>).newPage({ viewport: VIEWPORT });
    const drawn = async (i: number) => {
      const [html] = await sceneDocuments(page, resolution, resolution.scenes[i] as ResolvedScene);
      await page.setContent(html);
      return page.evaluate(() => ({
        label: document.querySelector('header > span')?.textContent,
        compares: document.querySelector('header .revs')?.textContent,
        panels: [...document.querySelectorAll('.panel')].map((p) => {
          const box = p.getBoundingClientRect();
          return { role: p.querySelector('.tag')?.textContent, left: box.left, top: box.top };
        }),
        columns: [...document.querySelectorAll('thead th')].slice(1).map((th) => th.querySelector('.tag')?.textContent),
      }));
    };
    try {
      const pair = await drawn(0);
      assert.equal(pair.label, 'Diagnostic: a copy of the app broken on purpose');
      assert.equal(pair.compares, 'deliberately broken copy · proposed 69e6e4a');
      assert.deepEqual(pair.panels.map((p) => p.role), ['deliberately broken copy', 'after · proposed 69e6e4a']);
      assert.ok(pair.panels[1].left > pair.panels[0].left, 'the proposed run sits right of its counterpart');

      const three = await drawn(1);
      assert.equal(three.compares, 'base a673781 · deliberately broken copy · proposed 69e6e4a');
      assert.deepEqual(three.panels.map((p) => p.role), ['before · base a673781', 'deliberately broken copy', 'after · proposed 69e6e4a']);
      assert.equal(three.panels[2].left, three.panels[1].left, 'the proposed run takes the right column of its row');
      assert.ok(three.panels[2].top > three.panels[1].top);

      const results = await drawn(2);
      assert.equal(results.label, 'The whole run, so the highlights keep their meaning');
      assert.equal(results.compares, 'base a673781 · proposed 69e6e4a');
      assert.deepEqual(results.columns, ['before · base a673781', 'after · proposed 69e6e4a']);
    } finally {
      await page.close();
    }
    const res = await makeShowcase({ requestPath: request, outDir: path.join(scratch.dir, 'roles'), stills: true, log: () => {} });
    const account = JSON.parse(readFileSync(res.account, 'utf8'));
    assert.deepEqual(account.scenes[0].items.map((i: any) => i.evidence), ['broken-copy', 'proposed-run']);
    assert.deepEqual(account.scenes[2].runs.map((r: any) => r.evidence), ['base-run', 'proposed-run']);
  });

  test('paired pictures share one canvas, which text above or below them, a side with no picture and a side with no counterpart move none of, and a side with no picture says whether its steps recorded one', async () => {
    const note = 'A copy whose Clear done was broken on purpose, so the check that reads it should fail. This line wraps in its panel.';
    const request = requestFile('canvas', (r) => {
      r.evidence = {
        'base-run': r.evidence['base-run'],
        'proposed-run': r.evidence['proposed-run'],
        'broken-copy': { kind: 'validation-run', tool: 'attest', run: path.join(FIXTURES, 'runs', 'proposed-one-scenario'), revision: null, role: 'deliberately-broken-copy', note },
        'dry-run': r.evidence['dry-run'],
      };
      const offered = (from: string, more: Record<string, unknown> = {}) => ({ from, scenario: 'The board offers Clear done', steps: ['Sam is offered Clear done'], picture: 'web/002-inspect.png', crop: [0, 220, 390, 270], ...more });
      const clears = { scenario: 'Clearing removes only the done tasks', steps: ['Sam clears the done tasks'] };
      r.story = [
        { caption: 'The broken copy, its note above its picture.', evidence: [offered('proposed-run', { recorded: ['offered'], note: 'A note below the picture.' }), offered('broken-copy')] },
        { caption: 'A base side whose step recorded no picture.', compare: { base: { from: 'base-run', ...clears }, proposed: { from: 'proposed-run', ...clears, picture: 'web/007-click.png', crop: [10, 340, 370, 160] } } },
        { caption: 'A base side with no counterpart.', compare: { base: { absent: 'The base revision had no such screen.' }, proposed: offered('proposed-run') } },
        { caption: 'Two crops of one width, one of them the whole screen.', evidence: [offered('proposed-run', { crop: [0, 0, 390, 844] }), offered('broken-copy')] },
        // The dry run's step recorded web/001-goto.png, and Attest never pulled it into the run's directory.
        { caption: 'A side whose step recorded a picture that never landed.', evidence: [{ from: 'dry-run', scenario: 'The board offers Clear done', steps: ['Sam opens the board'] }, offered('proposed-run', { steps: ['Sam opens the board'], picture: 'web/001-goto.png' })] },
      ];
    });
    const resolution = lintRequest(request);
    assert.deepEqual(resolution.findings.filter((f) => f.severity === 'error'), []);
    const page = await (browser as NonNullable<typeof browser>).newPage({ viewport: VIEWPORT });
    const drawn = async (i: number) => {
      const [html] = await sceneDocuments(page, resolution, resolution.scenes[i] as ResolvedScene);
      await page.setContent(html);
      return page.evaluate(() => {
        const box = (e: Element | null) => {
          const b = (e as Element).getBoundingClientRect();
          return { top: b.top, width: b.width, height: b.height };
        };
        return [...document.querySelectorAll('.panel')].map((p) => ({
          canvas: box(p.querySelector('.canvas')),
          shot: p.querySelector('.shot') ? box(p.querySelector('.shot')) : null,
          what: p.querySelector('.what') ? box(p.querySelector('.what')).height : 0,
          instead: p.querySelector('.nopicture')?.textContent ?? null,
        }));
      });
    };
    try {
      const [broken, proposed] = await drawn(0);
      assert.ok(broken.what > 20, `the broken copy's note above its picture is ${broken.what}px tall`);
      assert.deepEqual(broken.canvas, proposed.canvas);
      assert.deepEqual(broken.shot, proposed.shot);

      const [base, after] = await drawn(1);
      assert.equal(base.shot, null);
      assert.equal(base.instead, 'The run recorded no picture at this step.');
      assert.deepEqual(base.canvas, after.canvas);
      assert.ok((after.shot as { height: number }).height > 100);

      const [absent, present] = await drawn(2);
      assert.equal(absent.instead, 'no counterpartThe base revision had no such screen.');
      assert.deepEqual(absent.canvas, present.canvas);

      // One scale for the scene: the part of the screen each crop holds shows at one size.
      const [part, whole] = await drawn(3);
      assert.equal((part.shot as { width: number }).width, (whole.shot as { width: number }).width);
      assert.equal(part.shot?.top, whole.shot?.top);
      assert.ok((whole.shot as { height: number }).height > (part.shot as { height: number }).height * 2);

      const [unlanded, landed] = await drawn(4);
      assert.equal(unlanded.shot, null);
      assert.equal(unlanded.instead, 'No picture of this step is shown.');
      assert.deepEqual(unlanded.canvas, landed.canvas);
    } finally {
      await page.close();
    }
  });

  test('a scene gives the picture its room and leaves runs and picture paths to the account; the change scene holds the change, and the closing card what the scenes leave out', async () => {
    const resolution = lintRequest(SAMPLE);
    const page = await (browser as NonNullable<typeof browser>).newPage({ viewport: VIEWPORT });
    const runIds = [...resolution.items.values()].map((item) => (item.evidence?.kind === 'validation-run' ? item.evidence.run.id : ''));
    try {
      for (const i of [1, 2, 3]) {
        const [html] = await sceneDocuments(page, resolution, resolution.scenes[i] as ResolvedScene);
        await page.setContent(html);
        const text = await page.evaluate(() => document.body.textContent as string);
        for (const id of runIds) assert.ok(!text.includes(id), `scene ${i + 1} names run ${id}`);
        assert.ok(!/web\/\d{3}-/.test(text), `scene ${i + 1} names a picture's path`);
        assert.ok(!/as the run recorded it|scenarios? passed/.test(text), `scene ${i + 1} repeats a run's counts or the words of each step's status`);
        assert.match((await page.locator('footer.source').textContent()) as string, /^Outcomes as Attest 0\.5\.2 recorded them\./);
      }
      const [change] = await sceneDocuments(page, resolution, resolution.scenes[0] as ResolvedScene);
      await page.setContent(change);
      const text = await page.evaluate(() => document.body.textContent as string);
      assert.ok(!/shown from|set aside|looked for|reference picture|dry run/i.test(text), text);
      assert.match(text, /the sample app with Clear done and its confirmation/);
    } finally {
      await page.close();
    }
    assert.deepEqual(closingSections(resolution), [
      { title: 'limits — what the evidence cannot show', items: JSON.parse(readFileSync(SAMPLE, 'utf8')).limits },
      { title: 'looked for and not found', items: ['The repository keeps no reference picture of the board, so nothing here is a visual-test result.'] },
      { title: 'set aside', items: ["The superseded attempt at the proposed revision, run failed · 0 of 2 scenarios passed (simulated browser): A dry run, whose web outcomes Attest's stub decided, so it shows nothing of the app."] },
    ]);
  });

  test("a showcase of captures shows each step by number with its outcome in a capture's words, and the account gives each capture's facts as its record holds them", async () => {
    const out = path.join(scratch.dir, 'captures');
    const res = await runCli(['showcase', path.relative(REPO, CAPTURE_SAMPLE), '-o', out, '--stills'], { env: quiet });
    assert.equal(res.code, 0, res.stdout + res.stderr);
    const account = JSON.parse(readFileSync(path.join(out, 'account.json'), 'utf8'));
    assert.deepEqual(account.scenes.map((s: any) => s.kind), ['change', 'compare', 'compare', 'compare', 'results', 'results']);
    const [base, proposed] = account.scenes[1].items;
    const printed = readEvidence(path.join(CAPTURES, 'base')) as CaptureEvidence;
    assert.ok(base.revisionKnownFrom.startsWith(printed.revision.knownFrom), base.revisionKnownFrom);
    assert.deepEqual(
      { ...base, revisionKnownFrom: undefined, fullResults: undefined },
      {
        side: 'base',
        kind: 'capture',
        evidence: 'base-capture',
        role: 'base revision',
        revision: 'a6737817904f5864ba556d24d10c180fa8d4cb98',
        revisionKnownFrom: undefined,
        recordedCommit: 'a6737817904f5864ba556d24d10c180fa8d4cb98',
        tool: printed.maker,
        madeWith: printed.madeWith,
        script: printed.script,
        surface: 'page',
        reach: printed.reach,
        captureOutcome: 'failed',
        stepCounts: { failed: 2, passed: 5 },
        steps: [{ step: 5, caption: 'Tab reaches Clear done, and Enter opens its dialog', outcome: 'failed', reason: printed.steps[4].reason, checks: printed.steps[4].checks }],
        picture: 'base/05-tab-reaches-clear-done-and-enter-opens-its.png',
        note: null,
        fullResults: undefined,
      },
    );
    assert.deepEqual(base.fullResults.map((ref: string) => follow(out, ref)), [realpathSync(path.join(CAPTURES, 'base.steps.json'))]);
    assert.deepEqual([proposed.captureOutcome, proposed.steps[0].outcome], ['passed', 'passed']);
    assert.deepEqual(account.scenes[4].runs.map((r: any) => [r.kind, r.evidence, r.captureOutcome]), [['capture', 'base-capture', 'failed'], ['capture', 'proposed-capture', 'passed']]);
    assert.deepEqual(account.evidence.map((e: any) => [e.kind, e.evidence, follow(out, e.location), e.steps?.length ?? e.scenarios.length]), [
      ['capture', 'base-capture', realpathSync(path.join(CAPTURES, 'base')), 7],
      ['capture', 'proposed-capture', realpathSync(path.join(CAPTURES, 'proposed')), 7],
      ['validation-run', 'base-run', fixtureRun('base'), 2],
      ['validation-run', 'proposed-run', fixtureRun('proposed'), 2],
    ]);

    // A capture's scenes show its steps by number in a capture's words, never a run's.
    const resolution = lintRequest(CAPTURE_SAMPLE);
    const page = await (browser as NonNullable<typeof browser>).newPage({ viewport: VIEWPORT });
    try {
      const textOf = async (i: number): Promise<string> => {
        const [html] = await sceneDocuments(page, resolution, resolution.scenes[i] as ResolvedScene);
        await page.setContent(html);
        return page.evaluate(() => document.body.textContent as string);
      };
      const compare = await textOf(2);
      assert.match(compare, /“Sprint board — by keyboard alone”/);
      assert.match(compare, /step 6 · “Escape closes the dialog, and focus returns to Clear done”/);
      assert.match(compare, /WHAT THE CAPTURES CHECKED AT THIS STEPProve: “focus is back on the button that opened the dialog — `focused #clear-done`”  ?base: failed proposed: passed/i);
      assert.match(compare, /Fail if: “the done task was removed — `count \.task == 0`” +base: no result proposed: passed/i);
      assert.match(compare, /Outcomes as sprintshow \d+\.\d+\.\d+ recorded them\.$/);
      const results = await textOf(4);
      assert.match(results, /capture failed · 5 of 7 steps passed/);
      for (const text of [compare, results]) assert.ok(!/scenario|operation|session|corpus/i.test(text), text);
    } finally {
      await page.close();
    }
  });

  test("a story that opens with its change scene opens the video with it, in the cover's place, and a story that opens otherwise keeps the cover", async () => {
    const label = JSON.parse(readFileSync(SAMPLE, 'utf8')).label as string;
    const opening = await makeShowcase({ requestPath: requestFile('opens-with-change'), outDir: path.join(scratch.dir, 'opens-with-change'), stills: true, log: () => {} });
    assert.deepEqual(opening.stills.map((s) => path.basename(s)), STILLS);
    const later = requestFile('change-later', (r) => r.story.push(r.story.shift()));
    const closing = await makeShowcase({ requestPath: later, outDir: path.join(scratch.dir, 'change-later'), stills: true, log: () => {} });
    assert.equal(path.basename(closing.stills[0]), '00-cover.png');
    assert.equal(closing.stills.length, STILLS.length + 1);

    const page = await (browser as NonNullable<typeof browser>).newPage({ viewport: VIEWPORT });
    try {
      const text = async (resolution: Resolution, scene: number): Promise<{ header: string; label: string | null }> => {
        const [html] = await sceneDocuments(page, resolution, resolution.scenes[scene] as ResolvedScene);
        await page.setContent(html);
        const labels = page.locator('p.label');
        return { header: (await page.locator('header > span').first().textContent()) as string, label: (await labels.count()) === 0 ? null : await labels.textContent() };
      };
      assert.deepEqual(await text(lintRequest(SAMPLE), 0), { header: 'sprintshow · showcase · what changed', label });
      const moved = lintRequest(later);
      assert.deepEqual(await text(moved, moved.scenes.length - 1), { header: 'What changed', label: null });
    } finally {
      await page.close();
    }
  });

  test("the README's example request draws: its compare's whole phone-sized pictures take the room the panels' text leaves", async () => {
    const res = await makeShowcase({ requestPath: readmeRequest(scratch.dir), outDir: path.join(scratch.dir, 'readme'), stills: true, log: () => {} });
    assert.equal(res.stills.length, 4);
  });

  test('a side that names no steps shows each step of its scenario, and the account lists those steps', async () => {
    const request = requestFile('every-step', (r) => {
      r.evidence = { 'proposed-run': r.evidence['proposed-run'] };
      r.story = [{ caption: 'Every step of the proposed run.', evidence: [{ from: 'proposed-run', scenario: 'The board offers Clear done', picture: 'web/002-inspect.png' }] }];
    });
    const resolution = lintRequest(request);
    const page = await (browser as NonNullable<typeof browser>).newPage({ viewport: VIEWPORT });
    let html: string;
    try {
      [html] = await sceneDocuments(page, resolution, resolution.scenes[0] as ResolvedScene);
    } finally {
      await page.close();
    }
    const res = await makeShowcase({ requestPath: request, outDir: path.join(scratch.dir, 'every-step'), stills: true, log: () => {} });
    const steps = JSON.parse(readFileSync(res.account, 'utf8')).scenes[0].items[0].steps;
    assert.deepEqual(steps.map((s: any) => [s.text, s.status]), [['Sam opens the board', 'passed'], ['Sam is offered Clear done', 'passed']]);
    for (const s of steps) assert.ok(html.includes(` · “${s.text}” <span class="tag ${s.status}">`), `the scene shows no step “${s.text}”`);
  });

  test('a scene or card that holds more than its still shows is refused, naming it', async () => {
    const lines = Array.from({ length: 40 }, (_, i) => `Line ${i + 1} of a summary too long for the scene.`);
    const tooLong = requestFile('too-long-scene', (r) => (r.change.summary = lines));
    await assert.rejects(makeShowcase({ requestPath: tooLong, outDir: path.join(scratch.dir, 'too-long-scene'), stills: true, log: () => {} }), /^Error: showcase: scene 1 holds more than its still shows, so part of it would be cut off; make it hold less$/);
    const tooMany = requestFile('too-many-limits', (r) => (r.limits = lines));
    await assert.rejects(makeShowcase({ requestPath: tooMany, outDir: path.join(scratch.dir, 'too-many-limits'), stills: true, log: () => {} }), /^Error: showcase: the closing card holds more than its still shows/);
  });

  test('an evidence panel that holds more than its still shows is refused: many checks, a long check, a wide value', async () => {
    const cases: [string, (report: any) => void, Record<string, unknown>][] = [
      [
        'many-checks',
        (report) => {
          // Attest stops at a step's first failed check, so the failed check is its last.
          const scenario = report.scenarios[0];
          const step = scenario.report.steps[1];
          step.operations[0].checks = Array.from({ length: 32 }, (_, i) => ({ check: `the board shows mark ${i + 1}`, expr: 'true', outcome: i === 31 ? 'failed' : 'passed', actual: i === 31 ? false : null }));
          step.status = step.operations[0].status = scenario.report.outcome = report.finalizeStatus = 'failed';
        },
        { scenario: 'The board offers Clear done', steps: ['Sam is offered Clear done'] },
      ],
      [
        'long-check',
        (report) => (report.scenarios[1].report.steps[2].operations[0].checks[0].check = `the list holds one task, ${'and this check goes on for a long while '.repeat(160)}`),
        { scenario: 'Clearing removes only the done tasks', steps: ['only the open task is left'], picture: 'web/009-inspect.png' },
      ],
      [
        'wide-value',
        (report) => (report.scenarios[1].report.steps[2].operations[0].envelope.data.first = 'x'.repeat(400)),
        { scenario: 'Clearing removes only the done tasks', steps: ['only the open task is left'], picture: 'web/009-inspect.png', recorded: ['first'] },
      ],
    ];
    for (const [name, edit, side] of cases) {
      const run = path.join(scratch.dir, `overfull-${name}-run`);
      cpSync(path.join(FIXTURES, 'runs', 'proposed'), run, { recursive: true });
      const report = JSON.parse(readFileSync(path.join(run, 'run-report.json'), 'utf8'));
      edit(report);
      writeFileSync(path.join(run, 'run-report.json'), JSON.stringify(report));
      const request = requestFile(`overfull-${name}`, (r) => {
        r.evidence = { proposed: { kind: 'validation-run', tool: 'attest', run, revision: 'proposed' } };
        r.story = [{ caption: 'What the run recorded.', evidence: [{ from: 'proposed', ...side }] }];
      });
      assert.deepEqual(lintRequest(request).findings.filter((f) => f.severity === 'error'), [], name);
      await assert.rejects(makeShowcase({ requestPath: request, outDir: path.join(scratch.dir, `overfull-${name}`), stills: true, log: () => {} }), /^Error: showcase: scene 1 holds more than its still shows/, name);
    }
  });

  test('a request lint finds an error in is refused before anything is drawn', async () => {
    const out = path.join(scratch.dir, 'refused');
    const res = await runCli(['showcase', requestFile('refused', (r) => (r.story[3].evidence[0].picture = 'web/010-inspect.png')), '-o', out, '--stills'], { env: quiet });
    assert.equal(res.code, 1);
    assert.match(res.stderr, /showcase: request lint found 1 error\(s\), so nothing was drawn:\n {2}✖ scene 4: item 1: the step "only the open task is left" of run .* recorded no picture "web\/010-inspect\.png"/);
    assert.equal(existsSync(out), false);
  });
  test('a capture among the outputs a showcase replaces is refused before anything is removed or written, by its own path, a link or a second name', async () => {
    const base = path.join(CAPTURES, 'base');
    const record = readFileSync(stepRecordPath(base), 'utf8');
    // The base capture as `sprintshow run --screenshots <out>/scenes` saves it: its record names each PNG under scenes/.
    const own = path.join(scratch.dir, 'capture-as-outputs');
    cpSync(base, path.join(own, 'scenes'), { recursive: true });
    writeFileSync(stepRecordPath(path.join(own, 'scenes')), record.replaceAll('"base/', '"scenes/'));
    // The base capture saved elsewhere, with an output directory whose stills' directory links to it.
    const elsewhere = path.join(scratch.dir, 'capture-elsewhere');
    cpSync(base, path.join(elsewhere, 'base'), { recursive: true });
    writeFileSync(stepRecordPath(path.join(elsewhere, 'base')), record);
    const linked = path.join(scratch.dir, 'outputs-linked');
    mkdirSync(linked);
    symlinkSync(path.join(elsewhere, 'base'), path.join(linked, 'scenes'));
    // The same capture, with an output directory whose account is a second name of its record.
    const named = path.join(scratch.dir, 'outputs-named');
    mkdirSync(named);
    linkSync(stepRecordPath(path.join(elsewhere, 'base')), path.join(named, 'account.json'));

    const cases: [string, string, string][] = [[path.join(own, 'scenes'), own, own], [path.join(elsewhere, 'base'), linked, elsewhere], [path.join(elsewhere, 'base'), named, elsewhere]];
    for (const [capture, out, holds] of cases) {
      const before = files(holds);
      const request = path.join(scratch.dir, `${path.basename(out)}.json`);
      writeFileSync(request, JSON.stringify({
        showcase: 1,
        change: { title: 'The board by keyboard', summary: ['The board takes a task by keyboard.'], base: { revision: 'a6737817904f5864ba556d24d10c180fa8d4cb98' }, proposed: { revision: '69e6e4a1dc5ee3a7697ec9e1d5b265c216f4b07e' } },
        evidence: { captured: { kind: 'capture', screenshots: capture, revision: 'base' } },
        story: [{ caption: 'The board takes a task.', evidence: [{ from: 'captured', step: 2 }] }],
      }));
      assert.equal(lintRequest(request).findings.filter((f) => f.severity === 'error').length, 0, `${out}: the request lints`);
      const res = await runCli(['showcase', request, '-o', out, '--stills'], { env: quiet });
      assert.equal(res.code, 1, res.stdout + res.stderr);
      assert.match(res.stderr, /showcase: evidence "captured" holds .*, an output a showcase in .* replaces, so nothing was drawn/);
      assert.deepEqual(files(holds), before, `${out}: the capture keeps every file, byte for byte`);
    }
  });
});

describe('sprintshow showcase', { skip }, () => {
  test('encodes the stills into showcase.mp4, and a later showcase removes what it does not write', async () => {
    const out = path.join(scratch.dir, 'video');
    const env = { ...quiet, FFMPEG_BIN: stubFfmpeg(scratch.dir) };
    const video = await runCli(['showcase', path.relative(REPO, SAMPLE), '-o', out], { env });
    assert.equal(video.code, 0, video.stdout + video.stderr);
    assert.match(video.stdout, /✅ silent showcase → .*video\/showcase\.mp4/);
    assert.ok(existsSync(path.join(out, 'showcase.mp4')));

    const shorter = requestFile('shorter', (r) => {
      r.story = r.story.slice(0, 2);
      r.evidence['proposed-again'].note = 'One scenario again, at the proposed revision.';
    });
    const stills = await runCli(['showcase', shorter, '-o', out, '--stills'], { env });
    assert.equal(stills.code, 0, stills.stdout + stills.stderr);
    assert.equal(existsSync(path.join(out, 'showcase.mp4')), false, 'a video of the earlier request is removed');
    assert.deepEqual(readdirSync(path.join(out, 'scenes')).sort(), ['01-with-this-change-the-board-can-clear-its-done.png', '02-before-the-board-offers-no-clear-done-after-it.png', '03-limits.png']);
  });

  test('a showcase that fails after it starts drawing leaves no video, account or still of an earlier one', async () => {
    const out = path.join(scratch.dir, 'failed-rerun');
    const env = { ...quiet, FFMPEG_BIN: stubFfmpeg(scratch.dir) };
    const first = await runCli(['showcase', path.relative(REPO, SAMPLE), '-o', out], { env });
    assert.equal(first.code, 0, first.stdout + first.stderr);
    assert.ok(existsSync(path.join(out, 'showcase.mp4')));

    const overfull = requestFile('overfull-rerun', (r) => (r.change.summary = Array.from({ length: 40 }, (_, i) => `Line ${i + 1} of a summary too long for the scene.`)));
    const rerun = await runCli(['showcase', overfull, '-o', out], { env });
    assert.equal(rerun.code, 1, rerun.stdout + rerun.stderr);
    assert.match(rerun.stderr, /showcase: scene 1 holds more than its still shows/);
    assert.equal(existsSync(path.join(out, 'showcase.mp4')), false, "the earlier request's video is removed");
    assert.equal(existsSync(path.join(out, 'account.json')), false, "the earlier request's account is removed");
    assert.deepEqual(readdirSync(path.join(out, 'scenes')), []);
  });

  test("removes each record a terminal capture left beside its video, its stills' directory or a still", async () => {
    const out = path.join(scratch.dir, 'over-a-capture');
    const env = { ...quiet, FFMPEG_BIN: stubFfmpeg(scratch.dir) };
    const script = path.join(scratch.dir, 'terminal.md');
    writeFileSync(script, '# Demo: A terminal\n\n**Terminal:** 40x6\n\n## Steps\n\n1. **One step**\n   `run echo one`\n');
    const video = path.join(out, 'showcase.mp4');
    const scenes = path.join(out, 'scenes');
    const cover = path.join(scenes, '00-cover.png');
    const run = await runCli(['run', script, '--cwd', scratch.dir, '--mode', 'proof', '--no-narrate', '-o', video, '--screenshots', scenes], { cwd: scratch.dir, env });
    assert.equal(run.code, 0, run.stdout + run.stderr);
    const shot = await runCli(['screenshot', script, '--cwd', scratch.dir, '-o', cover], { cwd: scratch.dir, env });
    assert.equal(shot.code, 0, shot.stdout + shot.stderr);
    const records = [textRecordPath(video), textRecordPath(scenes), stepRecordPath(scenes), textRecordPath(cover)];
    for (const record of records) assert.ok(existsSync(record), `the capture wrote ${path.basename(record)}`);

    const res = await runCli(['showcase', path.relative(REPO, SAMPLE), '-o', out], { env });
    assert.equal(res.code, 0, res.stdout + res.stderr);
    for (const record of records) assert.equal(existsSync(record), false, `${path.basename(record)} is removed`);
    assert.deepEqual(readdirSync(scenes).sort(), STILLS);
  });

  test('a record beside its video that cannot be removed stops the showcase before it draws', async () => {
    const out = path.join(scratch.dir, 'record-held');
    const env = { ...quiet, FFMPEG_BIN: stubFfmpeg(scratch.dir) };
    mkdirSync(textRecordPath(path.join(out, 'showcase.mp4')), { recursive: true });
    const res = await runCli(['showcase', path.relative(REPO, SAMPLE), '-o', out], { env });
    assert.equal(res.code, 1, res.stdout + res.stderr);
    assert.match(res.stderr, /showcase\.mp4\.text\.json/);
    assert.deepEqual(readdirSync(path.join(out, 'scenes')), [], 'no still');
    assert.equal(existsSync(path.join(out, 'account.json')), false, 'no account');
    assert.equal(existsSync(path.join(out, 'showcase.mp4')), false, 'no video');
  });

  test('voices each frame\'s narration: the cover\'s title, each scene\'s narration or caption, and the closing card', { skip: needsFfmpeg }, async () => {
    const tone = path.join(scratch.dir, 'tone.mp3');
    execFileSync(ffmpegBin() as string, ['-y', '-f', 'lavfi', '-i', 'sine=frequency=880:sample_rate=24000:duration=0.4', '-c:a', 'libmp3lame', tone], { stdio: ['ignore', 'pipe', 'pipe'] });
    const audio = new Uint8Array(readFileSync(tone));
    const voiced: string[] = [];
    const realFetch = globalThis.fetch;
    const realKey = process.env.OPENAI_API_KEY;
    globalThis.fetch = (async (input: string | URL | Request, init?: RequestInit) => {
      const url = input instanceof Request ? input.url : String(input);
      if (!url.startsWith('https://api.openai.com/')) return realFetch(input, init);
      voiced.push(JSON.parse(String(init?.body)).input as string);
      return new Response(audio, { status: 200, headers: { 'Content-Type': 'audio/mpeg' } });
    }) as typeof fetch;
    process.env.OPENAI_API_KEY = 'stub';
    try {
      const request = requestFile('narrated', (r) => {
        r.story = [r.story[1], r.story[0]];
        r.story[0].narration = 'Look at the bottom right of each board.';
        r.evidence['proposed-again'].note = 'One scenario again, at the proposed revision.';
      });
      const res = await makeShowcase({ requestPath: request, outDir: path.join(scratch.dir, 'narrated'), log: () => {} });
      assert.equal(res.narrated, true);
    } finally {
      globalThis.fetch = realFetch;
      if (realKey === undefined) delete process.env.OPENAI_API_KEY;
      else process.env.OPENAI_API_KEY = realKey;
    }
    assert.deepEqual(voiced, [
      "Clear the board's done tasks, once a confirmation is answered",
      'Look at the bottom right of each board.',
      'With this change, the board can clear its done tasks.',
      'What the evidence cannot show',
    ]);
  });

  test('needs a request and an output directory', async () => {
    const noOut = await runCli(['showcase', path.relative(REPO, SAMPLE)]);
    assert.equal(noOut.code, 1);
    assert.match(noOut.stderr, /showcase: an output directory \(-o <dir>\) is required/);
    const noRequest = await runCli(['showcase', '-o', 'out']);
    assert.match(noRequest.stderr, /showcase: a showcase request is required/);
  });
});
