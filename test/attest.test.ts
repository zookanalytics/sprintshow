// Tests for the reader of completed Attest runs (src/attest.ts) and the evidence domain over
// it (src/evidence.ts), against real runs Attest recorded of the sample app
// (test/fixtures/attest/README.md names each). The reader reads a run's outcomes, steps,
// checks and pictures as recorded, the checkout Attest ran in, the scenarios its corpus holds
// that it did not run, and whether each picture a step recorded landed. It reads a run only
// when an Attest version it was checked against wrote it, and it refuses a field it needs
// that breaks the contract it reads, naming the field, the run and the version.
//
// A refusal case copies a fixture run and changes what the real write would change: the
// writer's version in engine.version, a format version, a word Attest might add, or the
// run-report.json Attest writes only once a run ends. A path case writes what Attest's own
// contract refuses, a recorded path that leaves the run's directory.

import { test, describe, after } from 'node:test';
import assert from 'node:assert/strict';
import { cpSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';

import { readAttestRun, ATTEST_VERSIONS_READ } from '../src/attest.ts';
import { readEvidence, type RunListing, type ValidationRunEvidence } from '../src/evidence.ts';
import { runCli, scratchDir, REPO } from './browser-fixture.ts';

const RUNS = path.join(REPO, 'test', 'fixtures', 'attest', 'runs');
const BASE_COMMIT = 'a6737817904f5864ba556d24d10c180fa8d4cb98';
const PROPOSED_COMMIT = '69e6e4a1dc5ee3a7697ec9e1d5b265c216f4b07e';
/**
 * What Attest 0.5.2 records (staleEvidence, dist/runtime/runner/evidence-sink.js) when a pull
 * into a scenario's directory cannot refresh a picture an earlier session of the scenario left
 * there, here for a picture of the proposed run's first scenario. Its runner pulls a scenario's
 * evidence once, after the scenario's steps or after a failed bootstrap, so no run recorded
 * here holds it.
 */
const NOT_REFRESHED =
  'evidence ref "web/002-inspect.png" of session sid_my6tz2gc-d29fcd13baa44e0f (persona "sam") was not refreshed by this pull — the bytes under the run directory were pulled from an earlier session (sid_earlier) of this scenario instance and may be stale: this session\'s artifact listing never named it';

const scratch = scratchDir();
after(() => scratch.cleanup());
let copies = 0;

/** A copy of the fixture run `name`, with `change` applied to its run-report.json. */
function changedRun(name: string, change: (report: Record<string, any>) => void): string {
  const dir = path.join(scratch.dir, `run-${++copies}`);
  cpSync(path.join(RUNS, name), dir, { recursive: true });
  const file = path.join(dir, 'run-report.json');
  const report = JSON.parse(readFileSync(file, 'utf8'));
  change(report);
  writeFileSync(file, JSON.stringify(report));
  return dir;
}

describe('readAttestRun', () => {
  test('reads a failed run: each scenario, step, check and picture as recorded, in recorded order', () => {
    const run = readAttestRun(path.join(RUNS, 'base'));
    assert.equal(run.engine.version, '0.5.2');
    assert.equal(run.outcome, 'failed');
    assert.equal(run.browser, 'real');
    assert.deepEqual(run.checkout, { commit: BASE_COMMIT, branch: null, dirty: false });
    assert.deepEqual(run.scenarios.map((s) => [s.name, s.outcome, s.session]), [
      ['The board offers Clear done', 'failed', 'completed'],
      ['Clearing removes only the done tasks', 'failed', 'completed'],
    ]);
    const clearing = run.scenarios[1];
    assert.deepEqual(clearing.steps.map((s) => [s.text, s.phase, s.status, s.definition]), [
      ['Sam has a list with one open task and one done task', 'given', 'passed', 'business-actions/list-with-one-done.md'],
      ['Sam clears the done tasks', 'when', 'failed', 'business-actions/clear-done.md'],
      ['only the open task is left', 'then', 'skipped', 'verifications/only-open-left.md'],
    ]);
    // Checks are fail-fast: the failed check is the last one recorded, with the value it read.
    assert.deepEqual(clearing.steps[1].operations[0].checks, [{ check: 'Clear done asked for a confirmation', outcome: 'failed', actual: false }]);
    assert.deepEqual(clearing.steps[1].operations[0].recorded, { asked: false, confirmed: false });
    assert.deepEqual(clearing.steps[2].operations.flatMap((o) => o.checks), []);
    const offered = run.scenarios[0].steps[1].operations[0].evidence;
    assert.deepEqual(offered.map((e) => [e.kind, e.path, e.label, e.landed]), [
      ['screenshot', 'web/002-inspect.png', 'failure: Look for Clear done on the board', true],
      ['console', 'web/002-inspect.log', 'failure console: Look for Clear done on the board', true],
    ]);
    assert.ok(existsSync(path.join(run.dir, offered[0].file as string)), 'a landed picture is under scenarios/<instance>/<persona>/');
    assert.deepEqual(run.notRun, []);
    assert.deepEqual(run.fullResults, ['run-report.json']);
  });

  test('reads a passed run, and the corpus hash each revision\'s staged app gives it', () => {
    const base = readAttestRun(path.join(RUNS, 'base'));
    const proposed = readAttestRun(path.join(RUNS, 'proposed'));
    assert.equal(proposed.outcome, 'passed');
    assert.deepEqual(proposed.checkout, { commit: PROPOSED_COMMIT, branch: null, dirty: false });
    assert.ok(proposed.scenarios.every((s) => s.outcome === 'passed' && s.steps.every((st) => st.status === 'passed')));
    assert.notEqual(base.corpusHash, proposed.corpusHash);
    assert.notDeepEqual(base.staged, proposed.staged);
  });

  test('a run that selected one scenario lists the other as not selected, and its checkout as dirty', () => {
    const run = readAttestRun(path.join(RUNS, 'proposed-one-scenario'));
    assert.deepEqual(run.selection, { features: [], tags: [], scenarios: ['The board offers Clear done'] });
    assert.deepEqual(run.notRun?.map((n) => [n.name, n.reason, n.detail]), [['Clearing removes only the done tasks', 'not-selected', null]]);
    assert.equal(run.checkout?.dirty, true);
  });

  test('a dry run is simulated, and the pictures its steps recorded never landed', () => {
    const run = readAttestRun(path.join(RUNS, 'proposed-simulated'));
    assert.equal(run.browser, 'simulated');
    const pictures = run.scenarios.flatMap((s) => s.steps.flatMap((st) => st.operations.flatMap((o) => o.evidence)));
    assert.ok(pictures.length > 0);
    assert.ok(pictures.every((p) => !p.landed && p.file === null));
  });

  test('reads each Attest version it was checked against', () => {
    assert.deepEqual(ATTEST_VERSIONS_READ, ['0.5.1', '0.5.2']);
    assert.equal(readAttestRun(path.join(RUNS, 'proposed-attest-0.5.1')).engine.version, '0.5.1');
  });

  test('refuses a run another Attest version wrote, naming the version found and the versions read', () => {
    const dir = changedRun('proposed', (r) => (r.engine.version = '0.5.3'));
    assert.throws(() => readAttestRun(dir), /written by @sageox\/attest 0\.5\.3, and this sprintshow reads runs written by @sageox\/attest 0\.5\.1 or 0\.5\.2/);
    const other = changedRun('proposed', (r) => (r.engine.name = 'another-runner'));
    assert.throws(() => readAttestRun(other), /written by another-runner 0\.5\.2/);
  });

  test('refuses an unknown format version, naming the field and the writer', () => {
    const run = changedRun('proposed', (r) => (r.version = 5));
    assert.throws(() => readAttestRun(run), /run-report\.json of the run at .*, written by @sageox\/attest 0\.5\.2, is format version 5, where this reader reads version 4 at version$/);
    const scenario = changedRun('proposed', (r) => (r.scenarios[1].report.version = 3));
    assert.throws(() => readAttestRun(scenario), /at scenarios\[1\]\.report\.version$/);
  });

  test('refuses a word it does not know, and a field it needs that is missing or of another type, naming the field', () => {
    const outcome = changedRun('base', (r) => (r.scenarios[0].report.outcome = 'flaky'));
    assert.throws(() => readAttestRun(outcome), /records "flaky", which this reader does not know \(it reads passed, failed, skipped, unknown\) at scenarios\[0\]\.report\.outcome$/);
    const missing = changedRun('base', (r) => delete r.scenarios[1].report.steps[2].stepText);
    assert.throws(() => readAttestRun(missing), /holds no string at scenarios\[1\]\.report\.steps\[2\]\.stepText$/);
    const typed = changedRun('base', (r) => (r.scenarios[0].report.steps[0].operations[0].checks = {}));
    assert.throws(() => readAttestRun(typed), /holds no array at scenarios\[0\]\.report\.steps\[0\]\.operations\[0\]\.checks$/);
  });

  test('ignores a field it does not read', () => {
    const dir = changedRun('proposed', (r) => {
      r.newerField = { anything: true };
      r.scenarios[0].report.steps[0].addedByANewerAttest = 1;
    });
    assert.equal(readAttestRun(dir).outcome, 'passed');
  });

  test('refuses a run that did not finish, and a directory that holds no run', () => {
    const unfinished = changedRun('proposed', () => {});
    rmSync(path.join(unfinished, 'run-report.json'));
    assert.throws(() => readAttestRun(unfinished), /holds no run-report\.json, which Attest writes once a run ends, so the run did not finish/);
    const empty = path.join(scratch.dir, 'empty');
    mkdirSync(empty);
    assert.throws(() => readAttestRun(empty), /holds no run-report\.json, so it is no Attest run's directory/);
  });

  test('refuses an admission of another run', () => {
    const dir = changedRun('proposed', () => {});
    const file = path.join(dir, 'run-admission.json');
    writeFileSync(file, JSON.stringify({ ...JSON.parse(readFileSync(file, 'utf8')), runId: 'run_other' }));
    assert.throws(() => readAttestRun(dir), /run-admission\.json .* names run run_other, where run-report\.json names run run_my6tz2cb-56d2c981a5238066 at runId$/);
  });

  test('refuses a recorded path that would leave the run\'s directory, naming the field', () => {
    const pulled = changedRun('proposed', (r) => (r.scenarios[0].report.pulledEvidence[1].path = '../../../../outside.png'));
    assert.throws(() => readAttestRun(pulled), /records "\.\.\/\.\.\/\.\.\/\.\.\/outside\.png", a path that does not stay inside the run's directory at scenarios\[0\]\.report\.pulledEvidence\[1\]\.path$/);
    const ref = changedRun('proposed', (r) => (r.scenarios[0].report.steps[1].operations[0].evidence[0].path = '/etc/outside.png'));
    assert.throws(() => readAttestRun(ref), /records "\/etc\/outside\.png", a path that does not stay inside the run's directory at scenarios\[0\]\.report\.steps\[1\]\.operations\[0\]\.evidence\[0\]\.path$/);
    const persona = changedRun('proposed', (r) => (r.scenarios[0].report.steps[0].persona = '..'));
    assert.throws(() => readAttestRun(persona), /at scenarios\[0\]\.report\.steps\[0\]\.persona$/);
    const instance = changedRun('proposed', (r) => (r.scenarios[0].scenarioInstanceId = 'features/clear-done'));
    assert.throws(() => readAttestRun(instance), /records "features\/clear-done", which names more or less than one directory at scenarios\[0\]\.scenarioInstanceId$/);
  });
});

describe('readEvidence', () => {
  test('gives a run\'s item: its maker, its revision facts, the checkout it ran in and its entries', () => {
    const item = readEvidence(path.join('test', 'fixtures', 'attest', 'runs', 'base')) as ValidationRunEvidence;
    assert.equal(item.kind, 'validation-run');
    assert.equal(item.maker, 'Attest 0.5.2');
    assert.deepEqual(item.revision.recorded, null);
    assert.equal(item.ranIn?.commit, BASE_COMMIT);
    assert.deepEqual(item.run.counts, { failed: 2 });
    assert.equal(item.scenarios[0].steps[1].operations[0].evidence[0].path, 'web/002-inspect.png');
    assert.deepEqual(item.fullResults, [path.join('test', 'fixtures', 'attest', 'runs', 'base', 'run-report.json')]);
    assert.equal(item.standIn, null);
  });

  test('gives each picture the file its bytes are in, under the location as named, and its size', () => {
    const location = path.join('test', 'fixtures', 'attest', 'runs', 'base');
    const [picture, log] = (readEvidence(location) as ValidationRunEvidence).scenarios[0].steps[1].operations[0].evidence;
    const folder = path.join(location, 'scenarios', 'features-clear-done-the-board-offers-clear-done-i0-d59ba8dc', 'sam');
    assert.deepEqual([picture.path, picture.file, picture.size], ['web/002-inspect.png', path.join(folder, 'web', '002-inspect.png'), { width: 390, height: 844 }]);
    assert.ok(existsSync(picture.file as string));
    assert.deepEqual([log.path, log.file, log.size], ['web/002-inspect.log', path.join(folder, 'web', '002-inspect.log'), null]);
    const missing = (readEvidence(path.join(RUNS, 'proposed-simulated')) as ValidationRunEvidence).scenarios[0].steps[0].operations[0].evidence[0];
    assert.deepEqual([missing.landed, missing.file, missing.size], [false, null, null]);
  });

  test('gives each operation the body its verb was called with, as recorded', () => {
    const dir = changedRun('proposed', (r) => (r.scenarios[0].report.steps[0].operations[0].body = { board: 'Today' }));
    const steps = (readEvidence(dir) as ValidationRunEvidence).scenarios[0].steps;
    assert.deepEqual([steps[0].operations[0].calledWith, steps[1].operations[0].calledWith], [{ board: 'Today' }, null]);
  });

  test('says when a stand-in decided a run\'s outcomes, and why a scenario was not run', () => {
    const simulated = readEvidence(path.join(RUNS, 'proposed-simulated')) as ValidationRunEvidence;
    assert.deepEqual(simulated.standIn, { tag: 'simulated browser', why: "a run whose browser was simulated: Attest's stub decided its web outcomes, so it is evidence of no app" });
    const one = readEvidence(path.join(RUNS, 'proposed-one-scenario')) as ValidationRunEvidence;
    assert.deepEqual(one.notRun?.map((n) => [n.name, n.reason, n.why]), [['Clearing removes only the done tasks', 'not-selected', 'not selected by this run']]);
  });

  test('names the run\'s own diagnostic for a picture that never landed', () => {
    const item = readEvidence(path.join(RUNS, 'proposed-simulated')) as ValidationRunEvidence;
    const picture = item.scenarios[0].steps[0].operations[0].evidence[0];
    assert.equal(picture.landed, false);
    assert.match(picture.notLanded ?? '', /^attest\.runner\.evidence-pull-failed: evidence ref "web\/001-goto\.png"/);
    assert.equal(picture.notRefreshed, null);
  });

  test('names the run\'s own diagnostic for a picture that landed and that the run\'s pull did not refresh', () => {
    const dir = changedRun('proposed', (r) => r.scenarios[0].report.diagnostics.push({ severity: 'warning', code: 'attest.runner.evidence-pull-failed', message: NOT_REFRESHED }));
    const steps = (readEvidence(dir) as ValidationRunEvidence).scenarios[0].steps;
    const [opened, offered] = [steps[0], steps[1]].map((s) => s.operations[0].evidence[0]);
    assert.deepEqual([offered.path, offered.landed, offered.notLanded, offered.notRefreshed], ['web/002-inspect.png', true, null, `attest.runner.evidence-pull-failed: ${NOT_REFRESHED}`]);
    assert.deepEqual([opened.path, opened.notRefreshed], ['web/001-goto.png', null]);
  });

  test('lists a directory of runs in the order they were created, with a run it does not read marked', () => {
    const dir = path.join(scratch.dir, 'runs');
    mkdirSync(dir);
    for (const name of ['proposed', 'base', 'proposed-attest-0.5.1']) cpSync(path.join(RUNS, name), path.join(dir, name), { recursive: true });
    cpSync(changedRun('proposed', (r) => (r.engine.version = '0.6.0')), path.join(dir, 'newer'), { recursive: true });
    writeFileSync(path.join(dir, 'notes.txt'), 'not a run');
    const listing = readEvidence(dir) as RunListing;
    assert.equal(listing.kind, 'validation-runs');
    assert.deepEqual(listing.runs.map((r) => [path.basename(r.location), r.outcome, r.maker]), [
      ['base', 'failed', 'Attest 0.5.2'],
      ['proposed', 'passed', 'Attest 0.5.2'],
      ['proposed-attest-0.5.1', 'passed', 'Attest 0.5.1'],
      ['newer', null, null],
    ]);
    assert.match(listing.runs[3].unread ?? '', /written by @sageox\/attest 0\.6\.0/);
    assert.deepEqual(listing.runs[0].ranIn, { commit: BASE_COMMIT, branch: null, dirty: false });
  });

  test('refuses a location that holds nothing it reads, naming what it reads', () => {
    assert.throws(() => readEvidence(path.join(REPO, 'examples')), /holds nothing this version reads; it reads a completed Attest run's directory/);
    assert.throws(() => readEvidence(path.join(REPO, 'package.json')), /holds nothing this version reads/);
    assert.throws(() => readEvidence(path.join(scratch.dir, 'nowhere')), /does not exist/);
  });
});

describe('sprintshow evidence', () => {
  test('prints the item as the only thing on stdout, and exits 0', async () => {
    const res = await runCli(['evidence', 'test/fixtures/attest/runs/proposed']);
    assert.equal(res.code, 0, res.stderr);
    const item = JSON.parse(res.stdout) as ValidationRunEvidence;
    assert.equal(item.run.outcome, 'passed');
    assert.equal(item.location, 'test/fixtures/attest/runs/proposed');
  });

  test('exits 1 with nothing on stdout for a location it does not read, or a second argument', async () => {
    const res = await runCli(['evidence', 'examples']);
    assert.equal(res.code, 1);
    assert.equal(res.stdout, '');
    assert.match(res.stderr, /holds nothing this version reads/);
    const extra = await runCli(['evidence', 'test/fixtures/attest/runs/base', 'test/fixtures/attest/runs/proposed']);
    assert.equal(extra.code, 1);
    assert.match(extra.stderr, /evidence: unexpected argument: test\/fixtures\/attest\/runs\/proposed/);
    const flag = await runCli(['evidence', '--strict', 'test/fixtures/attest/runs/base']);
    assert.match(flag.stderr, /evidence: unknown flag: --strict/);
  });
});
