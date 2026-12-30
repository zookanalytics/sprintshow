// The evidence domain: what a location on disk holds that a showcase can show, read as its
// maker recorded it. `sprintshow evidence` prints it, request lint resolves a request against
// it, and a showcase draws from it, so all three read the same facts.
//
// An item has the same envelope whatever its kind: its kind, where it is, its maker, its
// revision facts, the identity and result of the run that made it, and its entries in the
// order its results give, each outcome as recorded. Each picture an entry recorded carries
// the file its bytes are in and its size, or why it has none, so no reader of an item needs
// to know where its maker keeps its files. A completed Attest run is the one kind this
// version reads, and its entries are its scenarios. A directory that holds runs, such as an
// Attest project's .attest/runs, gets a listing of them instead, in the order they were
// created, and nothing is chosen from it.
//
// attest.ts parses a run as Attest wrote it, and this module alone turns it into an item. What
// Attest's records mean, such as a simulated browser, a scenario the run did not run, or the
// checkout the run ran in, is worded here, once, for every reader of the item.

import { existsSync, readdirSync, statSync } from 'node:fs';
import path from 'node:path';

import { readAttestRun, isAttestRunDir, ATTEST_ENGINE, ATTEST_VERSIONS_READ, type AttestRun, type AttestEvidence, type AttestNotRun, type AttestStagedFile, type RunOutcome } from './attest.ts';
import { pngSize } from './png.ts';

/** What this version of the evidence domain reads, for a refusal to name. */
export const EVIDENCE_KINDS_READ = `a completed Attest run's directory, the one that holds its run-report.json, written by ${ATTEST_ENGINE} ${ATTEST_VERSIONS_READ.join(' or ')}, and a directory of such runs, such as an Attest project's .attest/runs`;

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

export type Evidence = ValidationRunEvidence | RunListing;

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
 * Read what `location` holds: a completed Attest run, or a directory of runs. Throws, naming
 * the kinds it reads, when the location holds neither, and with the reader's refusal when it
 * holds a run this version does not read.
 */
export function readEvidence(location: string): Evidence {
  const dir = path.resolve(location);
  if (!existsSync(dir)) throw new Error(`evidence: ${location} does not exist`);
  if (!statSync(dir).isDirectory()) throw new Error(`evidence: ${location} holds nothing this version reads; it reads ${EVIDENCE_KINDS_READ}`);
  if (isAttestRunDir(dir)) return readRunEvidence(location);
  const listing = listRuns(dir, location);
  if (listing.runs.length) return listing;
  throw new Error(`evidence: ${location} holds nothing this version reads; it reads ${EVIDENCE_KINDS_READ}`);
}
