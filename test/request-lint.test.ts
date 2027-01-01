// Tests for the showcase request (src/showcase-request.ts) and request lint
// (src/request-lint.ts): a request that breaks a rule of its format is refused, naming the
// field, before any evidence is read. Lint then resolves each reference against the
// committed Attest runs (test/fixtures/attest) and gives an error for each case of the
// design's failure table a validation run can meet: a location that holds no run it reads,
// a scenario, step, picture or value the results do not hold or that more than one named
// step holds, a picture that never landed
// or that the run's pull did not refresh, a compare side of the wrong role or of a simulated
// run, a pair whose sides name
// different checks or ran different definitions, and a cover hold where the story's change
// scene opens the video in the cover's place. It warns of a pair whose corpus hashes do
// not show the same definitions, of a caption past one line, and of each outcome the
// evidence holds that no scene shows, naming the instance of a scenario whose run holds its
// name more than once.
//
// Each case starts from the sample-app request, test/fixtures/attest/showcase.json, which
// lints with only its two pairs' warnings, and changes one thing. The README's example
// request lints against the same runs.
//
// A capture's side names its steps by number, and the parse refuses a validation run's
// fields on it and a step number on a run's side. Lint's capture cases start from the
// capture sample request, test/fixtures/captures/showcase.json, over the committed captures
// beside it: a step the capture does not hold, a crop past its PNG, a pair of different
// steps, a pair or a results scene that mixes kinds, a stated revision the recorded commit
// contradicts or shortens, a record that is missing, in another format or names a missing
// PNG, and a declared absence its location contradicts. It warns once for each capture of
// the failed and unchecked steps no scene shows. The cases that rest on how a capture's run
// reached its app are in capture-evidence.test.ts, over captures its test makes.

import { test, describe, after } from 'node:test';
import assert from 'node:assert/strict';
import { cpSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';

import { parseRequest } from '../src/showcase-request.ts';
import { lintRequest, type Resolution } from '../src/request-lint.ts';
import { readmeRequest, runCli, scratchDir, REPO } from './browser-fixture.ts';

const FIXTURES = path.join(REPO, 'test', 'fixtures', 'attest');
const SAMPLE = path.join(FIXTURES, 'showcase.json');
const CAPTURES = path.join(REPO, 'test', 'fixtures', 'captures');
const CAPTURE_SAMPLE = path.join(CAPTURES, 'showcase.json');

const scratch = scratchDir();
after(() => scratch.cleanup());
let written = 0;

/** The sample request, with each run named by its absolute path so it can be written anywhere. */
function sample(): Record<string, any> {
  const request = JSON.parse(readFileSync(SAMPLE, 'utf8'));
  for (const entry of Object.values<any>(request.evidence)) entry.run = path.join(FIXTURES, entry.run);
  return request;
}

/** Write the sample request with `change` applied, and return its path. */
function requestFile(change: (r: Record<string, any>) => void = () => {}): string {
  const request = sample();
  change(request);
  const file = path.join(scratch.dir, `request-${++written}.json`);
  writeFileSync(file, JSON.stringify(request, null, 2));
  return file;
}

const lint = (change?: (r: Record<string, any>) => void): Resolution => lintRequest(requestFile(change));

/** The capture sample request, with each item named by its absolute path so it can be written anywhere. */
function captureSample(): Record<string, any> {
  const request = JSON.parse(readFileSync(CAPTURE_SAMPLE, 'utf8'));
  for (const entry of Object.values<any>(request.evidence)) {
    if (entry.kind === 'capture') entry.screenshots = path.join(CAPTURES, entry.screenshots);
    else entry.run = path.join(CAPTURES, entry.run);
  }
  return request;
}

/** Lint the capture sample request with `change` applied. */
function lintCaptures(change: (r: Record<string, any>) => void = () => {}): Resolution {
  const request = captureSample();
  change(request);
  const file = path.join(scratch.dir, `request-${++written}.json`);
  writeFileSync(file, JSON.stringify(request, null, 2));
  return lintRequest(file);
}

/** A copy of the committed capture `name` in a directory of its own, with `change` applied to its record, and its screenshots directory. */
function capturedCopy(name: string, change: (record: Record<string, any>) => void = () => {}): string {
  const dir = path.join(scratch.dir, `capture-${++written}`);
  cpSync(path.join(CAPTURES, name), path.join(dir, name), { recursive: true });
  const record = JSON.parse(readFileSync(path.join(CAPTURES, `${name}.steps.json`), 'utf8'));
  change(record);
  writeFileSync(path.join(dir, `${name}.steps.json`), JSON.stringify(record, null, 2));
  return path.join(dir, name);
}
const errors = (r: Resolution): string[] => r.findings.filter((f) => f.severity === 'error').map((f) => `${f.step === null ? 'request' : `scene ${f.step}`}: ${f.message}`);
const warnings = (r: Resolution): string[] => r.findings.filter((f) => f.severity === 'warn').map((f) => `${f.step === null ? 'request' : `scene ${f.step}`}: ${f.message}`);

/** The scene of the sample request at `index` (0-based), to change. */
const scene = (r: Record<string, any>, index: number): any => r.story[index];

describe('parseRequest', () => {
  const refuse = (change: (r: Record<string, any>) => void, reason: RegExp): void => {
    const request = sample();
    change(request);
    assert.throws(() => parseRequest(JSON.stringify(request)), reason);
  };

  test('reads the sample request: its evidence in the order named, with each role', () => {
    const request = parseRequest(readFileSync(SAMPLE, 'utf8'));
    assert.deepEqual(request.evidence.map((e) => [e.id, e.revision, e.role]), [
      ['base-run', 'base', 'base'],
      ['proposed-run', 'proposed', 'proposed'],
      ['proposed-again', 'proposed', 'repeat'],
      ['dry-run', 'proposed', 'superseded-attempt'],
    ]);
    assert.deepEqual(request.story.map((s) => s.kind), ['change', 'compare', 'compare', 'evidence', 'results']);
  });

  test('refuses what does not parse, another format version and a field it does not know', () => {
    assert.throws(() => parseRequest('{ "showcase": 1,'), /^Error: request: does not parse as JSON/);
    refuse((r) => (r.showcase = 2), /request: showcase must be 1, the request format version this sprintshow reads/);
    refuse((r) => (r.lables = []), /request: lables is not a field this version reads; the request takes showcase, label, change/);
    refuse((r) => (scene(r, 1).compare.base.croped = [0, 0, 1, 1]), /request: story\[1\]\.compare\.base\.croped is not a field this version reads/);
    refuse((r) => (scene(r, 3).evidence[0].recorded = true), /request: story\[3\]\.evidence\[0\]\.recorded must be a list of the names of values its steps recorded$/);
    refuse((r) => (r.hold = 10), /^Error: request: hold must be an object, which takes cover, limits$/);
  });

  test('refuses a kept picture as evidence this version does not read, and a kind or a tool it does not know', () => {
    refuse((r) => (r.evidence.golden = { kind: 'kept-picture', path: 'list.png', revision: 'base' }), /request: evidence\.golden\.kind is "kept-picture", which this version of sprintshow does not read yet; it reads "validation-run" and "capture"$/);
    refuse((r) => (r.evidence.walk = { kind: 'video', revision: 'base' }), /request: evidence\.walk\.kind must be "validation-run" or "capture", the kinds of evidence this version reads$/);
    refuse((r) => (r.evidence['base-run'].tool = 'playwright'), /evidence\.base-run\.tool must be "attest"/);
  });

  test('reads a capture, and a capture side that names its steps by number, with the PNG of the step it names alone or of the one picture names', () => {
    const request = parseRequest(readFileSync(CAPTURE_SAMPLE, 'utf8'));
    assert.deepEqual(request.evidence.slice(0, 2), [
      { id: 'base-capture', kind: 'capture', screenshots: 'base', revision: 'base', role: 'base', note: null },
      { id: 'proposed-capture', kind: 'capture', screenshots: 'proposed', revision: 'proposed', role: 'proposed', note: null },
    ]);
    const compare = request.story[1].kind === 'compare' ? request.story[1] : null;
    assert.deepEqual(compare?.base, { kind: 'capture', from: 'base-capture', steps: [5], picture: 5, crop: [300, 160, 680, 370], callout: null, zoom: null, note: null });
    const sideOf = (fields: Record<string, unknown>): unknown => {
      const r = captureSample();
      r.story[1].compare.base = { from: 'base-capture', ...fields };
      const parsed = parseRequest(JSON.stringify(r)).story[1];
      return parsed.kind === 'compare' ? parsed.base : null;
    };
    assert.deepEqual(sideOf({ steps: [4, 5], picture: 5 }), { kind: 'capture', from: 'base-capture', steps: [4, 5], picture: 5, crop: null, callout: null, zoom: null, note: null });
    assert.deepEqual(sideOf({ steps: [4, 5] }), { kind: 'capture', from: 'base-capture', steps: [4, 5], picture: null, crop: null, callout: null, zoom: null, note: null });
    assert.deepEqual(sideOf({}), { kind: 'capture', from: 'base-capture', steps: [], picture: null, crop: null, callout: null, zoom: null, note: null });
  });

  test("refuses a capture side that names a validation run's fields, a run side that names a step by number, and a step that is no step's number", () => {
    const refuseCapture = (change: (r: Record<string, any>) => void, reason: RegExp): void => {
      const request = captureSample();
      change(request);
      assert.throws(() => parseRequest(JSON.stringify(request)), reason);
    };
    const base = (r: Record<string, any>): any => r.story[1].compare.base;
    refuseCapture((r) => (base(r).scenario = 'x'), /request: story\[1\]\.compare\.base\.scenario is a field of a validation run's side, and "base-capture" is a capture, whose side names its steps by number with step or steps$/);
    refuseCapture((r) => (base(r).recorded = ['count']), /story\[1\]\.compare\.base\.recorded is a field of a validation run's side/);
    refuseCapture((r) => (r.story[3].compare.base.step = 2), /request: story\[3\]\.compare\.base\.step is a field of a capture's side, and "base-run" is a validation run, whose side names its steps by their text with steps$/);
    refuseCapture((r) => (base(r).steps = [5]), /story\[1\]\.compare\.base\.step names one step, whose PNG the side shows, so it takes neither steps nor picture$/);
    refuseCapture((r) => (base(r).step = 0), /story\[1\]\.compare\.base\.step must be a step's number, a whole number from 1$/);
    refuseCapture((r) => (base(r).step = '5'), /story\[1\]\.compare\.base\.step must be a step's number/);
    refuseCapture((r) => (r.story[1].compare.base = { from: 'base-capture', steps: [4, 4] }), /story\[1\]\.compare\.base\.steps names step 4 more than once$/);
    refuseCapture((r) => (r.story[1].compare.base = { from: 'base-capture', steps: [4, 5], picture: 6 }), /story\[1\]\.compare\.base\.picture names step 6, which the side's steps do not hold; it names 4, 5$/);
    refuseCapture((r) => (r.story[1].compare.base = { from: 'base-capture', steps: [4], crop: [0, 0, 10, 10] }), /story\[1\]\.compare\.base frames or marks a picture it does not name/);
    refuseCapture((r) => delete r.evidence['base-capture'].screenshots, /evidence\.base-capture\.screenshots must be text that is not empty/);
    refuseCapture((r) => (r.evidence['base-capture'].run = 'base'), /evidence\.base-capture\.run is not a field this version reads; evidence\.base-capture takes kind, screenshots, revision, role, note/);
    refuseCapture((r) => (r.evidence['base-capture'].role = 'proposed'), /evidence\.base-capture\.role is "proposed", which is evidence of the proposed revision/);
  });

  test('holds each role to the revision it is evidence of', () => {
    refuse((r) => (r.evidence['base-run'].role = 'proposed'), /evidence\.base-run\.role is "proposed", which is evidence of the proposed revision, where its revision is "base"/);
    refuse(
      (r) => {
        r.evidence['dry-run'].revision = null;
        delete r.evidence['dry-run'].role;
      },
      /evidence\.dry-run\.role is missing: evidence of no revision names its role/,
    );
    refuse((r) => (r.evidence['proposed-again'].revision = null), /evidence\.proposed-again\.revision must name the revision a repeat ran at/);
    refuse((r) => (r.evidence.broken = { kind: 'validation-run', tool: 'attest', run: 'x', revision: 'proposed', role: 'deliberately-broken-copy', note: 'n' }), /evidence\.broken\.revision must be null: a deliberately broken copy is never a revision of the change/);
    refuse((r) => delete r.evidence['dry-run'].note, /evidence\.dry-run\.note is missing: a superseded attempt says what it is/);
    refuse((r) => delete r.evidence['base-run'].revision, /evidence\.base-run\.revision is missing/);
  });

  test('refuses a scene of no kind or two, a side that names no evidence, and a frame of no picture', () => {
    refuse((r) => (scene(r, 0).results = { runs: ['base-run'] }), /story\[0\] must take one of change, compare, evidence, results, where it takes change and results/);
    refuse((r) => delete scene(r, 0).change, /story\[0\] must take one of change, compare, evidence, results$/);
    refuse((r) => (scene(r, 3).evidence[0].from = 'proposed'), /story\[3\]\.evidence\[0\]\.from names "proposed", which the request's evidence does not name; it names base-run, proposed-run, proposed-again, dry-run/);
    refuse((r) => delete scene(r, 2).compare.base, /story\[2\]\.compare\.base must be an object/);
    refuse((r) => (scene(r, 2).compare.base.crop = [0, 0, 10, 10]), /story\[2\]\.compare\.base frames or marks a picture it does not name/);
    refuse((r) => (scene(r, 1).compare.proposed.callout = [0, 0, 390, 300]), /story\[1\]\.compare\.proposed\.callout must lie inside the crop/);
    refuse((r) => (scene(r, 1).compare.base = { absent: 'a' }) && (scene(r, 1).compare.proposed = { absent: 'b' }), /story\[1\]\.compare declares both sides absent/);
    refuse((r) => (scene(r, 4).results.repeats = ['proposed']), /story\[4\]\.results\.repeats\[0\] names "proposed", which the request's evidence does not name/);
    refuse((r) => (scene(r, 0).hold = 0), /story\[0\]\.hold must be a number of seconds above 0/);
  });
});

describe('lintRequest', () => {
  test('the sample request resolves, with a warning for each pair that stands on its step texts', () => {
    const r = lint();
    assert.deepEqual(errors(r), []);
    assert.deepEqual(warnings(r), [
      'scene 2: the two runs\' corpus hashes differ, so the pair stands on their identical step texts and definition files for scenario "The board offers Clear done"; the definitions\' contents were not compared',
      'scene 3: the two runs\' corpus hashes differ, so the pair stands on their identical step texts and definition files for scenario "Clearing removes only the done tasks"; the definitions\' contents were not compared',
    ]);
    assert.deepEqual(r.setAside.map((i) => i.entry.id), ['dry-run']);
    assert.deepEqual(r.notShown, []);
  });

  test('an item whose location holds no run it reads, or a run another writer made, is an error naming the item', () => {
    let r = lint((req) => (req.evidence['proposed-again'].run = path.join(REPO, 'examples')));
    assert.match(errors(r)[0], /^request: evidence "proposed-again" at .*examples: .*holds no run-report\.json, so it is no Attest run's directory/);
    const newer = path.join(scratch.dir, 'newer-run');
    cpSync(path.join(FIXTURES, 'runs', 'proposed-one-scenario'), newer, { recursive: true });
    const report = JSON.parse(readFileSync(path.join(newer, 'run-report.json'), 'utf8'));
    report.engine.version = '0.6.0';
    writeFileSync(path.join(newer, 'run-report.json'), JSON.stringify(report));
    r = lint((req) => (req.evidence['proposed-again'].run = newer));
    assert.match(errors(r)[0], /evidence "proposed-again" at .*: the run at .* was written by @sageox\/attest 0\.6\.0, and this sprintshow reads runs written by @sageox\/attest 0\.5\.1 or 0\.5\.2/);
  });

  test('a scenario, step, picture or value the results do not hold is an error naming what they hold', () => {
    assert.deepEqual(errors(lint((req) => (scene(req, 3).evidence[0].scenario = 'Clearing removes the done tasks'))), [
      'scene 4: item 1: evidence "proposed-run" holds no scenario "Clearing removes the done tasks"; run run_my6tz2cb-56d2c981a5238066 holds "The board offers Clear done", "Clearing removes only the done tasks"',
    ]);
    assert.match(errors(lint((req) => (scene(req, 3).evidence[0].steps = ['only the open task is shown'])))[0], /scene 4: item 1: scenario "Clearing removes only the done tasks" in run .* holds the steps "Sam has a list with one open task and one done task", "Sam clears the done tasks", "only the open task is left", and no step "only the open task is shown"/);
    assert.match(errors(lint((req) => (scene(req, 3).evidence[0].picture = 'web/007-click.png')))[0], /picture "web\/007-click\.png" is the evidence of step "Sam clears the done tasks", not of the step "only the open task is left"/);
    assert.match(errors(lint((req) => (scene(req, 3).evidence[0].picture = 'web/010-inspect.png')))[0], /the step "only the open task is left" of run .* recorded no picture "web\/010-inspect\.png"; they recorded "web\/009-inspect\.png"/);
    assert.match(errors(lint((req) => (scene(req, 3).evidence[0].recorded = ['count', 'titles'])))[0], /the named steps recorded no value "titles"; their results hold "count", "done", "first", and the bodies their verbs were called with hold none/);
    assert.match(errors(lint((req) => (scene(req, 3).evidence[0].crop = [0, 700, 390, 200])))[0], /crop \[0, 700, 390, 200\] reaches past picture "web\/009-inspect\.png", which is 390×844/);
  });

  test('a picture path or a value that more than one named step recorded is an error naming each step', () => {
    // The scenario's first step also records a count, and its last runs in a second persona's
    // session, whose folder holds a first picture under the same path as Sam's.
    const run = path.join(scratch.dir, 'recorded-twice-run');
    cpSync(path.join(FIXTURES, 'runs', 'proposed'), run, { recursive: true });
    const report = JSON.parse(readFileSync(path.join(run, 'run-report.json'), 'utf8'));
    const scenario = report.scenarios[1];
    const [first, , last] = scenario.report.steps;
    first.operations[0].envelope.data.count = 2;
    last.persona = 'alex';
    last.operations[0].evidence.push(structuredClone(first.operations[0].evidence[0]));
    scenario.report.pulledEvidence.push({ persona: 'alex', path: 'web/001-goto.png' });
    writeFileSync(path.join(run, 'run-report.json'), JSON.stringify(report));
    const folder = path.join(run, 'scenarios', scenario.scenarioInstanceId);
    cpSync(path.join(folder, 'sam', 'web', '001-goto.png'), path.join(folder, 'alex', 'web', '001-goto.png'));
    const both = ['Sam has a list with one open task and one done task', 'only the open task is left'];
    const item = (fields: Record<string, unknown>): Resolution =>
      lint((req) => {
        req.evidence['proposed-run'].run = run;
        req.story[3].evidence[0] = { from: 'proposed-run', scenario: 'Clearing removes only the done tasks', ...fields };
      });
    assert.deepEqual(errors(item({ steps: both, recorded: ['count'] })), [
      'scene 4: item 1: the named steps recorded the value "count" 2 times, in their verbs\' results ("Sam has a list with one open task and one done task": 2, "only the open task is left": 1), so the name picks none of them: name only the step whose value it shows',
    ]);
    assert.deepEqual(errors(item({ steps: both, picture: 'web/001-goto.png' })), [
      'scene 4: item 1: the steps "Sam has a list with one open task and one done task", "only the open task is left" of run run_my6tz2cb-56d2c981a5238066 each recorded a picture "web/001-goto.png", so the path picks none of them: name only the step whose picture it is',
    ]);
    const one = item({ steps: ['only the open task is left'], picture: 'web/001-goto.png', recorded: ['count'] });
    assert.deepEqual(errors(one), []);
    const resolved = one.scenes[3]?.kind === 'evidence' ? one.scenes[3].items[0] : null;
    assert.equal(path.relative(folder, resolved?.picture?.file ?? ''), path.join('alex', 'web', '001-goto.png'));
    assert.deepEqual(resolved?.kind === 'validation-run' ? resolved.recorded : null, [{ key: 'count', value: 1, from: 'result', step: 'only the open task is left' }]);
  });

  test('a scenario the run did not run is an error saying why it holds no result', () => {
    const r = lint((req) => {
      scene(req, 3).evidence[0].from = 'proposed-again';
    });
    assert.match(errors(r)[0], /scene 4: item 1: evidence "proposed-again" did not run scenario "Clearing removes only the done tasks" \(not selected by this run\), so it holds no result for it/);
  });

  test('a picture that never landed, or that is not a PNG, is an error naming why', () => {
    const r = lint((req) => {
      req.story.push({ caption: 'The dry run.', evidence: [{ from: 'dry-run', scenario: 'The board offers Clear done', steps: ['Sam opens the board'], picture: 'web/001-goto.png' }] });
    });
    assert.match(errors(r)[0], /scene 6: item 1: picture "web\/001-goto\.png" of run run_my6u20am-02185af9b8af1297 never landed in the run's directory: attest\.runner\.evidence-pull-failed: evidence ref "web\/001-goto\.png"/);
    const log = lint((req) => (scene(req, 1).compare.base.picture = 'web/002-inspect.log') && delete scene(req, 1).compare.base.crop);
    assert.match(errors(log)[0], /scene 2: the base side: "web\/002-inspect\.log" is console evidence, and a scene draws a PNG picture/);
  });

  test('a picture that landed and that the run\'s pull did not refresh is an error naming the run\'s diagnostic', () => {
    // Attest 0.5.2's wording for it (staleEvidence, dist/runtime/runner/evidence-sink.js). Its
    // runner pulls a scenario's evidence once, so no recorded run holds it.
    const said = 'evidence ref "web/002-inspect.png" of session sid_my6tz2gc-d29fcd13baa44e0f (persona "sam") was not refreshed by this pull — the bytes under the run directory were pulled from an earlier session (sid_earlier) of this scenario instance and may be stale: this session\'s artifact listing never named it';
    const run = path.join(scratch.dir, 'not-refreshed-run');
    cpSync(path.join(FIXTURES, 'runs', 'proposed'), run, { recursive: true });
    const report = JSON.parse(readFileSync(path.join(run, 'run-report.json'), 'utf8'));
    report.scenarios[0].report.diagnostics.push({ severity: 'warning', code: 'attest.runner.evidence-pull-failed', message: said });
    writeFileSync(path.join(run, 'run-report.json'), JSON.stringify(report));
    assert.deepEqual(errors(lint((req) => (req.evidence['proposed-run'].run = run))), [
      `scene 2: the proposed side: picture "web/002-inspect.png" of run run_my6tz2cb-56d2c981a5238066 holds bytes an earlier session of the scenario left, which this run's pull did not refresh, so it may not show this run: attest.runner.evidence-pull-failed: ${said}`,
    ]);
  });

  test('a compare side of the other revision, of a repeat or of a simulated run is an error naming the scene and side', () => {
    assert.match(errors(lint((req) => (scene(req, 1).compare.base.from = 'proposed-run')))[0], /scene 2: the base side shows "proposed-run", the proposed revision, where a before and after pairs the base and proposed revisions' own evidence/);
    assert.match(errors(lint((req) => (scene(req, 1).compare.proposed.from = 'proposed-again')))[0], /scene 2: the proposed side shows "proposed-again", the repeat at the proposed revision, where a before and after pairs/);
    const simulated = lint((req) => {
      req.evidence['dry-run'] = { kind: 'validation-run', tool: 'attest', run: req.evidence['dry-run'].run, revision: 'proposed' };
      delete req.evidence['proposed-run'];
      req.story = [{ caption: 'A pair.', compare: { base: { from: 'base-run', scenario: 'The board offers Clear done' }, proposed: { from: 'dry-run', scenario: 'The board offers Clear done' } } }];
    });
    assert.match(errors(simulated)[0], /scene 1: the proposed side shows "dry-run", a run whose browser was simulated: Attest's stub decided its web outcomes, so it is evidence of no app/);
  });

  test('a pair whose sides name different scenarios or steps, or ran different definitions, is an error', () => {
    assert.deepEqual(errors(lint((req) => (scene(req, 1).compare.proposed.steps = ['Sam opens the board']) && delete scene(req, 1).compare.proposed.picture && delete scene(req, 1).compare.proposed.crop && delete scene(req, 1).compare.proposed.callout)), [
      'scene 2: the two sides name different scenarios or steps, so they do not show the same check',
    ]);
    // A changed definition file is what a proposed revision that edits a step's definition records.
    const edited = path.join(scratch.dir, 'edited-run');
    cpSync(path.join(FIXTURES, 'runs', 'proposed'), edited, { recursive: true });
    const report = JSON.parse(readFileSync(path.join(edited, 'run-report.json'), 'utf8'));
    report.scenarios[0].report.steps[1].source.l2File = 'verifications/clear-done-shown.md';
    writeFileSync(path.join(edited, 'run-report.json'), JSON.stringify(report));
    assert.deepEqual(errors(lint((req) => (req.evidence['proposed-run'].run = edited))), [
      'scene 2: the two runs ran different definitions of scenario "The board offers Clear done": step 2 is defined by verifications/clear-done-offered.md in the base run and verifications/clear-done-shown.md in the proposed run',
    ]);
  });

  test('a pair of runs with one corpus hash stands with no warning', () => {
    const r = lint((req) => {
      req.evidence['base-run'].run = path.join(FIXTURES, 'runs', 'proposed-attest-0.5.1');
      req.story = [scene(req, 1)];
      req.evidence = { 'base-run': req.evidence['base-run'], 'proposed-run': req.evidence['proposed-run'] };
      delete req.story[0].compare.base.crop;
      req.story[0].compare.base.picture = 'web/002-inspect.png';
    });
    assert.deepEqual(errors(r), []);
    assert.equal(r.scenes[0]?.kind === 'compare' ? r.scenes[0].definitions : null, 'corpus-hash');
    assert.ok(!warnings(r).some((w) => w.includes('corpus hashes')), warnings(r).join('\n'));
  });

  test('a set-aside item with no note, a repeat that is not one, and a declared absence its location contradicts are errors', () => {
    assert.match(errors(lint((req) => (scene(req, 4).results.repeats = []) && (req.evidence['proposed-again'].note = undefined)))[0] ?? '', /evidence "proposed-again" is shown in no scene, and a set-aside item needs a note that says why/);
    assert.match(errors(lint((req) => (scene(req, 4).results = { runs: ['proposed-run'], repeats: ['base-run', 'proposed-again'] })))[0], /scene 5: results\.repeats names "base-run", which is the base revision, not a repeat/);
    const absent = lint((req) => req.absent.push({ kind: 'validation-run', note: 'No run of the base revision exists.', location: path.join(FIXTURES, 'runs') }));
    assert.match(errors(absent)[0], /^request: absent\[1\] declares no validation run, where .*runs holds the runs run_my6ty5j0-a8a37aab79f27d08, /);
  });

  test("a cover hold is an error where the story opens with its change scene, which takes the cover's place, and stands where it does not", () => {
    assert.deepEqual(errors(lint((req) => (req.hold = { cover: 3 }))), ["request: hold.cover times no card: the story opens with its change scene, which opens the video in the cover's place, so give that scene its own hold"]);
    assert.deepEqual(errors(lint((req) => (req.hold = { cover: 3 }) && req.story.push(req.story.shift()))), []);
    assert.deepEqual(errors(lint((req) => (req.hold = { limits: 9 }))), []);
  });

  test('a declared absence whose location is a run this version does not read is an error naming why, and one that holds no run agrees', () => {
    const declare = (location: string): Resolution => lint((req) => req.absent.push({ kind: 'validation-run', note: 'No run of the base revision exists.', location }));
    // A run Attest stopped before it wrote its report, and a run a later Attest wrote.
    const unfinished = path.join(scratch.dir, 'unfinished-run');
    cpSync(path.join(FIXTURES, 'runs', 'proposed-one-scenario'), unfinished, { recursive: true });
    rmSync(path.join(unfinished, 'run-report.json'));
    assert.deepEqual(errors(declare(unfinished)), [
      `request: absent[1] declares no validation run, where ${unfinished} holds a run this version does not read (${unfinished} holds no run-report.json, which Attest writes once a run ends, so the run did not finish)`,
    ]);
    const newer = path.join(scratch.dir, 'newer-absent-run');
    cpSync(path.join(FIXTURES, 'runs', 'proposed-one-scenario'), newer, { recursive: true });
    const report = JSON.parse(readFileSync(path.join(newer, 'run-report.json'), 'utf8'));
    report.engine.version = '0.6.0';
    writeFileSync(path.join(newer, 'run-report.json'), JSON.stringify(report));
    assert.match(errors(declare(newer))[0], /^request: absent\[1\] declares no validation run, where .*newer-absent-run holds a run this version does not read \(the run at .*newer-absent-run was written by @sageox\/attest 0\.6\.0, and this sprintshow reads runs written by @sageox\/attest 0\.5\.1 or 0\.5\.2\)$/);
    assert.deepEqual(errors(declare(path.join(REPO, 'examples'))), []);
    assert.deepEqual(errors(declare(path.join(scratch.dir, 'nothing-here'))), []);
  });

  test("the README's example request resolves against the runs it names", () => {
    const r = lintRequest(readmeRequest(scratch.dir));
    assert.deepEqual(errors(r), []);
    assert.deepEqual(warnings(r).map((w) => w.replace(/ the two runs' corpus hashes differ.*/, '')), ['scene 2:']);
  });

  test('warns of each outcome the evidence holds that no scene shows, and of a caption past one line', () => {
    const r = lint((req) => {
      req.story = req.story.slice(0, 2);
      req.story[0].caption = 'With this change, the board can clear its done tasks, once the confirmation it asks for is answered.';
      req.evidence['proposed-again'].note = 'One scenario again, at the proposed revision.';
    });
    assert.deepEqual(errors(r), []);
    assert.deepEqual(warnings(r).filter((w) => !w.includes('corpus hashes')), [
      'scene 1: the caption is 100 characters, past the 80 that fit on one line',
      'request: no scene shows evidence "base-run", scenario "Clearing removes only the done tasks": its outcome is failed; step "Sam clears the done tasks" failed at "Clear done asked for a confirmation"; 1 step was skipped',
    ]);
  });

  test('a warning names the instance of a scenario whose run holds its name more than once', () => {
    const run = path.join(scratch.dir, 'twice-run');
    cpSync(path.join(FIXTURES, 'runs', 'proposed'), run, { recursive: true });
    const report = JSON.parse(readFileSync(path.join(run, 'run-report.json'), 'utf8'));
    const failed = JSON.parse(readFileSync(path.join(FIXTURES, 'runs', 'base', 'run-report.json'), 'utf8')).scenarios[0];
    failed.scenarioInstanceId = `${failed.scenarioInstanceId}-again`;
    report.scenarios.push(failed);
    writeFileSync(path.join(run, 'run-report.json'), JSON.stringify(report));
    const r = lint((req) => {
      req.evidence.twice = { kind: 'validation-run', tool: 'attest', run, revision: 'proposed', role: 'repeat' };
      req.story.push({ caption: 'The run that holds one name twice.', evidence: [{ from: 'twice', scenario: 'Clearing removes only the done tasks' }] });
    });
    assert.deepEqual(errors(r), []);
    assert.deepEqual(r.notShown, [
      'evidence "twice", scenario "The board offers Clear done" (features-clear-done-the-board-offers-clear-done-i0-d59ba8dc-again): its outcome is failed; step "Sam is offered Clear done" failed at "the board shows a Clear done button"',
    ]);
  });
});

describe('lintRequest over captures', () => {
  test('the capture sample request resolves: a pair of captures stands on one script digest, beside a pair of runs in a scene of its own', () => {
    const r = lintCaptures();
    assert.deepEqual(errors(r), []);
    assert.deepEqual(warnings(r).map((w) => w.replace(/ the two runs' corpus hashes differ.*/, '')), ['scene 4:']);
    assert.deepEqual(r.scenes.map((s) => (s?.kind === 'compare' ? s.definitions : null)), [null, 'script-digest', 'script-digest', 'step-texts-and-files', null, null]);
    const side = r.scenes[1]?.kind === 'compare' && !('absent' in r.scenes[1].base) ? r.scenes[1].base : null;
    assert.equal(side?.kind, 'capture');
    assert.deepEqual(side?.kind === 'capture' ? [side.steps.map((s) => s.step), side.picture?.step.step, side.picture?.width, side.picture?.height] : null, [[5], 5, 1280, 900]);
    assert.deepEqual(r.notShown, []);
  });

  test('a step number the capture does not hold, or a crop past its PNG, is an error naming what it holds', () => {
    assert.deepEqual(errors(lintCaptures((r) => (r.story[1].compare.base.step = 9))), [
      'scene 2: the base side: evidence "base-capture" holds no step 9; its capture holds the steps 1 "Tab moves focus into the new-task field", 2 "Typing a title and pressing Enter adds the task", 3 "Tab passes Add and reaches the task\'s Done button", 4 "Enter presses Done, and the task is marked done", 5 "Tab reaches Clear done, and Enter opens its dialog", 6 "Escape closes the dialog, and focus returns to Clear done", 7 "Shift+Tab steps back to the task, and Enter undoes it"',
    ]);
    assert.deepEqual(errors(lintCaptures((r) => (r.story[1].compare.base.crop = [800, 0, 600, 100]))), ["scene 2: the base side: crop [800, 0, 600, 100] reaches past step 5's PNG, which is 1280×900"]);
  });

  test('a pair whose sides name different steps, a pair of a capture and a run, and a results scene that mixes kinds are errors', () => {
    assert.deepEqual(errors(lintCaptures((r) => (r.story[1].compare.proposed.step = 6))), ['scene 2: the two sides name different steps, so they do not show the same check']);
    const pictured = (base: number, proposed: number) => (r: Record<string, any>) => {
      r.story[1].compare.base = { from: 'base-capture', steps: [4, 5], picture: base };
      r.story[1].compare.proposed = { from: 'proposed-capture', steps: [4, 5], picture: proposed };
    };
    assert.deepEqual(errors(lintCaptures(pictured(4, 5))), ["scene 2: the base side shows step 4's PNG and the proposed side step 5's, so the two pictures are not the same step"]);
    assert.deepEqual(errors(lintCaptures(pictured(5, 5))), []);
    assert.deepEqual(errors(lintCaptures((r) => (r.story[3].compare.base = { from: 'base-capture', step: 5 }))), [
      "scene 4: the base side is a capture and the proposed side a validation run, and a compare's two sides are the same kind of evidence in this version",
    ]);
    assert.deepEqual(errors(lintCaptures((r) => (r.story[4].results.runs = ['base-capture', 'proposed-run']))), [
      'scene 5: the results name validation runs and captures together, and a results scene lists one kind of evidence in this version',
    ]);
  });

  test('a stated revision the capture\'s recorded commit contradicts is an error giving the commit, and a shortened name of it is one too', () => {
    const other = '1111111111111111111111111111111111111111';
    assert.deepEqual(errors(lintCaptures((r) => (r.change.base.revision = other))), [
      `request: evidence "base-capture" at ${path.join(CAPTURES, 'base')} records commit a6737817904f5864ba556d24d10c180fa8d4cb98, where the request states the base revision as "${other}"`,
    ]);
    assert.deepEqual(errors(lintCaptures((r) => (r.change.proposed.revision = '69e6e4a'))), [
      `request: evidence "proposed-capture" at ${path.join(CAPTURES, 'proposed')} records commit 69e6e4a1dc5ee3a7697ec9e1d5b265c216f4b07e, where the request states the proposed revision as "69e6e4a", a shortened name of it: state the proposed revision as the full commit, since nothing here can resolve a shorter one`,
    ]);
  });

  test('warns once for each capture of the failures and unchecked steps no scene shows', () => {
    const r = lintCaptures((req) => {
      req.story = [req.story[0], { caption: 'The first step at the base.', evidence: [{ from: 'base-capture', step: 1 }] }];
      req.evidence = { 'base-capture': req.evidence['base-capture'] };
    });
    assert.deepEqual(errors(r), []);
    assert.deepEqual(r.notShown, [`evidence "base-capture", the capture at ${path.join(CAPTURES, 'base')}: step 5 "Tab reaches Clear done, and Enter opens its dialog" failed; step 6 "Escape closes the dialog, and focus returns to Clear done" failed`]);
    const manual = capturedCopy('base', (record) => {
      for (const step of record.steps.slice(0, 2)) step.outcome = 'manual';
    });
    const unchecked = lintCaptures((req) => {
      req.evidence['base-capture'].screenshots = manual;
      req.story = [req.story[0], { caption: 'The last step at the base.', evidence: [{ from: 'base-capture', steps: [5, 6, 7] }] }];
      req.evidence = { 'base-capture': req.evidence['base-capture'] };
    });
    assert.deepEqual(unchecked.notShown, [`evidence "base-capture", the capture at ${manual}: 2 steps carry no machine check, so nothing checked them`]);
  });

  test('a capture whose record is missing, in another format, or names a missing PNG is an error naming the item', () => {
    const at = (screenshots: string): string => errors(lintCaptures((r) => (r.evidence['base-capture'].screenshots = screenshots)))[0];
    const bare = path.join(scratch.dir, `bare-${++written}`);
    cpSync(path.join(CAPTURES, 'base'), bare, { recursive: true });
    assert.equal(at(bare), `request: evidence "base-capture" at ${bare}: ${bare} has no record of each step beside it, at ${bare}.steps.json, which sprintshow run --screenshots writes`);
    const newer = capturedCopy('base', (record) => (record.capture = 2));
    assert.equal(at(newer), `request: evidence "base-capture" at ${newer}: the record beside ${newer}, base.steps.json, has a capture format that is 2, where this sprintshow reads format 1`);
    const lost = capturedCopy('base');
    rmSync(path.join(lost, '05-tab-reaches-clear-done-and-enter-opens-its.png'));
    assert.equal(at(lost), `request: evidence "base-capture" at ${lost}: step 5's PNG, base/05-tab-reaches-clear-done-and-enter-opens-its.png, is missing from ${lost}`);
    const outside = capturedCopy('base', (record) => (record.steps[0].file = '../attest/runs/base/x.png'));
    assert.match(at(outside), /names "\.\.\/attest\/runs\/base\/x\.png" as step 1's PNG, a path outside the capture's directory$/);
  });

  test('a declared absence of a capture whose location is one is an error, and one whose location holds none agrees', () => {
    const declare = (location: string): string[] => errors(lintCaptures((r) => (r.absent = [{ kind: 'capture', note: 'No capture of the base.', location }])));
    assert.deepEqual(declare(path.join(CAPTURES, 'base')), [`request: absent[0] declares no capture, where ${path.join(CAPTURES, 'base')} is a capture's screenshots directory, with its record of each step beside it`]);
    assert.deepEqual(declare(CAPTURES), []);
    assert.deepEqual(declare(path.join(scratch.dir, 'no-shots')), []);
  });
});

describe('sprintshow lint <request.json>', () => {
  test('prints each finding by scene, and exits 0 on warnings and 1 with --strict', async () => {
    const res = await runCli(['lint', path.relative(REPO, SAMPLE)]);
    assert.equal(res.code, 0, res.stderr);
    assert.match(res.stdout, /^test\/fixtures\/attest\/showcase\.json\n"Clear the board's done tasks, once a confirmation is answered" — 5 scene\(s\), 4 item\(s\) of evidence\n/);
    assert.match(res.stdout, /⚠ scene 2: the two runs' corpus hashes differ/);
    assert.match(res.stdout, /0 error\(s\), 2 warning\(s\)/);
    assert.equal((await runCli(['lint', path.relative(REPO, SAMPLE), '--strict'])).code, 1);
  });

  test('exits 1 on an error, on a request that does not parse, and on a missing file', async () => {
    const error = await runCli(['lint', requestFile((req) => (scene(req, 3).evidence[0].scenario = 'nothing'))]);
    assert.equal(error.code, 1);
    assert.match(error.stdout, /✖ scene 4: item 1: evidence "proposed-run" holds no scenario "nothing"/);
    const parse = await runCli(['lint', requestFile((req) => (req.showcase = 2))]);
    assert.equal(parse.code, 1);
    assert.match(parse.stderr, /request: showcase must be 1/);
    const missing = await runCli(['lint', 'missing.json']);
    assert.equal(missing.code, 1);
    assert.match(missing.stderr, /showcase request not found: .*missing\.json/);
  });
});
