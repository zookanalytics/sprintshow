// The evidence domain: what a location on disk holds that a showcase can show, read as its
// maker recorded it. `sprintshow evidence` prints it, request lint resolves a request against
// it, and a showcase draws from it, so all three read the same facts.
//
// An item has the same envelope whatever its kind: its kind, where it is, its maker, its
// revision facts, the result of the run that made it, and its entries in the order its
// results give, each outcome as recorded. Each picture an entry recorded carries the file its
// bytes are in and its size, or why it has none, so no reader of an item needs to know where
// its maker keeps its files. This version reads two kinds. A completed Attest run's entries
// are its scenarios. A capture, the screenshots directory `sprintshow run --screenshots`
// saved with the record of each step beside it (step-record.ts), has its steps as entries,
// and the location, the script and the maker are its identity. A directory that holds runs,
// such as an Attest project's .attest/runs, gets a listing of them instead, in the order they
// were created, and nothing is chosen from it. A directory of captures gets none: the caller
// named each capture's directory when it made it.
//
// attest.ts parses a run as Attest wrote it, and step-record.ts types the record a capture
// wrote. This module alone turns either into an item. What their records mean, such as a
// simulated browser, a scenario the run did not run, the checkout a run ran in, or how a
// capture's run reached its app, is worded here, once, for every reader of the item.

import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';

import { readAttestRun, isAttestRunDir, ATTEST_ENGINE, ATTEST_VERSIONS_READ, type AttestRun, type AttestEvidence, type AttestNotRun, type AttestStagedFile, type RunOutcome } from './attest.ts';
import { pngSize } from './png.ts';
import { stepRecordPath, type Maker, type StepEntry, type StepOutcome, type StepRecord } from './step-record.ts';
import type { CheckOutcome } from './browser.ts';
import type { SurfaceKind } from './demo-script.ts';
import type { Reach } from './server.ts';

/** What this version of the evidence domain reads, for a refusal to name. */
export const EVIDENCE_KINDS_READ = `a completed Attest run's directory, the one that holds its run-report.json, written by ${ATTEST_ENGINE} ${ATTEST_VERSIONS_READ.join(' or ')}, a directory of such runs, such as an Attest project's .attest/runs, and a capture's screenshots directory, which sprintshow run --screenshots saved with its record of each step beside it, at the directory's path with .steps.json added`;

/** The record format of a capture this version reads (StepRecord's `capture`). */
const CAPTURE_FORMATS_READ = [1];

/** Words for the revision facts an Attest run does and does not hold. */
const ATTEST_REVISION_KNOWN_FROM = 'Attest records no revision of the app a run tested, so a request states it';
const ATTEST_RAN_IN = 'the checkout attest exec ran in, which holds the scenarios; it may not be where the tested app came from, so its commit is never compared with a revision, and its dirty flag counts untracked files too';
/** What a run whose browser Attest simulated is evidence of. */
const ATTEST_SIMULATED = { tag: 'simulated browser', why: "a run whose browser was simulated: Attest's stub decided its web outcomes, so it is evidence of no app" };
const NOT_PULLED = 'the scenario lists no such picture among those it pulled into the run directory';

/** The scenario counts of a run, by recorded outcome, holding only the outcomes that occur, in alphabetical order. */
export type OutcomeCounts = Partial<Record<'failed' | 'passed' | 'skipped' | 'unknown', number>>;

export interface EvidencePicture {
  kind: string;
  /** The path the step recorded, which a request names it by. */
  path: string;
  label: string | null;
  landed: boolean;
  /** The file its bytes are in, under the location as it was named, when it landed. Null when it did not. */
  file: string | null;
  /** Its size in pixels, from its file's PNG header. Null when it did not land, or its file is missing or holds no PNG. */
  size: { width: number; height: number } | null;
  /** Why it is not in the run's directory, from the run's own diagnostic when it has one. Null when it landed. */
  notLanded: string | null;
  /** For a picture that landed, the run's diagnostic saying this run's pull did not refresh bytes an earlier session of the scenario left, which may be stale. Null otherwise. */
  notRefreshed: string | null;
}

export interface EvidenceCheck {
  check: string;
  outcome: string;
  /** The value a failed check read, as recorded; null for a check that passed, which records none. */
  actual: unknown;
}

export interface EvidenceOperation {
  call: string;
  status: string;
  checks: EvidenceCheck[];
  /** The values the operation returned, which its checks read; null when it recorded none. */
  recorded: unknown;
  /** The body the operation was called with, as recorded; null when it recorded none. */
  calledWith: Record<string, unknown> | null;
  evidence: EvidencePicture[];
}

export interface EvidenceStep {
  text: string;
  phase: string;
  persona: string;
  status: string;
  /** The file that defines the step, relative to the corpus's acceptance root. */
  definition: string;
  operations: EvidenceOperation[];
}

export interface EvidenceScenario {
  name: string;
  id: string;
  feature: string;
  rule: string | null;
  outcome: string;
  session: string;
  steps: EvidenceStep[];
}

/** A scenario of the corpus the run did not run: the reason and detail as recorded, and `why` in the words a showcase shows. */
export interface EvidenceNotRun extends AttestNotRun {
  why: string;
}

/** One item of evidence, as `sprintshow evidence` prints it for a completed Attest run. */
export interface ValidationRunEvidence {
  kind: 'validation-run';
  tool: 'attest';
  location: string;
  maker: string;
  revision: { recorded: null; knownFrom: string };
  ranIn: { commit: string | null; branch: string | null; dirty: boolean | null; note: string } | null;
  /** When something other than an app decided the run's outcomes, such as a stub in a dry run: the words a showcase tags the run with, and why it is evidence of no app. Null when an app decided them. */
  standIn: { tag: string; why: string } | null;
  run: {
    id: string;
    createdAt: string;
    outcome: RunOutcome;
    counts: OutcomeCounts;
    /** Whether a real browser ran its web steps, or Attest's stub decided them (simulated); null for a run with no web steps. */
    browser: 'real' | 'simulated' | null;
    corpusHash: string | null;
    selection: { features: string[]; tags: string[]; scenarios: string[] } | null;
    staged: AttestStagedFile[] | null;
  };
  scenarios: EvidenceScenario[];
  /** The corpus's scenarios the run did not run, and why; null when the run's directory holds no corpus snapshot. */
  notRun: EvidenceNotRun[] | null;
  /** The files that hold the run's full results, each under the location. */
  fullResults: string[];
}

/** One step of a capture, as its record holds it, with its PNG. */
export interface CaptureStep {
  step: number;
  caption: string;
  /** The PNG's file, under the location as it was named. */
  file: string;
  /** The PNG's path as the record names it, from the record's directory. */
  recordedFile: string;
  /** Its size in pixels, from its file's PNG header; null when the file holds no PNG. */
  size: { width: number; height: number } | null;
  outcome: StepOutcome;
  /** Why the step failed, as the run's log gave it, or '' for one that did not. */
  reason: string;
  checks: { check: 'prove' | 'fail-if'; sentence: string; assertion: string | null; outcome: CheckOutcome }[];
}

/** A capture's step counts, by recorded outcome, holding only the outcomes that occur, in alphabetical order. */
export type StepCounts = Partial<Record<StepOutcome, number>>;

/** One item of evidence, as `sprintshow evidence` prints it for a capture's screenshots directory. */
export interface CaptureEvidence {
  kind: 'capture';
  location: string;
  /** The sprintshow that saved the capture, by its version. */
  maker: string;
  /** What made the PNGs, as the record holds it: the package, the browser build or the device, and the host. */
  madeWith: Maker;
  revision: {
    /** The commit of the checkout the run started its app or shell in, in full; null when the record holds none. */
    recorded: string | null;
    knownFrom: string;
    /** Whether a tracked file of that checkout differed from the commit when the run started there, so the capture shows the commit with those changes. */
    changed: boolean;
    /** Why no revision can be stated for the capture, as lint words its refusal of one; null when one can. */
    none: string | null;
  };
  /** How the run reached the app or shell its script drives, as the record holds it. */
  reach: Reach;
  title: string;
  /** The script's file, by its name, and the SHA-256 of the bytes the run read; null for a demo its caller passed parsed, which nothing shows to be the same script as another. */
  script: { file: string; sha256: string } | null;
  surface: SurfaceKind;
  run: {
    /** failed when a step failed; passed when every step passed; unchecked when none failed and a step carries no machine check, so nothing checked it. */
    outcome: 'passed' | 'failed' | 'unchecked';
    counts: StepCounts;
  };
  steps: CaptureStep[];
  /** The files that hold the capture's full results, each beside the location: its record of each step, and a terminal script's text record. */
  fullResults: string[];
}

/** An item a request can name: a completed validation run or a capture. */
export type ItemEvidence = ValidationRunEvidence | CaptureEvidence;

/** One run of a directory of runs. */
export interface RunListingEntry {
  location: string;
  id: string | null;
  createdAt: string | null;
  outcome: RunOutcome | null;
  maker: string | null;
  browser: 'real' | 'simulated' | null;
  corpusHash: string | null;
  ranIn: { commit: string | null; branch: string | null; dirty: boolean | null } | null;
  /** Why this version does not read the run, such as a run that did not finish or a writer it does not read. Null for a run it reads. */
  unread: string | null;
}

export interface RunListing {
  kind: 'validation-runs';
  tool: 'attest';
  location: string;
  runs: RunListingEntry[];
}

export type Evidence = ItemEvidence | RunListing;

/** The run's scenario counts by recorded outcome. */
export function outcomeCounts(scenarios: { outcome: string }[]): OutcomeCounts {
  const counts: Record<string, number> = {};
  for (const s of scenarios) counts[s.outcome] = (counts[s.outcome] ?? 0) + 1;
  return Object.fromEntries(Object.keys(counts).sort().map((k) => [k, counts[k]])) as OutcomeCounts;
}

/** The size the PNG header of `file` records, or null when it is missing, unreadable or no PNG. */
function pictureSize(file: string): { width: number; height: number } | null {
  if (!existsSync(file)) return null;
  try {
    return pngSize(file);
  } catch {
    return null;
  }
}

/** Why a scenario of the corpus has no result in the run, in the words a showcase shows. */
function notRunWhy(n: AttestNotRun): string {
  switch (n.reason) {
    case 'not-selected':
      return 'not selected by this run';
    case 'excluded-tag':
      return `excluded by tag ${n.detail ?? ''}`.trim();
    case 'unmatched-step':
      return `not compiled: no definition matches ${n.detail === null ? 'a step' : `“${n.detail}”`}`;
    default:
      return `not compiled${n.detail ? `: ${n.detail}` : ''}`;
  }
}

/** A completed Attest run as the evidence domain gives it, with `location` as the caller named it. */
export function attestEvidence(run: AttestRun, location: string): ValidationRunEvidence {
  const picture = (e: AttestEvidence): EvidencePicture => ({
    kind: e.kind,
    path: e.path,
    label: e.label,
    landed: e.landed,
    file: e.file === null ? null : path.join(location, e.file),
    size: e.file === null ? null : pictureSize(path.join(run.dir, e.file)),
    notLanded: e.landed ? null : (e.pullFailed ?? NOT_PULLED),
    notRefreshed: e.landed ? e.pullFailed : null,
  });
  return {
    kind: 'validation-run',
    tool: 'attest',
    location,
    maker: `Attest ${run.engine.version}`,
    revision: { recorded: null, knownFrom: ATTEST_REVISION_KNOWN_FROM },
    ranIn: run.checkout === null ? null : { ...run.checkout, note: ATTEST_RAN_IN },
    standIn: run.browser === 'simulated' ? ATTEST_SIMULATED : null,
    run: {
      id: run.id,
      createdAt: run.createdAt,
      outcome: run.outcome,
      counts: outcomeCounts(run.scenarios),
      browser: run.browser,
      corpusHash: run.corpusHash,
      selection: run.selection,
      staged: run.staged,
    },
    scenarios: run.scenarios.map((s) => ({
      name: s.name,
      id: s.id,
      feature: s.feature,
      rule: s.rule,
      outcome: s.outcome,
      session: s.session,
      steps: s.steps.map((step) => ({
        text: step.text,
        phase: step.phase,
        persona: step.persona,
        status: step.status,
        definition: step.definition,
        operations: step.operations.map((o) => ({
          call: o.call,
          status: o.status,
          checks: o.checks,
          recorded: o.recorded,
          calledWith: o.sent,
          evidence: o.evidence.map(picture),
        })),
      })),
    })),
    notRun: run.notRun === null ? null : run.notRun.map((n) => ({ ...n, why: notRunWhy(n) })),
    fullResults: run.fullResults.map((f) => path.join(location, f)),
  };
}

/** The run in the directory `dir`, named `at`, listed as far as this version reads it. */
function listingEntry(dir: string, at: string): RunListingEntry {
  try {
    const run = readAttestRun(dir);
    return {
      location: at,
      id: run.id,
      createdAt: run.createdAt,
      outcome: run.outcome,
      maker: `Attest ${run.engine.version}`,
      browser: run.browser,
      corpusHash: run.corpusHash,
      ranIn: run.checkout,
      unread: null,
    };
  } catch (e) {
    return { location: at, id: null, createdAt: null, outcome: null, maker: null, browser: null, corpusHash: null, ranIn: null, unread: (e as Error).message.replace(/^attest: /, '') };
  }
}

/** Each run directory in `dir`, in the order the runs were created, listed as far as this version reads it. */
function listRuns(dir: string, location: string): RunListing {
  const runs: RunListingEntry[] = readdirSync(dir)
    .filter((name) => isAttestRunDir(path.join(dir, name)))
    .map((name) => listingEntry(path.join(dir, name), path.join(location, name)));
  // A run's createdAt is an ISO time, so text order is time order. A run that cannot be read
  // has none and follows, by its directory's name. The order compares code units, so no
  // host's locale changes it.
  const order = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0);
  runs.sort((a, b) => order(a.createdAt ?? '\uffff', b.createdAt ?? '\uffff') || order(a.location, b.location));
  return { kind: 'validation-runs', tool: 'attest', location, runs };
}

/** How a capture's run started its app or shell, in the words its revision facts give. */
const STARTED_BY: Record<string, string> = {
  serve: 'its --serve command',
  'serve-dir': "the built-in server over --serve-dir's directory",
  shell: "a terminal script's shell",
};

/** Why a directory the run started in gives no commit (NoCheckout, checkout.ts). */
const NO_CHECKOUT: Record<string, string> = {
  'not-a-checkout': 'it lies in no git checkout',
  'no-git': 'the host had no git',
  'no-commit': 'its checkout had no commit yet',
  unreadable: 'git refused to read its checkout',
};

/** Why a run counts its app as one it found (FoundWhy, server.ts). */
const FOUND_WHY: Record<string, string> = {
  'already-answering': 'something answered on the port before the run started anything',
  'other-listener': "a process outside the run's --serve command listens on the port",
  'listener-unknown': 'the host could not say which process listens on the port',
};

/** What a capture's reach says of its revision, in the words every reader of the item shows. */
function captureRevision(reach: Reach): CaptureEvidence['revision'] {
  switch (reach.how) {
    case 'started':
      if (reach.checkout === null) return { recorded: null, knownFrom: `the run started its app in a directory that gives no commit, since ${NO_CHECKOUT[reach.noCheckout] ?? reach.noCheckout}, so a request states its revision`, changed: false, none: null };
      return {
        recorded: reach.checkout.commit,
        knownFrom: `the record holds the commit of the checkout the run started its app in, by ${STARTED_BY[reach.by] ?? reach.by}, read before anything started there${reach.checkout.changed ? ', where tracked files differed from that commit' : ''}`,
        changed: reach.checkout.changed,
        none: null,
      };
    case 'named':
      return { recorded: null, knownFrom: `the run captured an app its caller named with --base-url${reach.address ? ` at ${reach.address}` : ''}, which records no revision, so a request states it`, changed: false, none: null };
    case 'found': {
      const found = `its run found an app answering at ${reach.address} that it did not start, since ${FOUND_WHY[reach.why] ?? reach.why}, and that app can be another checkout's`;
      return { recorded: null, knownFrom: `${found}, so it is evidence of no revision`, changed: false, none: `${found}, so it is evidence of no revision: capture again on a port nothing answers on, or name the running app with --base-url` };
    }
  }
}

/** A capture's overall result, from its steps' outcomes: a manual step never counts as passed. */
function captureOutcome(steps: { outcome: StepOutcome }[]): CaptureEvidence['run']['outcome'] {
  if (steps.some((s) => s.outcome === 'failed')) return 'failed';
  return steps.every((s) => s.outcome === 'passed') ? 'passed' : 'unchecked';
}

const STEP_OUTCOMES: readonly StepOutcome[] = ['passed', 'failed', 'manual'];
const CHECK_OUTCOMES: readonly CheckOutcome[] = ['passed', 'failed', 'error', 'not-reached', 'manual'];

/** The record beside the capture at `dir`, named `location`, checked for the fields this version reads. Throws, naming the field, when one breaks its shape. */
function readStepRecord(dir: string, location: string): StepRecord {
  const file = stepRecordPath(dir);
  const bad = (field: string, problem: string): never => {
    throw new Error(`capture: the record beside ${location}, ${path.basename(file)}, ${field === '' ? '' : `has ${field} that `}${problem}`);
  };
  let record: unknown;
  try {
    record = JSON.parse(readFileSync(file, 'utf8'));
  } catch (e) {
    return bad('', `does not parse as JSON: ${(e as Error).message}`);
  }
  const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
  if (!isObject(record)) return bad('', 'is not a JSON object');
  if (!CAPTURE_FORMATS_READ.includes(record.capture as number)) bad('a capture format', `is ${JSON.stringify(record.capture)}, where this sprintshow reads format ${CAPTURE_FORMATS_READ.join(' or ')}`);
  if (typeof record.title !== 'string') bad('a title', 'is not text');
  if (record.script !== null && !(isObject(record.script) && typeof record.script.file === 'string' && typeof record.script.sha256 === 'string')) bad('a script', 'is neither null nor a file and its sha256');
  if (!['page', 'terminal', 'ios'].includes(record.surface as string)) bad('a surface', 'is not page, terminal or ios');
  if (!isObject(record.maker) || typeof record.maker.name !== 'string' || typeof record.maker.version !== 'string') bad('a maker', 'names no package and version');
  if (!isObject(record.reach) || !['started', 'named', 'found'].includes(record.reach.how as string)) bad('a reach', 'is not started, named or found');
  const reach = record.reach as Record<string, unknown>;
  if (reach.how === 'started' && reach.checkout !== null && !(isObject(reach.checkout) && typeof reach.checkout.commit === 'string' && typeof reach.checkout.changed === 'boolean')) bad('a checkout', 'names no commit');
  if (!Array.isArray(record.steps) || record.steps.length === 0) bad('steps', 'are not a list that holds at least one');
  (record.steps as unknown[]).forEach((step, i) => {
    const at = `steps[${i}]`;
    if (!isObject(step)) return bad(at, 'is not an object');
    if (step.step !== i + 1) bad(`${at}.step`, `is ${JSON.stringify(step.step)}, where the steps are numbered from 1 in order`);
    if (typeof step.caption !== 'string' || typeof step.file !== 'string' || typeof step.reason !== 'string') bad(at, 'lacks its caption, file or reason');
    if (!STEP_OUTCOMES.includes(step.outcome as StepOutcome)) bad(`${at}.outcome`, `is ${JSON.stringify(step.outcome)}, where a step is passed, failed or manual`);
    if (!Array.isArray(step.checks) || !step.checks.every((c) => isObject(c) && (c.check === 'prove' || c.check === 'fail-if') && typeof c.sentence === 'string' && CHECK_OUTCOMES.includes(c.outcome as CheckOutcome))) bad(`${at}.checks`, 'are not each a prove or fail-if check with its sentence and outcome');
  });
  return record as unknown as StepRecord;
}

/**
 * Read the capture whose screenshots directory is `location`, with the record of each step
 * beside it, as `sprintshow evidence` gives it. Throws, naming the location, when no record is
 * beside it, when the record is in a format this version does not read, and when a step's PNG
 * is missing or lies outside the directory.
 */
export function readCaptureEvidence(location: string): CaptureEvidence {
  const dir = path.resolve(location);
  const recordFile = stepRecordPath(dir);
  // The record's paths start from the directory that holds the capture's, which a caller can
  // spell as "." or with a trailing "/.", where path.dirname would name the capture's own.
  const beside = (name: string): string => path.join(location, '..', name);
  if (!existsSync(recordFile)) throw new Error(`capture: ${location} has no record of each step beside it, at ${beside(path.basename(recordFile))}, which sprintshow run --screenshots writes`);
  const record = readStepRecord(dir, location);
  const base = path.dirname(recordFile);
  const steps = record.steps.map((s: StepEntry): CaptureStep => {
    const file = path.resolve(base, s.file);
    const inside = path.relative(dir, file);
    if (inside === '' || inside === '..' || inside.startsWith(`..${path.sep}`) || path.isAbsolute(inside)) throw new Error(`capture: the record beside ${location} names ${JSON.stringify(s.file)} as step ${s.step}'s PNG, a path outside the capture's directory`);
    if (!existsSync(file)) throw new Error(`capture: step ${s.step}'s PNG, ${s.file}, is missing from ${location}`);
    return {
      step: s.step,
      caption: s.caption,
      file: beside(s.file),
      recordedFile: s.file,
      size: pictureSize(file),
      outcome: s.outcome,
      reason: s.reason,
      checks: s.checks.map((c) => ({ check: c.check, sentence: c.sentence, assertion: c.assertion ?? null, outcome: c.outcome })),
    };
  });
  const counts: Record<string, number> = {};
  for (const s of steps) counts[s.outcome] = (counts[s.outcome] ?? 0) + 1;
  return {
    kind: 'capture',
    location,
    maker: `${record.maker.name.replace(/^@[^/]+\//, '')} ${record.maker.version}`,
    madeWith: record.maker,
    revision: captureRevision(record.reach),
    reach: record.reach,
    title: record.title,
    script: record.script,
    surface: record.surface,
    run: { outcome: captureOutcome(steps), counts: Object.fromEntries(Object.keys(counts).sort().map((k) => [k, counts[k]])) as StepCounts },
    steps,
    fullResults: [beside(path.basename(recordFile)), ...(typeof record.text === 'string' ? [beside(record.text)] : [])],
  };
}

/** Whether `location` is a capture's screenshots directory: a directory with a record of each step beside it. */
export function isCaptureDir(location: string): boolean {
  const dir = path.resolve(location);
  return existsSync(dir) && statSync(dir).isDirectory() && existsSync(stepRecordPath(dir));
}

/**
 * Each Attest run `location` holds, listed as far as this version reads it: the run itself
 * when it is a run's directory, finished or not, each run in it when it is a directory of
 * runs, and none when it holds neither or does not exist.
 */
export function runsAt(location: string): RunListingEntry[] {
  const dir = path.resolve(location);
  if (!existsSync(dir) || !statSync(dir).isDirectory()) return [];
  if (isAttestRunDir(dir)) return [listingEntry(dir, location)];
  return listRuns(dir, location).runs;
}

/**
 * Read the one completed run at `location`, as `sprintshow evidence` gives it. Throws with the
 * reader's refusal, prefixed `attest: `, when the location holds no run this version reads.
 */
export function readRunEvidence(location: string): ValidationRunEvidence {
  return attestEvidence(readAttestRun(path.resolve(location)), location);
}

/**
 * Read what `location` holds: a completed Attest run, a capture, or a directory of runs.
 * Throws, naming the kinds it reads, when the location holds none of them, and with the
 * reader's refusal when it holds a run or a record this version does not read.
 */
export function readEvidence(location: string): Evidence {
  const dir = path.resolve(location);
  if (!existsSync(dir)) throw new Error(`evidence: ${location} does not exist`);
  if (!statSync(dir).isDirectory()) throw new Error(`evidence: ${location} holds nothing this version reads; it reads ${EVIDENCE_KINDS_READ}`);
  if (isAttestRunDir(dir)) return readRunEvidence(location);
  if (existsSync(stepRecordPath(dir))) return readCaptureEvidence(location);
  const listing = listRuns(dir, location);
  if (listing.runs.length) return listing;
  throw new Error(`evidence: ${location} holds nothing this version reads; it reads ${EVIDENCE_KINDS_READ}`);
}
