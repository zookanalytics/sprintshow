// The showcase request: the data an agent writes to make a showcase of one change. It holds
// the agent's statement of the change, names each item of evidence once with its revision and
// role, and arranges the scenes. It names evidence by the names the evidence's own results
// use, a capture's steps by their numbers, and never states an outcome, which the engine
// reads from the results.
//
// parseRequest checks the request's own shape and reads no evidence. Each refusal names the
// field. A field this version does not know is refused rather than ignored, so a misspelt
// field cannot drop part of a showcase unnoticed. Resolving the request against its evidence
// is request lint's (request-lint.ts).

/** The request format version this sprintshow reads. */
export const REQUEST_VERSION = 1;

export type Revision = 'base' | 'proposed';
export type Role = 'base' | 'proposed' | 'repeat' | 'deliberately-broken-copy' | 'superseded-attempt';
/** A rectangle of a picture, in its pixels: left, top, width and height. */
export type Rect = [number, number, number, number];

export interface ChangeRevision {
  revision: string;
  label: string | null;
}

export interface ValidationRunEntry {
  id: string;
  kind: 'validation-run';
  tool: 'attest';
  /** The run's directory, relative to the request's directory or absolute. */
  run: string;
  revision: Revision | null;
  role: Role;
  note: string | null;
}

export interface CaptureEntry {
  id: string;
  kind: 'capture';
  /** The capture's screenshots directory, relative to the request's directory or absolute. */
  screenshots: string;
  revision: Revision | null;
  role: Role;
  note: string | null;
}

export type EvidenceEntry = ValidationRunEntry | CaptureEntry;

/** Where an item of evidence is, as the request names it: a run's directory or a capture's screenshots directory. */
export function entryLocation(entry: EvidenceEntry): string {
  return entry.kind === 'capture' ? entry.screenshots : entry.run;
}

export interface Absence {
  kind: 'validation-run' | 'capture' | 'kept-picture';
  note: string;
  location: string | null;
}

/** One item shown in a scene: the validation run it comes from, and what of it to show, by the names its results use. */
export interface RunSide {
  kind: 'validation-run';
  from: string;
  scenario: string;
  steps: string[];
  picture: string | null;
  crop: Rect | null;
  callout: Rect | null;
  zoom: number | null;
  recorded: string[];
  note: string | null;
}

/** One capture shown in a scene: its steps by number, and the step whose PNG the scene shows, if any. */
export interface CaptureSide {
  kind: 'capture';
  from: string;
  steps: number[];
  picture: number | null;
  crop: Rect | null;
  callout: Rect | null;
  zoom: number | null;
  note: string | null;
}

export type Side = RunSide | CaptureSide;

/** A compare side with no evidence, which the request declares absent with why. */
export interface AbsentSide {
  absent: string;
}

interface SceneCommon {
  caption: string;
  narration: string | null;
  hold: number | null;
}

export type Scene = SceneCommon &
  (
    | { kind: 'change' }
    | { kind: 'compare'; base: Side | AbsentSide; proposed: Side | AbsentSide }
    | { kind: 'evidence'; items: Side[] }
    | { kind: 'results'; runs: string[]; repeats: string[]; excluded: string[] }
  );

export interface ShowcaseRequest {
  label: string | null;
  change: { title: string; summary: string[]; why: string | null; base: ChangeRevision; proposed: ChangeRevision };
  /** The evidence, in the order the request names it. */
  evidence: EvidenceEntry[];
  absent: Absence[];
  story: Scene[];
  limits: string[];
  hold: { cover: number | null; limits: number | null };
}

const ROLES: readonly Role[] = ['base', 'proposed', 'repeat', 'deliberately-broken-copy', 'superseded-attempt'];
const ABSENCE_KINDS: readonly Absence['kind'][] = ['validation-run', 'capture', 'kept-picture'];
/** The kinds of evidence this version reads, and the kinds the request format names that it does not read yet. */
const KINDS_READ = ['validation-run', 'capture'];
const KINDS_NOT_READ = ['kept-picture'];
const SCENE_KINDS = ['change', 'compare', 'evidence', 'results'] as const;

/** True for a compare side the request declares absent, whether it is still the request's side or one request lint resolved. */
export function isAbsentSide<S extends object>(side: S | AbsentSide): side is AbsentSide {
  return 'absent' in side;
}

class RequestError extends Error {}

function refuse(field: string, problem: string): never {
  throw new RequestError(`request: ${field} ${problem}`);
}

function object(value: unknown, field: string, keys: readonly string[]): Record<string, unknown> {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) refuse(field, `must be an object, which takes ${keys.join(', ')}`);
  const o = value as Record<string, unknown>;
  for (const key of Object.keys(o)) if (!keys.includes(key)) refuse(`${field === '' ? '' : `${field}.`}${key}`, `is not a field this version reads; ${field || 'the request'} takes ${keys.join(', ')}`);
  return o;
}

function text(value: unknown, field: string): string {
  if (typeof value !== 'string' || value.trim() === '') refuse(field, 'must be text that is not empty');
  return value;
}

function optionalText(value: unknown, field: string): string | null {
  return value === undefined ? null : text(value, field);
}

function texts(value: unknown, field: string, atLeastOne: boolean, what = 'texts'): string[] {
  if (value === undefined && !atLeastOne) return [];
  if (!Array.isArray(value) || (atLeastOne && value.length === 0)) refuse(field, `must be a list of ${what}${atLeastOne ? ' that holds at least one' : ''}`);
  return value.map((v, i) => text(v, `${field}[${i}]`));
}

function seconds(value: unknown, field: string): number | null {
  if (value === undefined) return null;
  if (typeof value !== 'number' || !Number.isFinite(value) || value <= 0 || value > 120) refuse(field, 'must be a number of seconds above 0 and at most 120');
  return value;
}

function rect(value: unknown, field: string): Rect | null {
  if (value === undefined) return null;
  if (!Array.isArray(value) || value.length !== 4 || !value.every((n) => typeof n === 'number' && Number.isFinite(n) && n >= 0) || value[2] === 0 || value[3] === 0) {
    refuse(field, 'must be [left, top, width, height] in the picture\'s pixels, none negative and the width and height above 0');
  }
  return value as Rect;
}

/** The revision, role and note an item of either kind takes, held to each role's rules. */
function placement(o: Record<string, unknown>, field: string): { revision: Revision | null; role: Role; note: string | null } {
  if (!Object.hasOwn(o, 'revision')) refuse(`${field}.revision`, 'is missing: name "base", "proposed", or null for evidence of no revision of the change');
  if (o.revision !== null && o.revision !== 'base' && o.revision !== 'proposed') refuse(`${field}.revision`, 'must be "base", "proposed" or null');
  const revision = o.revision as Revision | null;
  if (o.role !== undefined && !ROLES.includes(o.role as Role)) refuse(`${field}.role`, `must be one of ${ROLES.join(', ')}`);
  const note = optionalText(o.note, `${field}.note`);
  const role = (o.role as Role | undefined) ?? revision;
  if (role === null) refuse(`${field}.role`, 'is missing: evidence of no revision names its role, deliberately-broken-copy or superseded-attempt');
  if ((role === 'base' || role === 'proposed') && revision !== role) refuse(`${field}.role`, `is "${role}", which is evidence of the ${role} revision, where its revision is ${revision === null ? 'null' : `"${revision}"`}`);
  if (role === 'repeat' && revision === null) refuse(`${field}.revision`, 'must name the revision a repeat ran at');
  if (role === 'deliberately-broken-copy' && revision !== null) refuse(`${field}.revision`, 'must be null: a deliberately broken copy is never a revision of the change');
  if ((role === 'deliberately-broken-copy' || role === 'superseded-attempt') && note === null) refuse(`${field}.note`, `is missing: a ${role.replace(/-/g, ' ')} says what it is`);
  return { revision, role, note };
}

function evidenceEntry(id: string, value: unknown): EvidenceEntry {
  const field = `evidence.${id}`;
  const kind = (value as { kind?: unknown } | null)?.kind;
  if (typeof kind === 'string' && KINDS_NOT_READ.includes(kind)) refuse(`${field}.kind`, `is "${kind}", which this version of sprintshow does not read yet; it reads ${KINDS_READ.map((k) => `"${k}"`).join(' and ')}`);
  if (kind === 'capture') {
    const o = object(value, field, ['kind', 'screenshots', 'revision', 'role', 'note']);
    return { id, kind: 'capture', screenshots: text(o.screenshots, `${field}.screenshots`), ...placement(o, field) };
  }
  if (kind !== 'validation-run') refuse(`${field}.kind`, `must be ${KINDS_READ.map((k) => `"${k}"`).join(' or ')}, the kinds of evidence this version reads`);
  const o = object(value, field, ['kind', 'tool', 'run', 'revision', 'role', 'note']);
  if (o.tool !== 'attest') refuse(`${field}.tool`, 'must be "attest": this version reads validation runs Attest made');
  const placed = placement(o, field);
  return { id, kind: 'validation-run', tool: 'attest', run: text(o.run, `${field}.run`), ...placed };
}

/** A capture step's number, as a side names it. */
function stepNumber(value: unknown, field: string): number {
  if (typeof value !== 'number' || !Number.isInteger(value) || value < 1) refuse(field, "must be a step's number, a whole number from 1");
  return value;
}

/** The framing a side of either kind gives its picture, and its note. */
function framingOf(o: Record<string, unknown>, field: string, hasPicture: boolean): { crop: Rect | null; callout: Rect | null; zoom: number | null; note: string | null } {
  const crop = rect(o.crop, `${field}.crop`);
  const callout = rect(o.callout, `${field}.callout`);
  if (!hasPicture && (crop !== null || callout !== null || o.zoom !== undefined)) refuse(field, 'frames or marks a picture it does not name: crop, callout and zoom need picture');
  if (o.zoom !== undefined && (typeof o.zoom !== 'number' || !Number.isFinite(o.zoom) || o.zoom <= 0 || o.zoom > 8)) refuse(`${field}.zoom`, 'must be a number above 0 and at most 8');
  if (crop && callout && (callout[0] < crop[0] || callout[1] < crop[1] || callout[0] + callout[2] > crop[0] + crop[2] || callout[1] + callout[3] > crop[1] + crop[3])) {
    refuse(`${field}.callout`, 'must lie inside the crop, which is all of the picture the scene shows');
  }
  return { crop, callout, zoom: (o.zoom as number | undefined) ?? null, note: optionalText(o.note, `${field}.note`) };
}

/** A side that shows a capture: one step with its PNG (step), or steps by number with the PNG of the one picture names, if any. */
function captureSide(o: Record<string, unknown>, field: string, from: string): CaptureSide {
  for (const key of ['scenario', 'recorded']) if (o[key] !== undefined) refuse(`${field}.${key}`, `is a field of a validation run's side, and "${from}" is a capture, whose side names its steps by number with step or steps`);
  const c = object(o, field, ['from', 'step', 'steps', 'picture', 'crop', 'callout', 'zoom', 'note']);
  if (c.step !== undefined && (c.steps !== undefined || c.picture !== undefined)) refuse(`${field}.step`, 'names one step, whose PNG the side shows, so it takes neither steps nor picture');
  let steps: number[] = [];
  let picture: number | null = null;
  if (c.step !== undefined) {
    steps = [stepNumber(c.step, `${field}.step`)];
    picture = steps[0];
  } else if (c.steps !== undefined) {
    if (!Array.isArray(c.steps)) refuse(`${field}.steps`, "must be a list of steps' numbers");
    steps = (c.steps as unknown[]).map((v, i) => stepNumber(v, `${field}.steps[${i}]`));
    const twice = steps.find((n, i) => steps.indexOf(n) !== i);
    if (twice !== undefined) refuse(`${field}.steps`, `names step ${twice} more than once`);
  }
  if (c.step === undefined && c.picture !== undefined) {
    picture = stepNumber(c.picture, `${field}.picture`);
    if (steps.length && !steps.includes(picture)) refuse(`${field}.picture`, `names step ${picture}, which the side's steps do not hold; it names ${steps.join(', ')}`);
  }
  return { kind: 'capture', from, steps, picture, ...framingOf(c, field, picture !== null) };
}

function side(value: unknown, field: string, kinds: Map<string, EvidenceEntry['kind']>, mayBeAbsent: boolean): Side | AbsentSide {
  if (mayBeAbsent && typeof value === 'object' && value !== null && 'absent' in value) {
    const o = object(value, field, ['absent']);
    return { absent: text(o.absent, `${field}.absent`) };
  }
  const keys = ['from', 'scenario', 'steps', 'picture', 'crop', 'callout', 'zoom', 'recorded', 'note'];
  if (typeof value !== 'object' || value === null || Array.isArray(value)) object(value, field, keys);
  const from = text((value as Record<string, unknown>).from, `${field}.from`);
  if (!kinds.has(from)) refuse(`${field}.from`, `names "${from}", which the request's evidence does not name; it names ${[...kinds.keys()].join(', ')}`);
  if (kinds.get(from) === 'capture') return captureSide(value as Record<string, unknown>, field, from);
  if ((value as Record<string, unknown>).step !== undefined) refuse(`${field}.step`, `is a field of a capture's side, and "${from}" is a validation run, whose side names its steps by their text with steps`);
  const o = object(value, field, keys);
  const picture = optionalText(o.picture, `${field}.picture`);
  return {
    kind: 'validation-run',
    from,
    scenario: text(o.scenario, `${field}.scenario`),
    steps: texts(o.steps, `${field}.steps`, false),
    picture,
    recorded: texts(o.recorded, `${field}.recorded`, false, 'the names of values its steps recorded'),
    ...framingOf(o, field, picture !== null),
  };
}

function ids(value: unknown, field: string, known: Map<string, unknown>, atLeastOne: boolean): string[] {
  const named = texts(value, field, atLeastOne);
  named.forEach((id, i) => {
    if (!known.has(id)) refuse(`${field}[${i}]`, `names "${id}", which the request's evidence does not name`);
  });
  return named;
}

function scene(value: unknown, field: string, known: Map<string, EvidenceEntry['kind']>): Scene {
  const o = object(value, field, ['caption', 'narration', 'hold', ...SCENE_KINDS]);
  const kinds = SCENE_KINDS.filter((k) => o[k] !== undefined);
  if (kinds.length !== 1) refuse(field, `must take one of ${SCENE_KINDS.join(', ')}${kinds.length ? `, where it takes ${kinds.join(' and ')}` : ''}`);
  const common: SceneCommon = { caption: text(o.caption, `${field}.caption`), narration: optionalText(o.narration, `${field}.narration`), hold: seconds(o.hold, `${field}.hold`) };
  switch (kinds[0]) {
    case 'change':
      if (o.change !== true) refuse(`${field}.change`, 'must be true');
      return { ...common, kind: 'change' };
    case 'compare': {
      const c = object(o.compare, `${field}.compare`, ['base', 'proposed']);
      const base = side(c.base, `${field}.compare.base`, known, true);
      const proposed = side(c.proposed, `${field}.compare.proposed`, known, true);
      if (isAbsentSide(base) && isAbsentSide(proposed)) refuse(`${field}.compare`, 'declares both sides absent, which leaves nothing to compare');
      return { ...common, kind: 'compare', base, proposed };
    }
    case 'evidence': {
      if (!Array.isArray(o.evidence) || o.evidence.length === 0) refuse(`${field}.evidence`, 'must be a list that holds at least one item');
      return { ...common, kind: 'evidence', items: o.evidence.map((s, i) => side(s, `${field}.evidence[${i}]`, known, false) as Side) };
    }
    default: {
      const r = object(o.results, `${field}.results`, ['runs', 'repeats', 'excluded']);
      return { ...common, kind: 'results', runs: ids(r.runs, `${field}.results.runs`, known, true), repeats: ids(r.repeats, `${field}.results.repeats`, known, false), excluded: ids(r.excluded, `${field}.results.excluded`, known, false) };
    }
  }
}

function changeRevision(value: unknown, field: string): ChangeRevision {
  const o = object(value, field, ['revision', 'label']);
  return { revision: text(o.revision, `${field}.revision`), label: optionalText(o.label, `${field}.label`) };
}

/** Parse a showcase request from its JSON text. Throws, naming the field, when it breaks a rule of the format. */
export function parseRequest(json: string): ShowcaseRequest {
  let value: unknown;
  try {
    value = JSON.parse(json);
  } catch (e) {
    throw new RequestError(`request: does not parse as JSON: ${(e as Error).message}`);
  }
  const o = object(value, '', ['showcase', 'label', 'change', 'evidence', 'absent', 'story', 'limits', 'hold']);
  if (o.showcase !== REQUEST_VERSION) refuse('showcase', `must be ${REQUEST_VERSION}, the request format version this sprintshow reads`);
  const c = object(o.change, 'change', ['title', 'summary', 'why', 'base', 'proposed']);
  const change = {
    title: text(c.title, 'change.title'),
    summary: texts(c.summary, 'change.summary', true),
    why: optionalText(c.why, 'change.why'),
    base: changeRevision(c.base, 'change.base'),
    proposed: changeRevision(c.proposed, 'change.proposed'),
  };
  if (change.base.revision === change.proposed.revision) refuse('change.proposed.revision', 'names the same revision as change.base.revision');
  if (typeof o.evidence !== 'object' || o.evidence === null || Array.isArray(o.evidence) || Object.keys(o.evidence).length === 0) refuse('evidence', 'must be an object that names at least one item');
  const evidence = Object.entries(o.evidence as Record<string, unknown>).map(([id, entry]) => evidenceEntry(id, entry));
  const known = new Map(evidence.map((e) => [e.id, e.kind]));
  if (o.absent !== undefined && !Array.isArray(o.absent)) refuse('absent', 'must be a list');
  const absent = ((o.absent as unknown[] | undefined) ?? []).map((a, i) => {
    const entry = object(a, `absent[${i}]`, ['kind', 'note', 'location']);
    if (!ABSENCE_KINDS.includes(entry.kind as Absence['kind'])) refuse(`absent[${i}].kind`, `must be one of ${ABSENCE_KINDS.join(', ')}`);
    return { kind: entry.kind as Absence['kind'], note: text(entry.note, `absent[${i}].note`), location: optionalText(entry.location, `absent[${i}].location`) };
  });
  if (!Array.isArray(o.story) || o.story.length === 0) refuse('story', 'must be a list that holds at least one scene');
  const story = o.story.map((s, i) => scene(s, `story[${i}]`, known));
  const hold = o.hold === undefined ? {} : object(o.hold, 'hold', ['cover', 'limits']);
  return {
    label: optionalText(o.label, 'label'),
    change,
    evidence,
    absent,
    story,
    limits: texts(o.limits, 'limits', false),
    hold: { cover: seconds(hold.cover, 'hold.cover'), limits: seconds(hold.limits, 'hold.limits') },
  };
}
