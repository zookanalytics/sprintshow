// Request lint: a showcase request checked against the evidence it names. It resolves every
// reference the request makes to the item, scenario, step, picture and recorded value it
// names, and returns what it resolved with a finding for each thing it could not, each side of
// the wrong role, each pair that is not exact, each revision the request states that an item
// contradicts, each outcome of the named evidence that no scene shows, and a cover hold where
// the story's change scene opens the video in the cover's place. `sprintshow lint` prints the
// findings, and `sprintshow showcase` draws from the resolution and refuses to draw on any
// error.
//
// It chooses nothing. A name matches only the same name in the evidence's results, and a name
// the results hold more than once is refused rather than picked.
//
// It reads each item through the evidence domain (evidence.ts), as `sprintshow evidence`
// prints it, and resolves the request against that item's facts alone: its pictures' files
// and sizes, and what its maker's records mean, come from there. An item that records no
// revision of the app it tested takes the revision the request states. An Attest run is such
// an item, and the commit of the checkout it ran in is shown for what it is and never compared
// with it. A capture whose run started its app in a checkout records that checkout's commit,
// and the revision the request states must be that commit in full, since nothing here can
// resolve a shorter name. A capture whose run found its app already answering is evidence of
// no revision. A compare's two sides are of one kind in this version, and so are a results
// scene's items.

import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';

import { isCaptureDir, readCaptureEvidence, readRunEvidence, runsAt, type CaptureEvidence, type CaptureStep, type EvidenceOperation, type EvidencePicture, type EvidenceScenario, type EvidenceStep, type ItemEvidence, type ValidationRunEvidence } from './evidence.ts';
import { parseRequest, isAbsentSide, entryLocation, type AbsentSide, type CaptureEntry, type CaptureSide, type EvidenceEntry, type Role, type RunSide, type Scene, type ShowcaseRequest, type ValidationRunEntry } from './showcase-request.ts';
import { overlongCaption, MAX_CAPTION, type Finding } from './lint.ts';

/** The picture formats a scene draws. */
const PICTURE_EXTENSIONS = ['.png'];

export interface ResolvedItem {
  entry: EvidenceEntry;
  /** The item's location, absolute: a run's directory or a capture's screenshots directory. */
  dir: string;
  /** The item as the evidence domain reads it, at `dir`; null when it could not be read, which a finding names. */
  evidence: ItemEvidence | null;
}

/** An item the evidence domain read. */
export type ReadItem = ReadRun | ReadCapture;
/** A validation run the evidence domain read. */
export type ReadRun = ResolvedItem & { entry: ValidationRunEntry; evidence: ValidationRunEvidence };
/** A capture the evidence domain read. */
export type ReadCapture = ResolvedItem & { entry: CaptureEntry; evidence: CaptureEvidence };

/** Whether a read item is a capture. */
export function isCapture(item: ReadItem): item is ReadCapture {
  return item.evidence.kind === 'capture';
}

export interface ResolvedPicture {
  ref: EvidencePicture;
  /** The step that recorded it. */
  step: EvidenceStep;
  /** The picture's file, absolute. */
  file: string;
  width: number;
  height: number;
}

export interface ResolvedRunSide {
  kind: 'validation-run';
  side: RunSide;
  item: ReadRun;
  scenario: EvidenceScenario;
  steps: EvidenceStep[];
  picture: ResolvedPicture | null;
  /** Each value the side names, from the verb's result, or else the body the verb was called with, and the text of the step that recorded it. */
  recorded: { key: string; value: unknown; from: 'result' | 'call'; step: string }[];
}

/** A capture's step shown as a side's picture: its PNG, absolute, and its size. */
export interface ResolvedCapturePicture {
  step: CaptureStep;
  file: string;
  width: number;
  height: number;
}

export interface ResolvedCaptureSide {
  kind: 'capture';
  side: CaptureSide;
  item: ReadCapture;
  /** The steps the side names, in its order. */
  steps: CaptureStep[];
  picture: ResolvedCapturePicture | null;
}

export type ResolvedSide = ResolvedRunSide | ResolvedCaptureSide;

/** How a compare's two items are known to have run the same definitions: two runs' equal corpus hashes, their equal step texts and definition files, or two captures' equal script digests. */
export type SameDefinitions = 'corpus-hash' | 'step-texts-and-files' | 'script-digest';

export type ResolvedScene = { scene: Scene } & (
  | { kind: 'change' }
  | { kind: 'compare'; base: ResolvedSide | AbsentSide; proposed: ResolvedSide | AbsentSide; definitions: SameDefinitions | null }
  | { kind: 'evidence'; items: ResolvedSide[] }
  | { kind: 'results'; runs: ResolvedItem[]; repeats: ResolvedItem[]; excluded: ResolvedItem[] }
);

export interface Resolution {
  request: ShowcaseRequest;
  /** The request's directory, which its relative paths are relative to. */
  dir: string;
  items: Map<string, ResolvedItem>;
  /** Each scene, resolved; null for a scene an error stops. */
  scenes: (ResolvedScene | null)[];
  /** The items no scene shows, which the account lists with the request's reason. */
  setAside: ResolvedItem[];
  /** The outcomes of the named evidence that no scene shows, one line for each scenario of a run and for each capture. */
  notShown: string[];
  findings: Finding[];
}

/** How the screen and the account name a role. */
export const ROLE_WORDS: Record<Role, string> = {
  base: 'base revision',
  proposed: 'proposed revision',
  repeat: 'repeat',
  'deliberately-broken-copy': 'deliberately broken copy',
  'superseded-attempt': 'superseded attempt',
};

const quote = (s: string): string => `"${s}"`;
const list = (names: string[]): string => (names.length ? names.map(quote).join(', ') : 'none');

function stepsOf(item: ValidationRunEvidence, scenario: EvidenceScenario): string {
  return `${quote(scenario.name)} in run ${item.run.id} holds the steps ${list(scenario.steps.map((s) => s.text))}`;
}

/** Each picture `steps` recorded, by the path a request names it by, whether or not its bytes landed. */
export function picturesOf(steps: EvidenceStep[]): { ref: EvidencePicture; step: EvidenceStep }[] {
  return steps.flatMap((step) => step.operations.flatMap((o) => o.evidence.map((ref) => ({ ref, step }))));
}

class SideRefused extends Error {}

/** Resolve one side of a scene against its run, or throw SideRefused naming what does not resolve. */
function resolveSide(side: RunSide, item: ReadRun, where: string): ResolvedRunSide {
  const evidence = item.evidence;
  const run = evidence.run;
  const refuse = (problem: string): never => {
    throw new SideRefused(`${where}: ${problem}`);
  };
  const named = evidence.scenarios.filter((s) => s.name === side.scenario);
  if (named.length === 0) {
    const notRun = evidence.notRun?.find((n) => n.name === side.scenario);
    refuse(
      notRun
        ? `evidence ${quote(item.entry.id)} did not run scenario ${quote(side.scenario)} (${notRun.why}), so it holds no result for it`
        : `evidence ${quote(item.entry.id)} holds no scenario ${quote(side.scenario)}; run ${run.id} holds ${list(evidence.scenarios.map((s) => s.name))}`,
    );
  }
  if (named.length > 1) refuse(`run ${run.id} ran scenario ${quote(side.scenario)} ${named.length} times (${named.map((s) => s.id).join(', ')}), so the name picks none of them`);
  const scenario = named[0];
  const steps = side.steps.map((text) => {
    const matches = scenario.steps.filter((s) => s.text === text);
    if (matches.length === 0) refuse(`scenario ${stepsOf(evidence, scenario)}, and no step ${quote(text)}`);
    if (matches.length > 1) refuse(`scenario ${quote(scenario.name)} in run ${run.id} holds the step ${quote(text)} ${matches.length} times, so the name picks none of them`);
    return matches[0];
  });

  let picture: ResolvedPicture | null = null;
  if (side.picture !== null) {
    const within = steps.length ? steps : scenario.steps;
    const pictures = picturesOf(within);
    const found = pictures.filter((p) => p.ref.path === side.picture);
    const whose = steps.length ? `the step${steps.length > 1 ? 's' : ''} ${list(steps.map((s) => s.text))}` : `scenario ${quote(scenario.name)}`;
    if (!found.length) {
      const elsewhere = [...new Set(picturesOf(scenario.steps).filter((p) => p.ref.path === side.picture).map((p) => p.step.text))];
      refuse(
        elsewhere.length
          ? `picture ${quote(side.picture)} is the evidence of ${elsewhere.length > 1 ? 'the steps' : 'step'} ${list(elsewhere)}, not of ${whose}`
          : `${whose} of run ${run.id} recorded no picture ${quote(side.picture)}; ${steps.length ? 'they' : 'it'} recorded ${list(pictures.map((p) => p.ref.path))}`,
      );
    }
    // Each session keeps its pictures in a folder of its own, so two steps can record one path.
    const recordedBy = [...new Set(found.map((p) => p.step))];
    if (recordedBy.length > 1) refuse(`the steps ${list(recordedBy.map((s) => s.text))} of run ${run.id} each recorded a picture ${quote(side.picture)}, so the path picks none of them: name only the step whose picture it is`);
    const { ref, step } = found[0];
    if (!ref.landed || ref.file === null) refuse(`picture ${quote(ref.path)} of run ${run.id} never landed in the run's directory: ${ref.notLanded}`);
    if (ref.notRefreshed) refuse(`picture ${quote(ref.path)} of run ${run.id} holds bytes an earlier session of the scenario left, which this run's pull did not refresh, so it may not show this run: ${ref.notRefreshed}`);
    if (!PICTURE_EXTENSIONS.includes(path.extname(ref.path).toLowerCase())) refuse(`${quote(ref.path)} is ${ref.kind} evidence, and a scene draws a PNG picture`);
    const file = ref.file as string;
    if (!existsSync(file)) refuse(`run ${run.id} lists picture ${quote(ref.path)} as landed, and ${file} does not exist`);
    // The evidence domain reads only the PNG's header, for the picture's size, and does not
    // decode its image data. A picture cut short past its header passes, and its scene's still
    // shows a blank box in its place, which the author sees on looking at the stills or the
    // video before sharing them.
    if (ref.size === null) refuse(`picture ${quote(ref.path)} of run ${run.id} is not a PNG file`);
    const { width, height } = ref.size as { width: number; height: number };
    for (const [name, r] of [['crop', side.crop], ['callout', side.callout]] as const) {
      if (r && (r[0] + r[2] > width || r[1] + r[3] > height)) refuse(`${name} [${r.join(', ')}] reaches past picture ${quote(ref.path)}, which is ${width}×${height}`);
    }
    picture = { ref, step, file, width, height };
  }

  const recorded = side.recorded.map((key) => {
    if (steps.length === 0) refuse(`recorded names values of no step: name the steps whose values it shows`);
    const result = (o: EvidenceOperation): Record<string, unknown> | null => (typeof o.recorded === 'object' && o.recorded !== null && !Array.isArray(o.recorded) ? (o.recorded as Record<string, unknown>) : null);
    // A value comes from the verbs' results, or else from the bodies they were called with, and only when one operation holds it.
    for (const [from, valuesOf] of [['result', result], ['call', (o: EvidenceOperation) => o.calledWith]] as const) {
      const holders = steps.flatMap((step) =>
        step.operations.flatMap((o) => {
          const values = valuesOf(o);
          return values !== null && Object.hasOwn(values, key) ? [{ step, value: values[key] }] : [];
        }),
      );
      if (holders.length > 1) {
        const each = holders.map((h) => `${quote(h.step.text)}: ${JSON.stringify(h.value)}`).join(', ');
        refuse(`the named steps recorded the value ${quote(key)} ${holders.length} times, in ${from === 'result' ? 'their verbs\' results' : 'the bodies their verbs were called with'} (${each}), so the name picks none of them: name only the step whose value it shows`);
      }
      if (holders.length === 1) return { key, value: holders[0].value, from, step: holders[0].step.text };
    }
    const ops = steps.flatMap((s) => s.operations);
    const results = ops.flatMap((o) => Object.keys(result(o) ?? {}));
    const calls = ops.flatMap((o) => (o.calledWith ? Object.keys(o.calledWith) : []));
    return refuse(`the named steps recorded no value ${quote(key)}; their results hold ${list(results)}, and the bodies their verbs were called with hold ${list(calls)}`);
  });
  return { kind: 'validation-run', side, item, scenario, steps, picture, recorded };
}

/** Resolve one side of a scene against its capture, by its steps' numbers, or throw SideRefused naming what does not resolve. */
function resolveCaptureSide(side: CaptureSide, item: ReadCapture, where: string): ResolvedCaptureSide {
  const all = item.evidence.steps;
  const stepOf = (n: number): CaptureStep => {
    const found = all.find((s) => s.step === n);
    if (found) return found;
    throw new SideRefused(`${where}: evidence ${quote(item.entry.id)} holds no step ${n}; its capture holds the steps ${all.map((s) => `${s.step} ${quote(s.caption)}`).join(', ')}`);
  };
  const steps = side.steps.map(stepOf);
  let picture: ResolvedCapturePicture | null = null;
  if (side.picture !== null) {
    const step = stepOf(side.picture);
    if (step.size === null) throw new SideRefused(`${where}: step ${step.step}'s PNG in evidence ${quote(item.entry.id)}, ${step.recordedFile}, is not a PNG file`);
    const { width, height } = step.size;
    for (const [name, r] of [['crop', side.crop], ['callout', side.callout]] as const) {
      if (r && (r[0] + r[2] > width || r[1] + r[3] > height)) throw new SideRefused(`${where}: ${name} [${r.join(', ')}] reaches past step ${step.step}'s PNG, which is ${width}×${height}`);
    }
    picture = { step, file: path.resolve(step.file), width, height };
  }
  return { kind: 'capture', side, item, steps, picture };
}

/** The first way two runs' records of one scenario differ in step text or definition file, or null when they agree. */
function definitionDifference(a: EvidenceScenario, b: EvidenceScenario): string | null {
  if (a.steps.length !== b.steps.length) return `the base run recorded ${a.steps.length} steps and the proposed run ${b.steps.length}`;
  for (let i = 0; i < a.steps.length; i++) {
    if (a.steps[i].text !== b.steps[i].text) return `step ${i + 1} reads ${quote(a.steps[i].text)} in the base run and ${quote(b.steps[i].text)} in the proposed run`;
    if (a.steps[i].definition !== b.steps[i].definition) return `step ${i + 1} is defined by ${a.steps[i].definition} in the base run and ${b.steps[i].definition} in the proposed run`;
  }
  return null;
}

/** What failed or went unchecked among a capture's `steps`, in their order, or null when each passed. */
function captureProblemsOf(steps: CaptureStep[]): string | null {
  const problems = steps.filter((s) => s.outcome === 'failed').map((s) => `step ${s.step} ${quote(s.caption)} failed`);
  const manual = steps.filter((s) => s.outcome === 'manual').length;
  if (manual) problems.push(`${manual} step${manual > 1 ? 's carry' : ' carries'} no machine check, so nothing checked ${manual > 1 ? 'them' : 'it'}`);
  return problems.length ? problems.join('; ') : null;
}

/** What is wrong, missing or not run in one scenario, in the order a reader meets it, or null when it all passed. */
function problemsOf(scenario: EvidenceScenario): string | null {
  const problems: string[] = [];
  if (scenario.outcome !== 'passed') problems.push(`its outcome is ${scenario.outcome}`);
  if (scenario.session !== 'completed') problems.push(`its session ${scenario.session === 'timeout' ? 'timed out' : 'failed'}`);
  for (const step of scenario.steps) {
    const failed = step.operations.flatMap((o) => o.checks).filter((c) => c.outcome === 'failed');
    if (step.status === 'failed') problems.push(`step ${quote(step.text)} failed${failed.length ? ` at ${list(failed.map((c) => c.check))}` : ''}`);
  }
  const skipped = scenario.steps.filter((s) => s.status === 'skipped').length;
  if (skipped) problems.push(`${skipped} step${skipped > 1 ? 's were' : ' was'} skipped`);
  const missing = picturesOf(scenario.steps).filter((p) => !p.ref.landed).length;
  if (missing) problems.push(`${missing} recorded picture${missing > 1 ? 's' : ''} never landed`);
  return problems.length ? problems.join('; ') : null;
}

/** Resolve `request` against the evidence it names, with the request's relative paths taken from `dir`. */
export function resolveRequest(request: ShowcaseRequest, dir: string): Resolution {
  const findings: Finding[] = [];
  const add = (severity: Finding['severity'], scene: number | null, message: string): void => {
    findings.push({ severity, step: scene, message });
  };

  const items = new Map<string, ResolvedItem>();
  for (const entry of request.evidence) {
    const location = entryLocation(entry);
    const itemDir = path.resolve(dir, location);
    let evidence: ItemEvidence | null = null;
    try {
      evidence = entry.kind === 'capture' ? readCaptureEvidence(itemDir) : readRunEvidence(itemDir);
    } catch (e) {
      add('error', null, `evidence ${quote(entry.id)} at ${location}: ${(e as Error).message.replace(/^(attest|capture): /, '')}`);
    }
    items.set(entry.id, { entry, dir: itemDir, evidence });
    if (evidence?.kind !== 'capture' || entry.revision === null) continue;
    // A capture's revision facts against the revision the request states for it.
    const stated = request.change[entry.revision].revision;
    const { recorded, none, changed } = evidence.revision;
    if (none !== null) add('error', null, `evidence ${quote(entry.id)} at ${location} is named at the ${entry.revision} revision, where ${none}`);
    else if (recorded !== null && recorded !== stated) {
      const abbreviated = stated.length < recorded.length && recorded.startsWith(stated.toLowerCase()) ? `, a shortened name of it: state the ${entry.revision} revision as the full commit, since nothing here can resolve a shorter one` : '';
      add('error', null, `evidence ${quote(entry.id)} at ${location} records commit ${recorded}, where the request states the ${entry.revision} revision as ${quote(stated)}${abbreviated}`);
    } else if (changed) {
      add('warn', null, `evidence ${quote(entry.id)} at ${location}: its run started the app in a checkout whose tracked files differed from commit ${recorded}, so it shows that commit with those changes`);
    }
  }
  const readable = (id: string): ReadItem | null => {
    const item = items.get(id) as ResolvedItem;
    return item.evidence === null ? null : (item as ReadItem);
  };

  // What each scene shows, for the outcomes no scene shows.
  const shownScenarios = new Set<string>();
  const shownSteps = new Set<string>();
  const shownRuns = new Set<string>();
  const used = new Set<string>();

  const scenes = request.story.map((scene, i): ResolvedScene | null => {
    const n = i + 1;
    const long = overlongCaption(scene.caption);
    if (long !== null) add('warn', n, `the caption is ${long} characters, past the ${MAX_CAPTION} that fit on one line`);
    const sideOf = (side: RunSide | CaptureSide, where: string): ResolvedSide | null => {
      used.add(side.from);
      const item = readable(side.from);
      if (item === null) return null;
      try {
        if (side.kind === 'capture') {
          const resolved = resolveCaptureSide(side, item as ReadCapture, where);
          for (const step of resolved.steps.length ? resolved.steps : item.evidence.kind === 'capture' ? item.evidence.steps : []) shownSteps.add(`${side.from}\u0000${step.step}`);
          return resolved;
        }
        const resolved = resolveSide(side, item as ReadRun, where);
        shownScenarios.add(`${side.from}\u0000${resolved.scenario.id}`);
        return resolved;
      } catch (e) {
        if (!(e instanceof SideRefused)) throw e;
        add('error', n, e.message);
        return null;
      }
    };

    switch (scene.kind) {
      case 'change':
        return { scene, kind: 'change' };
      case 'evidence': {
        const resolved = scene.items.map((side, j) => sideOf(side, `item ${j + 1}`));
        return resolved.every((r) => r !== null) ? { scene, kind: 'evidence', items: resolved as ResolvedSide[] } : null;
      }
      case 'results': {
        const named = [...scene.runs, ...scene.repeats, ...scene.excluded];
        const twice = named.filter((id, j) => named.indexOf(id) !== j);
        if (twice.length) add('error', n, `the results name ${list([...new Set(twice)])} more than once`);
        for (const id of scene.repeats) {
          const role = (items.get(id) as ResolvedItem).entry.role;
          if (role !== 'repeat') add('error', n, `results.repeats names ${quote(id)}, which is the ${ROLE_WORDS[role]}, not a repeat`);
        }
        for (const id of named) used.add(id);
        for (const id of named) shownRuns.add(id);
        const kinds = new Set(named.map((id) => (items.get(id) as ResolvedItem).entry.kind));
        if (kinds.size > 1) add('error', n, 'the results name validation runs and captures together, and a results scene lists one kind of evidence in this version');
        const all = named.map(readable);
        if (all.some((r) => r === null) || twice.length || kinds.size > 1) return null;
        const pick = (ids: string[]): ResolvedItem[] => ids.map((id) => items.get(id) as ResolvedItem);
        return { scene, kind: 'results', runs: pick(scene.runs), repeats: pick(scene.repeats), excluded: pick(scene.excluded) };
      }
      case 'compare': {
        const sides = (['base', 'proposed'] as const).map((which) => {
          const side = scene[which];
          if (isAbsentSide(side)) return side;
          const item = items.get(side.from) as ResolvedItem;
          const role = item.entry.role;
          if (role !== which) {
            used.add(side.from);
            add('error', n, `the ${which} side shows ${quote(side.from)}, the ${ROLE_WORDS[role]}${role === 'proposed' || role === 'base' ? '' : item.entry.revision ? ` at the ${item.entry.revision} revision` : ''}, where a before and after pairs the base and proposed revisions' own evidence`);
            return null;
          }
          if (item.evidence?.kind === 'validation-run' && item.evidence.standIn) {
            used.add(side.from);
            add('error', n, `the ${which} side shows ${quote(side.from)}, ${item.evidence.standIn.why}`);
            return null;
          }
          return sideOf(side, `the ${which} side`);
        });
        const [base, proposed] = sides;
        if (base === null || proposed === null) return null;
        let definitions: SameDefinitions | null = null;
        if (!isAbsentSide(base) && !isAbsentSide(proposed) && base.kind !== proposed.kind) {
          const words = { 'validation-run': 'a validation run', capture: 'a capture' };
          add('error', n, `the base side is ${words[base.kind]} and the proposed side ${words[proposed.kind]}, and a compare's two sides are the same kind of evidence in this version`);
          return null;
        }
        if (!isAbsentSide(base) && !isAbsentSide(proposed) && base.kind === 'capture' && proposed.kind === 'capture') {
          if (JSON.stringify(base.side.steps) !== JSON.stringify(proposed.side.steps)) {
            add('error', n, 'the two sides name different steps, so they do not show the same check');
            return null;
          }
          if (base.picture && proposed.picture && base.picture.step.step !== proposed.picture.step.step) {
            add('error', n, `the base side shows step ${base.picture.step.step}'s PNG and the proposed side step ${proposed.picture.step.step}'s, so the two pictures are not the same step`);
            return null;
          }
          const scripts = [base, proposed].map((s) => s.item.evidence.script);
          const unnamed = (['base', 'proposed'] as const).filter((_, j) => scripts[j] === null);
          if (unnamed.length) {
            add('error', n, `the ${unnamed.join(' and ')} capture${unnamed.length > 1 ? 's record' : ' records'} no script digest, as a demo its caller passed parsed does, so nothing shows the two captures ran one script`);
            return null;
          }
          const [a, b] = scripts as { file: string; sha256: string }[];
          if (a.sha256 !== b.sha256) {
            add('error', n, `the two captures ran different scripts: the base capture ran ${a.file}, SHA-256 ${a.sha256}, and the proposed capture ${b.file}, SHA-256 ${b.sha256}`);
            return null;
          }
          return { scene, kind: 'compare', base, proposed, definitions: 'script-digest' };
        }
        if (!isAbsentSide(base) && !isAbsentSide(proposed) && base.kind === 'validation-run' && proposed.kind === 'validation-run') {
          if (base.scenario.name !== proposed.scenario.name || JSON.stringify(base.side.steps) !== JSON.stringify(proposed.side.steps)) {
            add('error', n, 'the two sides name different scenarios or steps, so they do not show the same check');
            return null;
          }
          const [baseHash, proposedHash] = [base.item.evidence.run.corpusHash, proposed.item.evidence.run.corpusHash];
          if (baseHash !== null && baseHash === proposedHash) definitions = 'corpus-hash';
          else {
            const differs = definitionDifference(base.scenario, proposed.scenario);
            if (differs) {
              add('error', n, `the two runs ran different definitions of scenario ${quote(base.scenario.name)}: ${differs}`);
              return null;
            }
            definitions = 'step-texts-and-files';
            add('warn', n, `the two runs' corpus hashes ${baseHash === null || proposedHash === null ? 'are not both recorded' : 'differ'}, so the pair stands on their identical step texts and definition files for scenario ${quote(base.scenario.name)}; the definitions' contents were not compared`);
          }
        }
        return { scene, kind: 'compare', base, proposed, definitions };
      }
    }
  });

  if (request.hold.cover !== null && request.story[0]?.kind === 'change') {
    add('error', null, "hold.cover times no card: the story opens with its change scene, which opens the video in the cover's place, so give that scene its own hold");
  }

  const setAside = [...items.values()].filter((item) => !used.has(item.entry.id));
  for (const item of setAside) {
    if (item.entry.note === null) add('error', null, `evidence ${quote(item.entry.id)} is shown in no scene, and a set-aside item needs a note that says why`);
  }

  for (const [i, absence] of request.absent.entries()) {
    if (absence.location === null) continue;
    if (absence.kind === 'kept-picture') {
      add('info', null, `absent[${i}] names ${absence.location}, and this version does not read kept pictures, so it does not check that the location holds none`);
      continue;
    }
    if (absence.kind === 'capture') {
      if (isCaptureDir(path.resolve(dir, absence.location))) add('error', null, `absent[${i}] declares no capture, where ${absence.location} is a capture's screenshots directory, with its record of each step beside it`);
      continue;
    }
    // A run this version does not read is still a run, so only a location that holds none agrees with the absence.
    const held = runsAt(path.resolve(dir, absence.location));
    if (!held.length) continue;
    const read = held.flatMap((r) => (r.id === null ? [] : [r.id]));
    const unread = held.flatMap((r) => (r.unread === null ? [] : [`a run this version does not read (${r.unread})`]));
    const what = [...(read.length ? [`${read.length === 1 ? 'the run' : 'the runs'} ${read.join(', ')}`] : []), ...unread].join(', and ');
    add('error', null, `absent[${i}] declares no validation run, where ${absence.location} holds ${what}`);
  }

  const notShown: string[] = [];
  for (const item of items.values()) {
    if (item.evidence === null || setAside.includes(item) || shownRuns.has(item.entry.id)) continue;
    if (item.evidence.kind === 'capture') {
      const problems = captureProblemsOf(item.evidence.steps.filter((s) => !shownSteps.has(`${item.entry.id}\u0000${s.step}`)));
      if (problems) notShown.push(`evidence ${quote(item.entry.id)}, the capture at ${entryLocation(item.entry)}: ${problems}`);
      continue;
    }
    const { scenarios, notRun } = item.evidence;
    for (const scenario of scenarios) {
      if (shownScenarios.has(`${item.entry.id}\u0000${scenario.id}`)) continue;
      const problems = problemsOf(scenario);
      const instance = scenarios.filter((s) => s.name === scenario.name).length > 1 ? ` (${scenario.id})` : '';
      if (problems) notShown.push(`evidence ${quote(item.entry.id)}, scenario ${quote(scenario.name)}${instance}: ${problems}`);
    }
    for (const missing of notRun ?? []) {
      notShown.push(`evidence ${quote(item.entry.id)}, scenario ${quote(missing.name)}: the run did not run it (${missing.why})`);
    }
  }
  for (const line of notShown) add('warn', null, `no scene shows ${line}`);

  return { request, dir, items, scenes, setAside, notShown, findings };
}

/** Read the request at `requestPath` and resolve it against its evidence. Throws when the request does not parse. */
export function lintRequest(requestPath: string): Resolution {
  const file = path.resolve(requestPath);
  if (!existsSync(file)) throw new Error(`showcase request not found: ${file}`);
  return resolveRequest(parseRequest(readFileSync(file, 'utf8')), path.dirname(file));
}

/** Run request lint as a CLI over `requestArg`; returns the process exit code: 1 on an error, and on a warning with `strict`. */
export function lintRequestCli(requestArg: string, strict: boolean): number {
  const file = path.resolve(requestArg);
  let resolution: Resolution;
  try {
    resolution = lintRequest(file);
  } catch (e) {
    console.error(existsSync(file) ? `✖ ${path.relative(process.cwd(), file)} — ${(e as Error).message}` : (e as Error).message);
    return 1;
  }
  const { request, findings } = resolution;
  console.log(path.relative(process.cwd(), file));
  console.log(`"${request.change.title}" — ${request.story.length} scene(s), ${request.evidence.length} item(s) of evidence`);
  console.log('');
  const mark = { error: '✖', warn: '⚠', info: 'ℹ' } as const;
  for (const f of findings) console.log(`${mark[f.severity]} ${f.step === null ? 'request' : `scene ${f.step}`}: ${f.message}`);
  const errors = findings.filter((f) => f.severity === 'error').length;
  const warns = findings.filter((f) => f.severity === 'warn').length;
  console.log('');
  console.log(errors || warns ? `${errors} error(s), ${warns} warning(s)` : '✅ clean');
  return errors > 0 || (strict && warns > 0) ? 1 : 0;
}
