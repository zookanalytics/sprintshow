// The reader of a completed Attest run: the JSON files `attest exec` leaves in a run's
// directory, read as Attest recorded them. It is sprintshow's own reader, and it imports
// nothing of Attest's.
//
// A run's directory holds run-report.json, the run report with each scenario's report
// inside it, which Attest writes once the run ends. Beside it sit run-admission.json, the
// checkout `attest exec` ran in, and corpus-snapshot.json, every scenario of the corpus with
// what the compiler made of it, which Attest writes as the run starts. A step's pictures sit
// under scenarios/<scenarioInstanceId>/<seat ?? persona>/<path>, for each one the scenario's
// pulledEvidence lists. A picture a step recorded that pulledEvidence leaves out never
// landed, and the scenario's attest.runner.evidence-pull-failed diagnostic names it. The same
// diagnostic on a picture that landed says this run's pull did not refresh it, so its bytes
// came from an earlier session of the scenario. Attest's contract holds each path it records
// inside the run's directory, and the reader refuses one that would leave it, because it
// joins those paths into the file it reads.
//
// Attest's report formats change between minor versions, and a patch release has moved
// what a field means without changing the format's version number. So the reader reads a
// run only when its writer, the report's engine.name and engine.version, is one whose
// contract and real output it was checked against (ATTEST_VERSIONS_READ). It checks the type
// of each field it reads and ignores the rest. It refuses an unknown format version, a field
// it needs that is missing or of another type, and a value outside the words it knows, and
// each refusal names the field, the run and the version that wrote it.

import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';

/** The npm package that writes the runs this reader reads. */
export const ATTEST_ENGINE = '@sageox/attest';

/** The Attest versions whose record contract this reader was built from and checked against their real output. */
export const ATTEST_VERSIONS_READ: readonly string[] = ['0.5.1', '0.5.2'];

const RUN_REPORT = 'run-report.json';
const RUN_ADMISSION = 'run-admission.json';
const CORPUS_SNAPSHOT = 'corpus-snapshot.json';
const HTML_REPORT = path.join('report', 'index.html');
const EVIDENCE_PULL_FAILED = 'attest.runner.evidence-pull-failed';

const FINALIZE_STATUSES = ['passed', 'failed', 'mixed', 'aborted'] as const;
const SCENARIO_OUTCOMES = ['passed', 'failed', 'skipped', 'unknown'] as const;
const SESSION_STATUSES = ['completed', 'failed', 'timeout'] as const;
const STEP_STATUSES = ['passed', 'failed', 'skipped'] as const;
const PHASES = ['given', 'when', 'then'] as const;
const SOURCE_KINDS = ['action', 'verification'] as const;
const CHECK_OUTCOMES = ['passed', 'failed'] as const;
const BROWSER_MODES = ['real', 'simulated'] as const;
const SEVERITIES = ['info', 'warning', 'error'] as const;
const CORPUS_STATUSES = ['compiled', 'excluded-tag', 'unmatched-step', 'no-compiled-plan'] as const;
const SCENARIO_KINDS = ['scenario', 'outline'] as const;

export type RunOutcome = (typeof FINALIZE_STATUSES)[number];
export type ScenarioOutcome = (typeof SCENARIO_OUTCOMES)[number];
export type SessionStatus = (typeof SESSION_STATUSES)[number];
export type StepStatus = (typeof STEP_STATUSES)[number];
export type CheckOutcome = (typeof CHECK_OUTCOMES)[number];

export interface AttestDiagnostic {
  severity: (typeof SEVERITIES)[number];
  code: string;
  message: string;
}

/** One check an operation evaluated, in evaluation order. Attest records `actual` on a failed check alone. */
export interface AttestCheck {
  check: string;
  outcome: CheckOutcome;
  actual: unknown;
}

/** One item of evidence an operation recorded, such as a screenshot, and whether its bytes landed in the run's directory. */
export interface AttestEvidence {
  kind: string;
  path: string;
  label: string | null;
  landed: boolean;
  /** Where its bytes are, relative to the run's directory, when it landed; otherwise null. */
  file: string | null;
  /**
   * The scenario's evidence-pull-failed diagnostic that names it, as `<code>: <message>`: why
   * it never landed, or, for one that landed, that this run's pull did not refresh bytes an
   * earlier session of the scenario left. Null when no diagnostic names it.
   */
  pullFailed: string | null;
}

export interface AttestOperation {
  /** The verb's address, `<surface>/<module>/<verb>`. */
  call: string;
  status: StepStatus;
  checks: AttestCheck[];
  /** The verb's result, the values its checks read, as recorded; null when the operation recorded none. */
  recorded: unknown;
  /** The body the verb was called with, as recorded; null when it recorded none. */
  sent: Record<string, unknown> | null;
  evidence: AttestEvidence[];
}

export interface AttestStep {
  text: string;
  phase: (typeof PHASES)[number];
  persona: string;
  status: StepStatus;
  /** The corpus file that defines the step, relative to the acceptance root. */
  definition: string;
  definitionKind: (typeof SOURCE_KINDS)[number];
  operations: AttestOperation[];
}

export interface AttestScenario {
  name: string;
  id: string;
  feature: string;
  rule: string | null;
  outcome: ScenarioOutcome;
  session: SessionStatus;
  steps: AttestStep[];
  diagnostics: AttestDiagnostic[];
}

/** A scenario of the corpus the run did not run, and why. */
export interface AttestNotRun {
  name: string;
  feature: string;
  id: string | null;
  /** `not-selected` for a compiled scenario the run's selection left out; otherwise the compiler's status for it. */
  reason: 'not-selected' | Exclude<(typeof CORPUS_STATUSES)[number], 'compiled'>;
  /** What the compiler's status names: the tags that excluded it, the step no definition matched, or why no plan was read. */
  detail: string | null;
}

/** The checkout `attest exec` ran in, as run-admission.json records it. `dirty` counts untracked files too. */
export interface AttestCheckout {
  commit: string | null;
  branch: string | null;
  dirty: boolean | null;
}

export interface AttestStagedFile {
  location: string;
  size: number;
  sha256: string;
}

export interface AttestRun {
  /** The run's directory. */
  dir: string;
  id: string;
  engine: { name: string; version: string };
  createdAt: string;
  outcome: RunOutcome;
  /** Whether a real browser ran the run's web steps; null for a run with none. */
  browser: (typeof BROWSER_MODES)[number] | null;
  corpusHash: string | null;
  /** The files staged into each session, by location, size and digest; null when the run records none. */
  staged: AttestStagedFile[] | null;
  scenarios: AttestScenario[];
  diagnostics: AttestDiagnostic[];
  /** Null when the run's directory holds no run-admission.json. */
  checkout: AttestCheckout | null;
  /** How the run's selection narrowed the corpus; null when the directory holds no corpus-snapshot.json. */
  selection: { features: string[]; tags: string[]; scenarios: string[] } | null;
  /** The corpus's scenarios the run did not run; null when the directory holds no corpus-snapshot.json. */
  notRun: AttestNotRun[] | null;
  /** The files that hold the run's full results, relative to its directory. */
  fullResults: string[];
}

/** Where a field sits, for a refusal that names it. */
interface Where {
  file: string;
  dir: string;
  writer: string;
}

function refuse(at: Where, field: string, problem: string): never {
  throw new Error(`attest: ${at.file} of the run at ${at.dir}, written by ${at.writer}, ${problem} at ${field}`);
}

function record(value: unknown, at: Where, field: string): Record<string, unknown> {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) refuse(at, field, 'holds no object');
  return value as Record<string, unknown>;
}

function list(value: unknown, at: Where, field: string): unknown[] {
  if (!Array.isArray(value)) refuse(at, field, 'holds no array');
  return value;
}

function text(value: unknown, at: Where, field: string): string {
  if (typeof value !== 'string') refuse(at, field, 'holds no string');
  return value;
}

function textOrNull(value: unknown, at: Where, field: string): string | null {
  return value === null ? null : text(value, at, field);
}

function optionalText(value: unknown, at: Where, field: string): string | null {
  return value === undefined ? null : text(value, at, field);
}

/** A path Attest records relative to a directory of the run: not empty, no leading separator, no scheme or drive prefix, and no `..` segment. */
function relativePath(value: unknown, at: Where, field: string): string {
  const p = text(value, at, field);
  if (p === '' || p.startsWith('/') || p.startsWith('\\') || /^[A-Za-z][A-Za-z0-9+.-]*:/.test(p) || p.split(/[/\\]/).includes('..')) {
    refuse(at, field, `records ${JSON.stringify(p)}, a path that does not stay inside the run's directory`);
  }
  return p;
}

/** One directory name Attest records, such as a scenario's instance id, a persona or a seat. */
function segment(value: unknown, at: Where, field: string): string {
  const s = relativePath(value, at, field);
  if (s.includes('/') || s.includes('\\') || s === '.') refuse(at, field, `records ${JSON.stringify(s)}, which names more or less than one directory`);
  return s;
}

function optionalSegment(value: unknown, at: Where, field: string): string | null {
  return value === undefined ? null : segment(value, at, field);
}

function whole(value: unknown, at: Where, field: string): number {
  if (typeof value !== 'number' || !Number.isInteger(value)) refuse(at, field, 'holds no whole number');
  return value;
}

function flagOrNull(value: unknown, at: Where, field: string): boolean | null {
  if (value !== null && typeof value !== 'boolean') refuse(at, field, 'holds neither true, false nor null');
  return value;
}

function word<T extends string>(value: unknown, words: readonly T[], at: Where, field: string): T {
  if (typeof value !== 'string' || !words.includes(value as T)) {
    refuse(at, field, `records ${JSON.stringify(value)}, which this reader does not know (it reads ${words.join(', ')})`);
  }
  return value as T;
}

function formatVersion(value: unknown, expected: number, at: Where, field: string): void {
  if (value !== expected) refuse(at, field, `is format version ${JSON.stringify(value)}, where this reader reads version ${expected}`);
}

function readJson(file: string, at: Where): Record<string, unknown> {
  let parsed: unknown;
  try {
    parsed = JSON.parse(readFileSync(file, 'utf8'));
  } catch (e) {
    throw new Error(`attest: ${at.file} of the run at ${at.dir} does not read as JSON: ${(e as Error).message}`);
  }
  return record(parsed, at, 'its top');
}

/** True when `dir` holds the files of an Attest run, finished or not: a run report, or the admission Attest writes as a run starts. */
export function isAttestRunDir(dir: string): boolean {
  return existsSync(path.join(dir, RUN_REPORT)) || existsSync(path.join(dir, RUN_ADMISSION));
}

/** The diagnostics a report records, each with its severity, code and message. */
function diagnostics(value: unknown, at: Where, field: string): AttestDiagnostic[] {
  return list(value, at, field).map((d, i) => {
    const o = record(d, at, `${field}[${i}]`);
    return { severity: word(o.severity, SEVERITIES, at, `${field}[${i}].severity`), code: text(o.code, at, `${field}[${i}].code`), message: text(o.message, at, `${field}[${i}].message`) };
  });
}

/**
 * Read the completed Attest run in `dir`. Throws, naming what it found, when the directory
 * holds no run report, when another tool or an Attest version outside ATTEST_VERSIONS_READ
 * wrote it, or when a field the reader needs breaks the contract it reads.
 */
export function readAttestRun(dir: string): AttestRun {
  const reportFile = path.join(dir, RUN_REPORT);
  if (!existsSync(reportFile)) {
    throw new Error(
      existsSync(path.join(dir, RUN_ADMISSION))
        ? `attest: ${dir} holds no ${RUN_REPORT}, which Attest writes once a run ends, so the run did not finish`
        : `attest: ${dir} holds no ${RUN_REPORT}, so it is no Attest run's directory`,
    );
  }
  const unread: Where = { file: RUN_REPORT, dir, writer: 'a writer it has not read yet' };
  const report = readJson(reportFile, unread);
  const engine = record(report.engine, unread, 'engine');
  const name = text(engine.name, unread, 'engine.name');
  const version = text(engine.version, unread, 'engine.version');
  if (name !== ATTEST_ENGINE || !ATTEST_VERSIONS_READ.includes(version)) {
    throw new Error(`attest: the run at ${dir} was written by ${name} ${version}, and this sprintshow reads runs written by ${ATTEST_ENGINE} ${ATTEST_VERSIONS_READ.join(' or ')}`);
  }
  const at: Where = { file: RUN_REPORT, dir, writer: `${name} ${version}` };
  formatVersion(report.version, 4, at, 'version');
  const id = text(report.runId, at, 'runId');
  const browser = report.browser === undefined ? null : word(record(report.browser, at, 'browser').mode, BROWSER_MODES, at, 'browser.mode');
  const staged =
    engine.fixtures === undefined
      ? null
      : list(engine.fixtures, at, 'engine.fixtures').map((f, i) => {
          const o = record(f, at, `engine.fixtures[${i}]`);
          return { location: text(o.location, at, `engine.fixtures[${i}].location`), size: whole(o.size, at, `engine.fixtures[${i}].size`), sha256: text(o.sha256, at, `engine.fixtures[${i}].sha256`) };
        });

  const scenarios = list(report.scenarios, at, 'scenarios').map((s, i) => readScenario(s, at, `scenarios[${i}]`));
  const run: AttestRun = {
    dir,
    id,
    engine: { name, version },
    createdAt: text(report.createdAt, at, 'createdAt'),
    outcome: word(report.finalizeStatus, FINALIZE_STATUSES, at, 'finalizeStatus'),
    browser,
    corpusHash: textOrNull(engine.corpusHash, at, 'engine.corpusHash'),
    staged,
    scenarios,
    diagnostics: diagnostics(report.diagnostics, at, 'diagnostics'),
    checkout: null,
    selection: null,
    notRun: null,
    fullResults: [RUN_REPORT, ...(existsSync(path.join(dir, HTML_REPORT)) ? [HTML_REPORT] : [])],
  };
  readAdmission(run, at.writer);
  readCorpusSnapshot(run, at.writer);
  return run;
}

/** What a scenario's steps need to place their pictures: its instance id, the pictures it pulled, and its evidence-pull-failed diagnostics. */
interface Pulled {
  scenarioId: string;
  landed: Set<string>;
  failures: AttestDiagnostic[];
}

/**
 * The evidence-pull-failed diagnostic that names the picture at `refPath` under `folder`. Each
 * message Attest 0.5.1 and 0.5.2 write for a picture names it as "<path>", and its session's
 * folder, the seat or persona, as (persona "<folder>").
 */
function pullFailureFor(failures: AttestDiagnostic[], folder: string, refPath: string): string | null {
  const said = failures.find((d) => d.message.includes(`"${refPath}"`) && d.message.includes(`(persona "${folder}")`));
  return said ? `${said.code}: ${said.message}` : null;
}

function readScenario(value: unknown, at: Where, field: string): AttestScenario {
  const entry = record(value, at, field);
  const id = segment(entry.scenarioInstanceId, at, `${field}.scenarioInstanceId`);
  const report = record(entry.report, at, `${field}.report`);
  formatVersion(report.version, 2, at, `${field}.report.version`);
  const scenarioDiagnostics = diagnostics(report.diagnostics, at, `${field}.report.diagnostics`);
  // A picture lands under its step's seat, or its persona when the step names no seat.
  const landed = new Set(
    list(report.pulledEvidence, at, `${field}.report.pulledEvidence`).map((p, i) => {
      const o = record(p, at, `${field}.report.pulledEvidence[${i}]`);
      const folder = optionalSegment(o.seat, at, `${field}.report.pulledEvidence[${i}].seat`) ?? segment(o.persona, at, `${field}.report.pulledEvidence[${i}].persona`);
      return `${folder}/${relativePath(o.path, at, `${field}.report.pulledEvidence[${i}].path`)}`;
    }),
  );
  const pulled: Pulled = { scenarioId: id, landed, failures: scenarioDiagnostics.filter((d) => d.code === EVIDENCE_PULL_FAILED) };
  const steps = list(report.steps, at, `${field}.report.steps`).map((s, i) => readStep(s, at, `${field}.report.steps[${i}]`, pulled));
  return {
    name: text(report.scenario, at, `${field}.report.scenario`),
    id,
    feature: text(entry.feature, at, `${field}.feature`),
    rule: textOrNull(report.rule, at, `${field}.report.rule`),
    outcome: word(report.outcome, SCENARIO_OUTCOMES, at, `${field}.report.outcome`),
    session: word(report.sessionStatus, SESSION_STATUSES, at, `${field}.report.sessionStatus`),
    steps,
    diagnostics: scenarioDiagnostics,
  };
}

function readStep(value: unknown, at: Where, field: string, pulled: Pulled): AttestStep {
  const step = record(value, at, field);
  const persona = segment(step.persona, at, `${field}.persona`);
  const folder = optionalSegment(step.seat, at, `${field}.seat`) ?? persona;
  const source = record(step.source, at, `${field}.source`);
  return {
    text: text(step.stepText, at, `${field}.stepText`),
    phase: word(step.phase, PHASES, at, `${field}.phase`),
    persona,
    status: word(step.status, STEP_STATUSES, at, `${field}.status`),
    definition: text(source.l2File, at, `${field}.source.l2File`),
    definitionKind: word(source.kind, SOURCE_KINDS, at, `${field}.source.kind`),
    operations: list(step.operations, at, `${field}.operations`).map((o, i) => readOperation(o, at, `${field}.operations[${i}]`, folder, pulled)),
  };
}

function readOperation(value: unknown, at: Where, field: string, folder: string, pulled: Pulled): AttestOperation {
  const op = record(value, at, field);
  const call = record(op.call, at, `${field}.call`);
  const address = ['surface', 'module', 'verb'].map((k) => text(call[k], at, `${field}.call.${k}`)).join('/');
  const envelope = op.envelope === undefined ? null : record(op.envelope, at, `${field}.envelope`);
  return {
    call: address,
    status: word(op.status, STEP_STATUSES, at, `${field}.status`),
    checks: list(op.checks, at, `${field}.checks`).map((c, i) => {
      const check = record(c, at, `${field}.checks[${i}]`);
      return { check: text(check.check, at, `${field}.checks[${i}].check`), outcome: word(check.outcome, CHECK_OUTCOMES, at, `${field}.checks[${i}].outcome`), actual: check.actual ?? null };
    }),
    recorded: envelope === null ? null : (envelope.data ?? null),
    sent: op.body === undefined ? null : record(op.body, at, `${field}.body`),
    evidence: list(op.evidence, at, `${field}.evidence`).map((e, i) => {
      const ref = record(e, at, `${field}.evidence[${i}]`);
      const refPath = relativePath(ref.path, at, `${field}.evidence[${i}].path`);
      const isLanded = pulled.landed.has(`${folder}/${refPath}`);
      return {
        kind: text(ref.kind, at, `${field}.evidence[${i}].kind`),
        path: refPath,
        label: optionalText(ref.label, at, `${field}.evidence[${i}].label`),
        landed: isLanded,
        file: isLanded ? path.posix.join('scenarios', pulled.scenarioId, folder, refPath) : null,
        pullFailed: pullFailureFor(pulled.failures, folder, refPath),
      };
    }),
  };
}

/** Add the checkout from the run's run-admission.json, when its directory holds one. */
function readAdmission(run: AttestRun, writer: string): void {
  const file = path.join(run.dir, RUN_ADMISSION);
  if (!existsSync(file)) return;
  const at: Where = { file: RUN_ADMISSION, dir: run.dir, writer };
  const admission = readJson(file, at);
  formatVersion(admission.version, 1, at, 'version');
  const runId = text(admission.runId, at, 'runId');
  if (runId !== run.id) refuse(at, 'runId', `names run ${runId}, where ${RUN_REPORT} names run ${run.id}`);
  const git = record(admission.git, at, 'git');
  run.checkout = { commit: textOrNull(git.commitSha, at, 'git.commitSha'), branch: textOrNull(git.branch, at, 'git.branch'), dirty: flagOrNull(git.dirty, at, 'git.dirty') };
}

/** Add the selection and the scenarios the run did not run from its corpus-snapshot.json, when its directory holds one. */
function readCorpusSnapshot(run: AttestRun, writer: string): void {
  const file = path.join(run.dir, CORPUS_SNAPSHOT);
  if (!existsSync(file)) return;
  const at: Where = { file: CORPUS_SNAPSHOT, dir: run.dir, writer };
  const snapshot = readJson(file, at);
  formatVersion(snapshot.version, 1, at, 'version');
  const runId = text(snapshot.runId, at, 'runId');
  if (runId !== run.id) refuse(at, 'runId', `names run ${runId}, where ${RUN_REPORT} names run ${run.id}`);
  const selection = record(snapshot.selection, at, 'selection');
  const texts = (key: string): string[] => list(selection[key], at, `selection.${key}`).map((v, i) => text(v, at, `selection.${key}[${i}]`));
  run.selection = { features: texts('features'), tags: texts('tags'), scenarios: texts('scenarios') };

  const ran = new Set(run.scenarios.map((s) => s.id));
  const notRun: AttestNotRun[] = [];
  list(snapshot.features, at, 'features').forEach((f, fi) => {
    const feature = record(f, at, `features[${fi}]`);
    const featurePath = text(feature.path, at, `features[${fi}].path`);
    list(feature.scenarios, at, `features[${fi}].scenarios`).forEach((s, si) => {
      const field = `features[${fi}].scenarios[${si}]`;
      const scenario = record(s, at, field);
      const name = text(scenario.name, at, `${field}.name`);
      const status = record(scenario.status, at, `${field}.status`);
      const kind = word(status.kind, CORPUS_STATUSES, at, `${field}.status.kind`);
      const instances =
        word(scenario.kind, SCENARIO_KINDS, at, `${field}.kind`) === 'outline'
          ? list(scenario.rows, at, `${field}.rows`).map((r, ri) => {
              const row = record(r, at, `${field}.rows[${ri}]`);
              return { id: text(row.scenarioInstanceId, at, `${field}.rows[${ri}].scenarioInstanceId`), name: text(row.name, at, `${field}.rows[${ri}].name`) };
            })
          : [{ id: textOrNull(scenario.scenarioInstanceId, at, `${field}.scenarioInstanceId`), name }];
      for (const instance of instances) {
        if (kind === 'compiled') {
          if (instance.id === null || !ran.has(instance.id)) notRun.push({ name: instance.name, feature: featurePath, id: instance.id, reason: 'not-selected', detail: null });
          continue;
        }
        const detail =
          kind === 'excluded-tag'
            ? list(status.excludedTags, at, `${field}.status.excludedTags`).map((t, ti) => text(t, at, `${field}.status.excludedTags[${ti}]`)).join(' ')
            : kind === 'unmatched-step'
              ? text(status.stepText, at, `${field}.status.stepText`)
              : text(status.reason, at, `${field}.status.reason`);
        notRun.push({ name: instance.name, feature: featurePath, id: instance.id, reason: kind, detail });
      }
    });
  });
  run.notRun = notRun;
}
