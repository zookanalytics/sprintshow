// The showcase vertical: a request and the evidence it names, made into a still of each scene,
// the account of everything shown, and a narrated video. Request lint resolves the request
// first (request-lint.ts), and an error it finds stops the showcase before anything is drawn.
//
// Each scene is a page the engine writes and captures in Chromium, with the caption bar and
// the cover drawn as a proof run draws them (overlay.ts). A story that opens with its change
// scene has no separate cover: that scene opens the video in the cover's place, with the
// request's label, so the title and the revisions are read once before the first picture
// (changeScene). A scene's pictures take the room
// that the text around them leaves, as Chromium lays that text out. A scene of two or more
// items draws its pictures at one scale on canvases that share their place, so the text on
// one side never moves a picture on the other (gridPanel). A page that holds more
// than its still shows even so is refused, never saved cut off, except a results table,
// which continues on as many stills as its rows need. The stills go to the encoder
// `assemble` uses, each scene's hold as its duration and its narration apart from its
// caption. Nothing here decides what an outcome means: an outcome shows in the word a fixed
// table gives it, beside the recorded words, and the account keeps every word as recorded.
// Each item is the evidence domain's (evidence.ts), as request lint resolved it, so an item's
// maker, its revision facts and what its maker's records mean are shown in that domain's
// words, and nothing here reads a maker's files.
//
// Given the same request and evidence, the stills come out byte for byte the same on one
// engine version and browser build. So does the account, written to any directory that
// reaches the evidence by the same relative path, since each path it holds starts from its
// own directory. The voice comes from the speech service.

import { copyFileSync, existsSync, lstatSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, realpathSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import type { Page } from 'playwright';

import { encodeVideo, type Frame, type Manifest } from './assemble.ts';
import { textRecordPath } from './capture-text.ts';
import { requireFfmpeg } from './ffmpeg.ts';
import { launchChromium, VIEWPORT } from './browser.ts';
import { showCaption, coverInnerHtml, cardDocument, esc, ACCENT, BG, FG, FONT, MUTED } from './overlay.ts';
import { numberedFileName, untilDrawn } from './screenshot.ts';
import { stepRecordPath } from './step-record.ts';
import type { CaptureEvidence, CaptureStep, EvidenceCheck, EvidenceScenario, EvidenceStep, ItemEvidence, ValidationRunEvidence } from './evidence.ts';
import { entryLocation, isAbsentSide, type AbsentSide, type Rect, type ShowcaseRequest } from './showcase-request.ts';
import { isCapture, lintRequest, picturesOf, ROLE_WORDS, type ReadCapture, type ReadItem, type ReadRun, type Resolution, type ResolvedCaptureSide, type ResolvedItem, type ResolvedRunSide, type ResolvedScene, type ResolvedSide } from './request-lint.ts';

const BRAND = 'sprintshow · showcase';
const SCENES_DIR = 'scenes';
const ACCOUNT = 'account.json';
const VIDEO = 'showcase.mp4';
/** Seconds each frame holds when the request gives no hold, before narration stretches it. */
const COVER_HOLD = 5;
const SCENE_HOLD = 6;
/** The height of the page under the caption bar that a scene lays its content out in. */
const CONTENT_HEIGHT = VIEWPORT.height - 76;

export interface ShowcaseOptions {
  /** The request's file. */
  requestPath: string;
  /** The directory the stills, the account and the video go in. */
  outDir: string;
  /** Write the stills and the account, and no video. */
  stills?: boolean;
  /** Make a silent video even when a speech key is set. */
  noNarrate?: boolean;
  log?: (m: string) => void;
}

export interface ShowcaseResult {
  stills: string[];
  account: string;
  /** The video's path, or null with `stills`. */
  video: string | null;
  narrated: boolean;
  /** The warnings request lint gave, which the account's outcomesNotShown lists in part. */
  warnings: string[];
}

/** The four words a scenario, step, check or picture shows on screen in, by the table the showcase holds to. */
type ScreenWord = 'passed' | 'failed' | 'skipped' | 'no result';

function screenWord(recorded: string | null): ScreenWord {
  return recorded === 'passed' || recorded === 'failed' || recorded === 'skipped' ? recorded : 'no result';
}

const tag = (word: string, cls = word.replace(/\s+/g, '-')): string => `<span class="tag ${cls}">${esc(word)}</span>`;
const q = (s: string): string => `“${esc(s)}”`;

/** A commit shortened as git shortens one, or a revision that is not a commit as written. */
function short(revision: string): string {
  return /^[0-9a-f]{7,40}$/i.test(revision) ? revision.slice(0, 7) : revision;
}

function version(): string {
  try {
    return (JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8')) as { version?: string }).version ?? '0.0.0';
  } catch {
    return '0.0.0';
  }
}

const CSS = `
* { box-sizing: border-box; margin: 0; padding: 0; }
html, body { width: ${VIEWPORT.width}px; height: ${VIEWPORT.height}px; background: ${BG}; color: ${FG}; font: 17px/1.45 ${FONT}; overflow: hidden; }
main { position: absolute; left: 0; right: 0; top: 0; height: ${CONTENT_HEIGHT}px; padding: 24px 40px 0; display: flex; flex-direction: column; gap: 12px; overflow: hidden; }
header { display: flex; justify-content: space-between; align-items: baseline; color: ${MUTED}; font-size: 13px; letter-spacing: .08em; text-transform: uppercase; }
header .revs { letter-spacing: normal; text-transform: none; font-size: 14px; }
.mono { font-family: ui-monospace, 'SF Mono', Menlo, monospace; font-size: .92em; }
h1 { font-size: 34px; line-height: 1.2; font-weight: 700; }
ul.summary { list-style: none; display: flex; flex-direction: column; gap: 8px; font-size: 21px; }
ul.summary li::before { content: '•'; color: ${ACCENT}; margin-right: 10px; }
.why { font-size: 18px; color: #c9ced8; }
.label { font-size: 18px; color: ${MUTED}; }
.sides { display: grid; grid-template-columns: 1fr 1fr; gap: 16px; }
.side { border: 1px solid #2a2f3a; border-radius: 10px; padding: 10px 16px; background: #151821; font-size: 16px; }
.side b { display: block; font-size: 13px; letter-spacing: .08em; color: ${MUTED}; }
.rows { display: flex; flex-direction: column; gap: 6px; font-size: 15.5px; color: #c9ced8; }
.rows .title { color: ${MUTED}; font-size: 13px; letter-spacing: .08em; font-weight: 700; }
.rows .row { display: flex; gap: 10px; align-items: baseline; }
.rows .where { color: ${MUTED}; font-size: 13px; }
.tag { display: inline-block; border-radius: 6px; padding: 1px 8px; font-size: 12px; font-weight: 700; letter-spacing: .05em; text-transform: uppercase; white-space: nowrap; }
.tag.base { background: #2b3550; color: #b9c8f5; }
.tag.proposed { background: #24453a; color: #a9e9c5; }
.tag.other { background: #3a3550; color: #d6cdf5; }
.tag.broken { background: repeating-linear-gradient(45deg, #5a2320, #5a2320 6px, #3d1a18 6px, #3d1a18 12px); color: #ffd2cc; }
.tag.stand-in, .tag.changed { background: #4d3d12; color: #ffe199; }
.tag.passed { background: #1f4d33; color: #8ff0b4; }
.tag.failed { background: #5a2320; color: #ffb4aa; }
.tag.skipped { background: #333845; color: #c3c9d4; }
.tag.no-result, .tag.absent { background: transparent; color: #c3c9d4; border: 1px dashed #6b7384; }
.panel { border: 1px solid #2a2f3a; border-radius: 10px; background: #151821; display: flex; flex-direction: column; }
.panel.broken { border-color: #b8473f; box-shadow: 0 0 0 1px #b8473f; }
.bar { display: flex; gap: 8px; align-items: baseline; flex-wrap: wrap; padding: 8px 14px; font-size: 14px; border-bottom: 1px solid #2a2f3a; }
.bar .scenario { color: #c9ced8; flex-basis: 100%; }
.lines { display: flex; flex-direction: column; gap: 5px; padding: 8px 14px; font-size: 15px; }
.lines .step { color: ${MUTED}; font-size: 13.5px; }
.lines .row { display: flex; gap: 10px; align-items: baseline; }
.lines .quiet { color: ${MUTED}; font-size: 13.5px; }
.shot { position: relative; overflow: hidden; background: #fff; align-self: center; }
.shot img { position: absolute; display: block; max-width: none; }
.callout { position: absolute; border: 4px solid #f5b83d; border-radius: 8px; }
.source { color: #8b93a3; font-size: 13px; }
.recorded { padding: 0 14px 8px; font-size: 14.5px; color: #c9ced8; }
.note { padding: 0 14px 8px; font-size: 14.5px; color: #f5c97a; }
.what { padding: 8px 14px; font-size: 14.5px; color: #ffd2cc; }
.grid { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); column-gap: 16px; row-gap: 0; }
.grid > .panel { display: grid; grid-template-rows: subgrid; grid-row: span 4; row-gap: 0; }
.grid > .panel:nth-child(n+3) { margin-top: 12px; }
.grid > .panel:last-child:nth-child(odd):not(:first-child) { grid-column: 2; }
.canvas { display: flex; flex-direction: column; align-items: center; padding-top: 8px; }
.canvas:empty { padding: 0; }
.nopicture { flex: 1; align-self: stretch; display: flex; flex-direction: column; justify-content: center; align-items: center; gap: 8px; margin: 0 14px; padding: 18px 14px; border: 1px dashed #6b7384; border-radius: 8px; color: #c9ced8; font-size: 16px; text-align: center; }
.single { display: grid; grid-template-columns: auto 1fr; gap: 0; align-items: start; }
table { border-collapse: collapse; width: 100%; font-size: 15.5px; table-layout: fixed; }
th, td { text-align: left; padding: 7px 10px; border-bottom: 1px solid #2a2f3a; vertical-align: top; overflow-wrap: anywhere; }
th { color: ${MUTED}; font-weight: 600; font-size: 13px; }
td .why-not { display: block; color: #ffb4aa; font-size: 13px; margin-top: 3px; }
td .quiet { display: block; color: ${MUTED}; font-size: 13px; margin-top: 3px; }
td .instance + .instance { margin-top: 8px; }
.notes { display: flex; flex-direction: column; gap: 6px; color: #c9ced8; font-size: 15px; }
`;

/** A scene's page: its header, which says what kind of scene it is and what it compares, its body, and the line under the body that says whose outcomes it shows, when `source` holds one. */
function page(label: string, compares: string, body: string, source = ''): string {
  return `<!doctype html><html><head><meta charset="utf-8"><style>${CSS}</style></head><body><main><header><span>${esc(label)}</span><span class="revs">${compares}</span></header>${body}${source ? `<footer class="source">${source}</footer>` : ''}</main></body></html>`;
}

/**
 * The line that says whose outcomes a scene shows, as HTML: each maker of `items` once, so a
 * tag that reads passed or failed is never taken for sprintshow's own verdict. The run that
 * recorded each item is in the account and in a results table's head, not on every panel.
 */
function sourceLine(items: ReadItem[], ...more: string[]): string {
  const makers = [...new Set(items.map((item) => item.evidence.maker))];
  const by = makers.length > 1 ? `${makers.slice(0, -1).join(', ')} and ${makers[makers.length - 1]}` : makers[0];
  return [`Outcomes as ${esc(by)} recorded them.`, ...more].join(' ');
}

/** The facts of one run that every mention of it on screen carries, as HTML: its result, its counts and, when a stand-in decided its outcomes, the tag its item gives it. */
function runLine(item: ValidationRunEvidence): string {
  const { run, scenarios, standIn } = item;
  const tagged = standIn ? ` ${tag(standIn.tag, 'stand-in')}` : '';
  return `${esc(`run ${run.outcome} · ${run.counts.passed ?? 0} of ${scenarios.length} scenario${scenarios.length === 1 ? '' : 's'} passed`)}${tagged}`;
}

/** A capture's overall result as a mention of it words it. */
const CAPTURE_RESULT: Record<CaptureEvidence['run']['outcome'], string> = { passed: 'passed', failed: 'failed', unchecked: 'not fully checked' };

/** The facts of one capture that every mention of it on screen carries, as plain text: its result and its step counts, a step with no machine check counted apart from the passed. */
function captureSummary(item: CaptureEvidence): string {
  const { run, steps } = item;
  const manual = run.counts.manual ?? 0;
  return `capture ${CAPTURE_RESULT[run.outcome]} · ${run.counts.passed ?? 0} of ${steps.length} step${steps.length === 1 ? '' : 's'} passed${manual ? `, ${manual} not checked` : ''}`;
}

/** A capture's summary (captureSummary), as HTML. */
function captureLine(item: CaptureEvidence): string {
  return esc(captureSummary(item));
}

/** The facts of an item that every mention of it on screen carries, by its kind. */
function itemLine(item: ItemEvidence): string {
  return item.kind === 'capture' ? captureLine(item) : runLine(item);
}

/** Why a capture's check shows no result, beside that word, by its recorded outcome. */
const CHECK_NOTE: Record<string, string> = {
  'not-reached': 'not checked: the step had already failed',
  error: 'could not be checked',
  manual: 'no machine check',
};

/** A capture check's line as the capture's script writes it, after the word that names it. */
function checkWords(c: CaptureStep['checks'][number]): string {
  return `${c.check === 'prove' ? 'Prove' : 'Fail if'}: ${c.sentence}`;
}

/** The tag that says which side of the change an item is evidence of, and what it is. */
function roleTag(request: ShowcaseRequest, item: ResolvedItem): string {
  const { role, revision } = item.entry;
  if (role === 'deliberately-broken-copy') return tag('deliberately broken copy', 'broken');
  const at = revision === null ? 'no revision' : `${revision} ${short(request.change[revision].revision)}`;
  if (role === 'base') return `<span class="tag base">before · base <span class="mono">${esc(short(request.change.base.revision))}</span></span>`;
  if (role === 'proposed') return `<span class="tag proposed">after · proposed <span class="mono">${esc(short(request.change.proposed.revision))}</span></span>`;
  return tag(`${ROLE_WORDS[role]} · ${at}`, 'other');
}

/** An item as a scene's header names it, as HTML: its role, with the revision it is evidence of. */
function roleWords(request: ShowcaseRequest, item: ResolvedItem): string {
  const { role, revision } = item.entry;
  if (role === 'deliberately-broken-copy') return esc(ROLE_WORDS[role]);
  const at = revision === null ? '' : `${role === revision ? '' : ` at ${revision}`} <span class="mono">${esc(short(request.change[revision].revision))}</span>`;
  return `${esc(role === revision ? revision : ROLE_WORDS[role])}${at}`;
}

/**
 * Where a scene puts each of `items`, in order from the left: the base revision's own item
 * first, the proposed revision's own item last, and every other item between them in the
 * order the request gives. So the proposed revision stays on the right, and its counterpart
 * on the left, from one scene to the next.
 */
function byRole<T>(items: T[], itemOf: (t: T) => ResolvedItem): T[] {
  const place = (t: T): number => ({ base: 0, proposed: 2 })[itemOf(t).entry.role as string] ?? 1;
  return [...items].sort((a, b) => place(a) - place(b));
}

/** What a scene of `items` compares, for its header, as HTML: each item, in the order the scene puts them. */
function comparison(request: ShowcaseRequest, items: ResolvedItem[]): string {
  return items.map((item) => roleWords(request, item)).join(' · ');
}

function sessionNote(scenario: EvidenceScenario): string {
  return scenario.session === 'completed' ? '' : ` <span class="quiet">session ${scenario.session === 'timeout' ? 'timed out' : 'failed'}</span>`;
}

function scenarioOutcome(scenario: EvidenceScenario): string {
  return `${tag(screenWord(scenario.outcome))}${sessionNote(scenario)}`;
}

/** The scale and placement of a picture in a box at most `boxW` by `boxH`: its crop, fitted, at its zoom when that fits. */
function framing(side: ResolvedSide, boxW: number, boxH: number): { crop: Rect; scale: number } {
  const picture = side.picture as NonNullable<ResolvedSide['picture']>;
  const crop: Rect = side.side.crop ?? [0, 0, picture.width, picture.height];
  const fit = Math.min(boxW / crop[2], boxH / crop[3]);
  const scale = side.side.zoom === null ? Math.min(fit, 2) : Math.min(side.side.zoom, fit);
  return { crop, scale: Math.round(scale * 10000) / 10000 };
}

/**
 * The one scale a scene draws all of `sides`' pictures at, in a box at most `boxW` by `boxH`
 * each: the smallest of the scales their framings take, so each fits and the same part of
 * two pictures shows at the same size. Null when no side shows a picture.
 */
function sceneScale(sides: ResolvedSide[], boxW: number, boxH: number): number | null {
  const scales = sides.filter((s) => s.picture !== null).map((s) => framing(s, boxW, boxH).scale);
  return scales.length ? Math.min(...scales) : null;
}

/** A side's picture at its crop, drawn at `scale`, with its callout. */
function shot(side: ResolvedSide, scale: number): string {
  if (side.picture === null) return '';
  const crop: Rect = side.side.crop ?? [0, 0, side.picture.width, side.picture.height];
  const px = (n: number): string => `${Math.round(n * scale * 100) / 100}px`;
  const data = readFileSync(side.picture.file).toString('base64');
  const callout = side.side.callout ? `<div class="callout" style="left:${px(side.side.callout[0] - crop[0])};top:${px(side.side.callout[1] - crop[1])};width:${px(side.side.callout[2])};height:${px(side.side.callout[3])}"></div>` : '';
  return (
    `<div class="shot" style="width:${px(crop[2])};height:${px(crop[3])}">` +
    `<img alt="" src="data:image/png;base64,${data}" style="left:${px(-crop[0])};top:${px(-crop[1])};width:${px(side.picture.width)};height:${px(side.picture.height)}">${callout}</div>`
  );
}

function checksOf(step: EvidenceStep): EvidenceCheck[] {
  return step.operations.flatMap((o) => o.checks);
}

/** The step the run recorded as failed before `step`, which a skipped step follows. */
function failedBefore(scenario: EvidenceScenario, step: EvidenceStep): EvidenceStep | undefined {
  return scenario.steps.slice(0, scenario.steps.indexOf(step)).find((s) => s.status === 'failed');
}

/** The steps a side shows: the steps it names, or each step of its scenario when it names none. */
function shownSteps(side: ResolvedRunSide): EvidenceStep[] {
  return side.steps.length ? side.steps : side.scenario.steps;
}

/** The steps a capture's side shows: the steps it names, or each step of the capture when it names none. */
function shownCaptureSteps(side: ResolvedCaptureSide): CaptureStep[] {
  return side.steps.length ? side.steps : side.item.evidence.steps;
}

/** How many steps a side shows, and how many lines their checks take when it shows them. */
function lineCount(side: ResolvedSide, withChecks: boolean): { steps: number; checks: number } {
  const counts = side.kind === 'capture' ? shownCaptureSteps(side).map((s) => s.checks.length) : shownSteps(side).map((s) => checksOf(s).length);
  return { steps: counts.length, checks: withChecks && side.steps.length ? counts.reduce((n, c) => n + Math.max(1, c), 0) : 0 };
}

/** Each step a capture's side shows, by number, with its outcome, and with each check and its outcome when `withChecks` and the side names its steps. */
function captureStepLines(side: ResolvedCaptureSide, withChecks: boolean): string {
  return shownCaptureSteps(side)
    .map((step) => {
      const head = `<div class="step">step ${step.step} · ${q(step.caption)} ${tag(screenWord(step.outcome))}</div>`;
      if (!withChecks || !side.steps.length) return head;
      const checks = step.checks.map((c) => `<div class="row">${tag(screenWord(c.outcome))}<span>${esc(checkWords(c))}${CHECK_NOTE[c.outcome] ? ` <span class="quiet">${esc(CHECK_NOTE[c.outcome])}</span>` : ''}</span></div>`);
      return head + (checks.length ? checks.join('') : `<div class="quiet">The step has no Prove or Fail if line, so nothing checked it.</div>`);
    })
    .join('');
}

/** Each named step with its status and the checks it recorded, or each step of the scenario with its status when none is named. */
function stepLines(side: ResolvedSide, withChecks: boolean): string {
  if (side.kind === 'capture') return captureStepLines(side, withChecks);
  return shownSteps(side)
    .map((step) => {
      const head = `<div class="step">${esc(step.phase)} · ${q(step.text)} ${tag(screenWord(step.status))}</div>`;
      if (!withChecks || !side.steps.length) return head;
      if (step.status === 'skipped') {
        const before = failedBefore(side.scenario, step);
        return `${head}<div class="quiet">The run did not run this step${before ? `, after ${q(before.text)} failed` : ''}.</div>`;
      }
      const checks = checksOf(step).map((c) => `<div class="row">${tag(screenWord(c.outcome))}<span>${esc(c.check)}</span></div>`);
      return head + (checks.length ? checks.join('') : `<div class="quiet">The step recorded no check.</div>`);
    })
    .join('');
}

/** The values a side shows, each with the step that recorded it when the side names more than one. */
function recordedLine(side: ResolvedSide): string {
  if (side.kind === 'capture' || !side.recorded.length) return '';
  const several = side.steps.length > 1;
  const values = side.recorded.map((r) => `<span class="mono">${esc(r.key)}</span> = <span class="mono">${esc(typeof r.value === 'string' ? r.value : JSON.stringify(r.value))}</span>${several ? ` at ${q(r.step)}` : ''}`);
  return `<div class="recorded">What the step${several ? 's' : ''} recorded: ${values.join(' · ')}</div>`;
}

/** The lines a side's panel shows with its picture: its steps, with their checks when `withChecks`, and the values it names. */
function sideLines(side: ResolvedSide, withChecks: boolean): string {
  return `<div class="lines">${stepLines(side, withChecks)}</div>${recordedLine(side)}`;
}

/**
 * The head of a side's panel: the bar that names its item, its scenario and the scenario's
 * outcome, with the tag of a stand-in that decided its run's outcomes, and a deliberately
 * broken copy's note, which says what was broken. The run's id and counts and the picture's
 * path are the account's.
 */
function panelHead(request: ShowcaseRequest, side: ResolvedSide): string {
  const broken = side.item.entry.role === 'deliberately-broken-copy';
  const what = broken && side.item.entry.note ? `<div class="what">${esc(side.item.entry.note)}</div>` : '';
  if (side.kind === 'capture') {
    const capture = side.item.evidence;
    const changed = capture.revision.changed ? tag('commit with changes', 'changed') : '';
    return `<div class="head"><div class="bar">${roleTag(request, side.item)}${tag(screenWord(capture.run.outcome))}${changed}<span class="scenario">${q(capture.title)}</span></div>${what}</div>`;
  }
  const { standIn } = side.item.evidence;
  return `<div class="head"><div class="bar">${roleTag(request, side.item)}${scenarioOutcome(side.scenario)}${standIn ? tag(standIn.tag, 'stand-in') : ''}<span class="scenario">${q(side.scenario.name)}</span></div>${what}</div>`;
}

/** The foot of a side's panel: its note. */
function panelFoot(side: ResolvedSide): string {
  return `<div class="foot">${side.side.note ? `<div class="note">${esc(side.side.note)}</div>` : ''}</div>`;
}

/** A side's panel in a scene of one item, around `body`, which lays the picture and the lines out. */
function panel(request: ShowcaseRequest, side: ResolvedSide, body: string): string {
  const broken = side.item.entry.role === 'deliberately-broken-copy';
  return `<section class="panel${broken ? ' broken' : ''}">${panelHead(request, side)}${body}${panelFoot(side)}</section>`;
}

/**
 * Why a side shows no picture, for the canvas its picture would fill: the run recorded none at
 * the steps the side shows, or the request names none of those it recorded. A picture whose
 * bytes never landed was still recorded, so its step is never said to have recorded none.
 */
function noPicture(side: ResolvedSide): string {
  const steps = side.kind === 'capture' ? shownCaptureSteps(side) : shownSteps(side);
  const these = steps.length === 1 ? 'this step' : 'these steps';
  // Each step of a capture has its PNG.
  const recorded = side.kind === 'capture' || picturesOf(side.steps.length ? side.steps : side.scenario.steps).length > 0;
  return `<div class="nopicture">${recorded ? `No picture of ${these} is shown.` : `The run recorded no picture at ${these}.`}</div>`;
}

/**
 * A side's panel in a scene of two or more, in four rows the scene's other panels share: its
 * head, the canvas of its picture, its lines and its foot. Every panel in a row of the scene's
 * grid takes each row's height from the tallest of them, so the canvases start at one height
 * whatever the text above them, and every picture is drawn at the scene's one `scale` at the
 * top of its canvas, so two crops of one size cover the same place in each panel. A side with
 * no picture fills its canvas with why, when another side has one. `scale` is null when no
 * side does, and then no panel draws a canvas.
 */
function gridPanel(request: ShowcaseRequest, side: ResolvedSide, scale: number | null, withChecks: boolean): string {
  const broken = side.item.entry.role === 'deliberately-broken-copy';
  const canvas = scale === null ? '' : side.picture === null ? noPicture(side) : shot(side, scale);
  return `<section class="panel${broken ? ' broken' : ''}">${panelHead(request, side)}<div class="canvas">${canvas}</div><div class="body">${sideLines(side, withChecks)}</div>${panelFoot(side)}</section>`;
}

function revisionsHeader(request: ShowcaseRequest): string {
  return `base <span class="mono">${esc(short(request.change.base.revision))}</span> → proposed <span class="mono">${esc(short(request.change.proposed.revision))}</span>`;
}

/** A compare's side with no evidence, as a grid panel whose canvas says why it has no counterpart. */
function counterpart(request: ShowcaseRequest, which: 'base' | 'proposed', side: AbsentSide): string {
  const label = which === 'base' ? `before · base <span class="mono">${esc(short(request.change.base.revision))}</span>` : `after · proposed <span class="mono">${esc(short(request.change.proposed.revision))}</span>`;
  return `<section class="panel"><div class="head"><div class="bar"><span class="tag ${which}">${label}</span></div></div><div class="canvas"><div class="nopicture">${tag('no counterpart', 'absent')}<span>${esc(side.absent)}</span></div></div><div class="body"></div><div class="foot"></div></section>`;
}

/**
 * The change as the request states it: its title, its summary, why it matters and its two
 * revisions. The evidence, the items set aside and what was looked for and not found are the
 * closing card's and the account's, so the first picture comes sooner. A change scene that
 * `opens` the story opens the video in the cover's place, so it names the showcase and shows
 * the request's label under the title, as the cover would.
 */
function changeScene(request: ShowcaseRequest, opens: boolean): string {
  const { change } = request;
  const sideBox = (which: 'base' | 'proposed'): string =>
    `<div class="side"><b>${which === 'base' ? 'BEFORE · BASE' : 'AFTER · PROPOSED'} <span class="mono">${esc(short(change[which].revision))}</span></b>${esc(change[which].label ?? change[which].revision)}</div>`;
  return page(
    opens ? `${BRAND} · what changed` : 'What changed',
    revisionsHeader(request),
    `<h1>${esc(change.title)}</h1>${opens && request.label ? `<p class="label">${esc(request.label)}</p>` : ''}<ul class="summary">${change.summary.map((s) => `<li>${esc(s)}</li>`).join('')}</ul>` +
      (change.why ? `<p class="why"><b>Why it matters.</b> ${esc(change.why)}</p>` : '') +
      `<div class="sides">${sideBox('base')}${sideBox('proposed')}</div>`,
  );
}

/** The room a scene's pictures get: the box each picture fits in, and, in a scene of one item, whether its picture sits above its lines (stacked) or beside them. */
interface Layout {
  stacked: boolean;
  boxW: number;
  boxH: number;
}

/** The height of the page a scene's panels share, between its header and the line that says whose outcomes it shows. */
const PANELS_HEIGHT = CONTENT_HEIGHT - 24 - 30 - 32;
/** The height of a panel's own lines around its picture: its bar, and the space above its picture. */
const PANEL_CHROME = 44 + 8;
const LINE = 27;
/** The smallest height a scene gives a picture's box. */
const MIN_BOX = 120;

/** The height of the lines a side's panel shows with its picture: its sideLines, and its note. */
function linesHeight(side: ResolvedSide, withChecks: boolean): number {
  const { steps, checks } = lineCount(side, withChecks);
  return 16 + LINE * (steps + checks) + (side.kind === 'validation-run' && side.recorded.length ? 2 * LINE : 0) + (side.side.note ? 2 * LINE : 0);
}

/**
 * Lay `count` panels out two to a row, which keeps each role in its column from one scene to
 * the next whatever the shape of a crop. `room` is the height the panels share and `lines` the
 * height of each panel's text around its picture.
 */
function layout(count: number, room: number, lines: number): Layout {
  const rows = Math.ceil(count / 2);
  return { stacked: false, boxW: 590, boxH: Math.max(MIN_BOX, Math.floor((room - 12 * (rows - 1)) / rows) - PANEL_CHROME - lines) };
}

/** A scene of panels around pictures: the room its layout gives the pictures, how many rows of pictures it stacks, and the scene drawn with its pictures in a given room. */
interface Panels {
  room: Layout;
  pictureRows: number;
  draw: (room: Layout) => string;
}

type CompareScene = Extract<ResolvedScene, { kind: 'compare' }>;

/**
 * One check a compare shows: where it sits in the named steps, the word that names it, its
 * sentence, what recorded it, as HTML, and each side's outcome there.
 */
interface CheckRow {
  step: number;
  operation: number;
  check: number;
  lead: string;
  sentence: string;
  place: string;
  outcomes: Partial<Record<'base' | 'proposed', string>>;
}

/**
 * Each check the two sides recorded at their named steps, matched by its place: the same
 * step, the same operation in it and the same check of that operation, with the same
 * sentence, or for two captures the same step and the same line, its Prove or its Fail if.
 * Lint holds the two sides to the same steps of one scenario definition or one script, so a
 * place names one check on both; a place whose sentences differ gives a row to each.
 */
function checkRows(scene: CompareScene): CheckRow[] {
  const rows: CheckRow[] = [];
  const row = (which: 'base' | 'proposed', at: Omit<CheckRow, 'outcomes'>, outcome: string): void => {
    let found = rows.find((r) => r.step === at.step && r.operation === at.operation && r.check === at.check && r.sentence === at.sentence);
    if (!found) rows.push((found = { ...at, outcomes: {} }));
    found.outcomes[which] = outcome;
  };
  for (const which of ['base', 'proposed'] as const) {
    const side = scene[which];
    if (isAbsentSide(side)) continue;
    if (side.kind === 'capture') {
      side.steps.forEach((step, si) =>
        step.checks.forEach((c) => row(which, { step: si, operation: c.check === 'prove' ? 0 : 1, check: 0, lead: c.check === 'prove' ? 'Prove: ' : 'Fail if: ', sentence: c.sentence, place: '' }, c.outcome)),
      );
      continue;
    }
    side.steps.forEach((step, si) =>
      step.operations.forEach((op, oi) =>
        op.checks.forEach((c, ci) => row(which, { step: si, operation: oi, check: ci, lead: '', sentence: c.check, place: `operation ${oi + 1} · <span class="mono">${esc(op.call)}</span>` }, c.outcome)),
      ),
    );
  }
  return rows.sort((a, b) => a.step - b.step || a.operation - b.operation || a.check - b.check);
}

function compareScene(request: ShowcaseRequest, scene: CompareScene): Panels {
  const present = [scene.base, scene.proposed].filter((s): s is ResolvedSide => !isAbsentSide(s));
  const checks = checkRows(scene);
  const below = (checks.length ? 34 + 30 * checks.length : 0) + (scene.definitions === 'step-texts-and-files' ? 22 : 0);
  const room = layout(2, PANELS_HEIGHT - below - 12, Math.max(...present.map((s) => linesHeight(s, false))));
  // A sentence that more than one row shows is told apart by the step and operation it sits in.
  const repeated = new Set(checks.filter((r, i) => checks.findIndex((x) => x.sentence === r.sentence) !== i).map((r) => r.sentence));
  const captures = present[0].kind === 'capture';
  const first = present[0];
  const stepTexts = first.kind === 'capture' ? first.steps.map((step) => step.caption) : first.steps.map((step) => step.text);
  const rows = checks.map((row) => {
    const cells = (['base', 'proposed'] as const).map((which) => `${which}: ${tag(screenWord(row.outcomes[which] ?? null))}`);
    const within = stepTexts.length > 1 ? [q(stepTexts[row.step])] : [];
    const place = [...within, ...(row.place ? [row.place] : [])].join(', ');
    const where = repeated.has(row.sentence) && place ? ` <span class="where">${place}</span>` : '';
    return `<div class="row"><span>${esc(row.lead)}${q(row.sentence)}${where}</span> ${cells.join(' ')}</div>`;
  });
  const definitions = scene.definitions === 'step-texts-and-files' ? "The two runs recorded the same step texts and definition files for this scenario; the definitions' contents were not compared." : '';
  const checked = rows.length ? `<div class="rows"><span class="title">WHAT THE ${captures ? 'CAPTURES' : 'RUNS'} CHECKED AT ${first.steps.length > 1 ? 'THESE STEPS' : 'THIS STEP'}</span>${rows.join('')}</div>` : '';
  const source = sourceLine(present.map((side) => side.item), ...(definitions ? [esc(definitions)] : []));
  const draw = (room: Layout): string => {
    const scale = sceneScale(present, room.boxW, room.boxH);
    const sides = (['base', 'proposed'] as const).map((which) => {
      const side = scene[which];
      if (isAbsentSide(side)) return counterpart(request, which, side);
      return gridPanel(request, side, scale, false);
    });
    const title = captures ? 'Before and after: the same script and step, captured at each revision' : 'Before and after: the same scenario and step, one run at each revision';
    return page(title, revisionsHeader(request), `<div class="grid">${sides.join('')}</div>${checked}`, source);
  };
  return { room, pictureRows: 1, draw };
}

type EvidenceScene = Extract<ResolvedScene, { kind: 'evidence' }>;

/** The items of an evidence scene, in the order it puts them (byRole). */
function evidenceSides(scene: EvidenceScene): ResolvedSide[] {
  return byRole(scene.items, (side) => side.item);
}

/** What an evidence scene's header calls it: a diagnostic when it shows a deliberately broken copy, so the copy is introduced as one. */
function evidenceLabel(sides: ResolvedSide[]): string {
  if (sides.some((side) => side.item.entry.role === 'deliberately-broken-copy')) return 'Diagnostic: a copy of the app broken on purpose';
  const kinds = new Set(sides.map((side) => side.kind));
  if (kinds.size > 1) return 'What the evidence recorded';
  const what = kinds.has('capture') ? 'capture' : 'run';
  return sides.length === 1 ? `What the ${what} recorded` : `What the ${what}s recorded`;
}

function evidenceScene(request: ShowcaseRequest, scene: EvidenceScene): Panels {
  const sides = evidenceSides(scene);
  const label = evidenceLabel(sides);
  const header = comparison(request, sides.map((side) => side.item));
  const source = sourceLine(sides.map((side) => side.item));
  if (sides.length === 1) {
    const side = sides[0];
    const lines = sideLines(side, true);
    // Beside its lines, or above them across the panel, whichever shows the picture larger.
    const beside = { stacked: false, boxW: 560, boxH: PANELS_HEIGHT - PANEL_CHROME - 20 };
    const above = { stacked: true, boxW: 1170, boxH: PANELS_HEIGHT - PANEL_CHROME - 20 - linesHeight(side, true) };
    const room = side.picture !== null && above.boxH >= MIN_BOX && framing(side, above.boxW, above.boxH).scale > framing(side, beside.boxW, beside.boxH).scale ? above : beside;
    const draw = (room: Layout): string => {
      const picture = side.picture === null ? '' : shot(side, framing(side, room.boxW, room.boxH).scale);
      const body = room.stacked
        ? `<div style="padding:10px 14px 0;display:flex;justify-content:center">${picture}</div>${lines}`
        : `<div class="single"><div style="padding:10px 14px">${picture}</div><div>${lines}</div></div>`;
      return page(label, header, panel(request, side, body), source);
    };
    return { room, pictureRows: 1, draw };
  }
  const room = layout(sides.length, PANELS_HEIGHT, Math.max(...sides.map((s) => linesHeight(s, true))));
  const draw = (room: Layout): string => {
    const scale = sceneScale(sides, room.boxW, room.boxH);
    return page(label, header, `<div class="grid">${sides.map((side) => gridPanel(request, side, scale, true)).join('')}</div>`, source);
  };
  return { room, pictureRows: Math.ceil(sides.length / 2), draw };
}

type ResultsScene = Extract<ResolvedScene, { kind: 'results' }>;

/** The runs a results table gives a column each, in the order it puts them (byRole). */
function resultsRuns(scene: ResultsScene): ReadItem[] {
  return byRole(scene.runs as ReadItem[], (item) => item);
}

/** A results table's head row, and a body row for each scenario name of its runs, in the order the runs give them. A run's cell holds each instance of the name it ran or did not run, each named by its instance id when there is more than one. */
function resultsTable(request: ShowcaseRequest, scene: ResultsScene): { head: string; rows: string[] } {
  const items = resultsRuns(scene);
  if (items.every(isCapture)) return captureResultsTable(request, items as ReadCapture[]);
  const columns = (items as ReadRun[]).map((item) => ({ item, evidence: item.evidence }));
  const names: string[] = [];
  for (const { evidence } of columns) for (const s of [...evidence.scenarios.map((x) => x.name), ...(evidence.notRun ?? []).map((x) => x.name)]) if (!names.includes(s)) names.push(s);
  const head = `<tr><th>Scenario</th>${columns.map(({ item, evidence }) => `<th>${roleTag(request, item)}<br><span class="mono">${esc(evidence.run.id)}</span> · ${runLine(evidence)}</th>`).join('')}</tr>`;
  const rows = names.map((name) => {
    const cells = columns.map(({ evidence }) => {
      const ran = evidence.scenarios.filter((x) => x.name === name);
      const missing = (evidence.notRun ?? []).filter((x) => x.name === name);
      if (!ran.length && !missing.length) return `<td>${tag('no result')}<span class="quiet">not in this run</span></td>`;
      const lines = [
        ...ran.map((s) => {
          const failed = s.steps.find((st) => st.status === 'failed');
          const check = failed ? checksOf(failed).find((c) => c.outcome === 'failed') : undefined;
          return { id: s.id as string | null, html: `${scenarioOutcome(s)}${failed ? `<span class="why-not">at ${q(failed.text)}${check ? `: ${esc(check.check)}` : ''}</span>` : ''}` };
        }),
        ...missing.map((m) => ({ id: m.id, html: `${tag('no result')}<span class="quiet">${esc(m.why)}</span>` })),
      ];
      if (lines.length === 1) return `<td>${lines[0].html}</td>`;
      return `<td>${lines.map((l) => `<div class="instance"><span class="quiet mono">${esc(l.id ?? 'no instance id')}</span>${l.html}</div>`).join('')}</td>`;
    });
    return `<tr><td>${esc(name)}</td>${cells.join('')}</tr>`;
  });
  return { head, rows };
}

/** A results table of captures: a head row naming each capture by its location, and a body row for each step, by its number and caption, in the order the captures give them. A cell holds the step's outcome, with the check that failed it or why nothing checked it. */
function captureResultsTable(request: ShowcaseRequest, columns: ReadCapture[]): { head: string; rows: string[] } {
  const label = (step: CaptureStep): string => `${step.step}. ${step.caption}`;
  const names: string[] = [];
  for (const item of columns) for (const step of item.evidence.steps) if (!names.includes(label(step))) names.push(label(step));
  const head = `<tr><th>Step</th>${columns.map((item) => `<th>${roleTag(request, item)}<br><span class="mono">${esc(entryLocation(item.entry))}</span> · ${captureLine(item.evidence)}</th>`).join('')}</tr>`;
  const rows = names.map((name) => {
    const cells = columns.map((item) => {
      const step = item.evidence.steps.find((s) => label(s) === name);
      if (!step) return `<td>${tag('no result')}<span class="quiet">not in this capture</span></td>`;
      const failed = step.checks.find((c) => c.outcome === 'failed' || c.outcome === 'error');
      const why = step.outcome === 'failed' ? `<span class="why-not">${esc(failed ? checkWords(failed) : step.reason)}</span>` : step.outcome === 'manual' ? `<span class="quiet">no machine check</span>` : '';
      return `<td>${tag(screenWord(step.outcome))}${why}</td>`;
    });
    return `<tr><td>${esc(name)}</td>${cells.join('')}</tr>`;
  });
  return { head, rows };
}

/** An item as a results table's notes and the closing card name it: a run by its id, a capture by its location. */
function itemName(item: ReadItem): string {
  return item.evidence.kind === 'capture' ? `capture ${entryLocation(item.entry)}` : `run ${item.evidence.run.id}`;
}

/** The lines under a results table, as HTML: its repeats, and the runs it sets aside. */
function resultsNotes(scene: ResultsScene): string[] {
  const notes: string[] = [];
  for (const revision of [...new Set(scene.repeats.map((r) => r.entry.revision))]) {
    const at = scene.repeats.filter((r) => r.entry.revision === revision);
    const lines = [...new Set(at.map((r) => itemLine((r as ReadItem).evidence)))];
    const each = lines.length > 1 ? lines.join('; ') : at.length > 1 ? `each ${lines[0]}` : lines[0];
    const what = at[0].entry.kind === 'capture' ? 'capture' : 'run';
    notes.push(`Repeated at the ${revision} revision: ${at.length} more ${what}${at.length > 1 ? 's' : ''}, ${each}.`);
  }
  for (const item of scene.excluded) {
    const read = item as ReadItem;
    notes.push(`Set aside: ${esc(itemName(read))}, the ${ROLE_WORDS[item.entry.role]}${item.entry.revision ? ` at the ${item.entry.revision} revision` : ''}, ${itemLine(read.evidence)}.${item.entry.note ? ` ${esc(item.entry.note)}` : ''}`);
  }
  return notes;
}

/** A page of a results table: its head and `rows`, then `notes`, each as HTML. `part` names the page of a table that spans more than one, and such a page holding only notes has no table. */
function resultsPage(request: ShowcaseRequest, scene: ResultsScene, head: string, rows: string[], notes: string[], part: string): string {
  const cols = `<colgroup><col style="width:34%">${scene.runs.map(() => '<col>').join('')}</colgroup>`;
  const table = rows.length || !part ? `<table>${cols}<thead>${head}</thead><tbody>${rows.join('')}</tbody></table>` : '';
  const lines = notes.length ? `<div class="notes">${notes.map((t) => `<div>${t}</div>`).join('')}</div>` : '';
  const whole = resultsRuns(scene).every(isCapture) ? 'Every step of the captures' : 'The whole run';
  return page(`${whole}, so the highlights keep their meaning${part}`, comparison(request, resultsRuns(scene)), table + lines, sourceLine([...resultsRuns(scene), ...(scene.repeats as ReadItem[]), ...(scene.excluded as ReadItem[])]));
}

/** Runs in the page: how many of its table's body rows, counted from the first, end inside the scene's area above the line that says whose outcomes it shows. */
function rowsInside(): number {
  const main = document.querySelector('main') as HTMLElement;
  const source = document.querySelector('footer.source');
  const below = source ? source.getBoundingClientRect().height + (parseFloat(getComputedStyle(main).rowGap) || 0) : 0;
  const bottom = main.getBoundingClientRect().top + main.clientHeight - below;
  let n = 0;
  for (const row of document.querySelectorAll('tbody tr')) {
    if (row.getBoundingClientRect().bottom > bottom) break;
    n++;
  }
  return n;
}

/**
 * The pages of a results table, each as full as the scene's area allows, the notes on the
 * last. The table lays out its columns by fixed widths, so a row is as tall on its own page
 * as in the whole table, and each page holds the rows the whole table showed inside the area.
 */
async function resultsDocuments(page: Page, request: ShowcaseRequest, scene: ResultsScene): Promise<string[]> {
  const { head, rows } = resultsTable(request, scene);
  const notes = resultsNotes(scene);
  const parts: { rows: string[]; notes: string[] }[] = [];
  let rest = rows;
  for (;;) {
    await page.setContent(resultsPage(request, scene, head, rest, notes, ''));
    if (!rest.length || (await page.evaluate(inside))) {
      parts.push({ rows: rest, notes });
      break;
    }
    const n = Math.max(1, await page.evaluate(rowsInside));
    parts.push({ rows: rest.slice(0, n), notes: [] });
    rest = rest.slice(n);
    if (!rest.length && !notes.length) break;
  }
  return parts.map((p, i) => resultsPage(request, scene, head, p.rows, p.notes, parts.length > 1 ? ` · ${i + 1} of ${parts.length}` : ''));
}

/** Runs in the page: how far its content runs past the scene's area, and the height of its tallest picture. */
function overrun(): { over: number; tallest: number } {
  const box = document.querySelector('main') ?? document.body;
  const heights = [...document.querySelectorAll('.shot')].map((shot) => shot.getBoundingClientRect().height);
  return { over: box.scrollHeight - box.clientHeight, tallest: Math.max(0, ...heights) };
}

/**
 * Draw `panels` with its pictures in the room its layout gives them, which rests on estimates
 * of the text around them, and while the page runs past the scene's area, draw it again with
 * its pictures shorter by as much, split over the rows of pictures it stacks, at most three
 * times. No picture's box is made shorter than MIN_BOX, so a scene that runs over even then is
 * left for `still` to refuse.
 */
async function fitted(page: Page, panels: Panels): Promise<string> {
  let html = panels.draw(panels.room);
  for (let tries = 0; tries < 3; tries++) {
    await page.setContent(html, { waitUntil: 'load' });
    const { over, tallest } = await page.evaluate(overrun);
    const boxH = Math.floor(tallest) - Math.ceil(over / panels.pictureRows);
    if (over <= 0 || boxH < MIN_BOX) break;
    html = panels.draw({ ...panels.room, boxH });
  }
  return html;
}

/**
 * The documents scene `scene` is drawn from, one for each still: one for most scenes, and
 * as many as a results table needs to show every row. `page` lays a results table out, and
 * fits a scene's pictures to the room its text leaves them.
 */
export async function sceneDocuments(page: Page, resolution: Resolution, scene: ResolvedScene): Promise<string[]> {
  const { request } = resolution;
  switch (scene.kind) {
    case 'change':
      return [changeScene(request, scene === resolution.scenes[0])];
    case 'compare':
      return [await fitted(page, compareScene(request, scene))];
    case 'evidence':
      return [await fitted(page, evidenceScene(request, scene))];
    case 'results':
      return resultsDocuments(page, request, scene);
  }
}

/** An item no scene shows, as the closing card names it: its role and run, and the request's reason for setting it aside. */
function setAsideLine(item: ResolvedItem): string {
  const { role, revision, note } = item.entry;
  const what = `The ${ROLE_WORDS[role]}${revision ? ` at the ${revision} revision` : ''}`;
  if (item.evidence === null) return `${what}: ${note}`;
  if (item.evidence.kind === 'capture') return `${what}, ${captureSummary(item.evidence)}: ${note}`;
  const { run, scenarios, standIn } = item.evidence;
  return `${what}, run ${run.outcome} · ${run.counts.passed ?? 0} of ${scenarios.length} scenario${scenarios.length === 1 ? '' : 's'} passed${standIn ? ` (${standIn.tag})` : ''}: ${note}`;
}

/** What the closing card lists, in sections: the request's limits, the evidence it looked for and did not find, and the items no scene shows. Empty when there is nothing to list, and then there is no closing card. */
export function closingSections(resolution: Resolution): { title: string; items: string[] }[] {
  const { request } = resolution;
  return [
    { title: 'limits — what the evidence cannot show', items: request.limits },
    { title: 'looked for and not found', items: request.absent.map((a) => `${a.note}${a.location ? ` (looked in ${a.location})` : ''}`) },
    { title: 'set aside', items: resolution.setAside.map(setAsideLine) },
  ].filter((section) => section.items.length);
}

function closingInner(sections: { title: string; items: string[] }[]): string {
  const count = sections.reduce((n, section) => n + section.items.length, 0);
  return sections
    .map(
      ({ title, items }) =>
        `<div style="color:${ACCENT};font-size:14px;letter-spacing:0.14em;text-transform:uppercase;font-weight:700;">${esc(title)}</div>` +
        `<ul style="margin:0;padding:0;list-style:none;display:flex;flex-direction:column;gap:14px;font-size:${count > 6 ? 19 : 22}px;line-height:1.4;max-width:72ch;">` +
        items.map((s) => `<li style="display:flex;gap:14px;"><span style="color:${ACCENT};">·</span><span>${esc(s)}</span></li>`).join('') +
        `</ul>`,
    )
    .join('');
}

// The account: every item shown, with its maker, revision, outcomes and the location of its
// full results, as the evidence recorded them.

function revisionFacts(request: ShowcaseRequest, item: ReadItem): { revision: string | null; revisionKnownFrom: string } {
  if (item.entry.revision === null) return { revision: null, revisionKnownFrom: `the request names it evidence of no revision of the change: a ${ROLE_WORDS[item.entry.role]}` };
  const stated = item.evidence.revision.recorded === null ? `this request states the ${item.entry.revision} revision` : `it is the ${item.entry.revision} revision this request states`;
  return { revision: request.change[item.entry.revision].revision, revisionKnownFrom: `${item.evidence.revision.knownFrom}, and ${stated}` };
}

/**
 * The path from the account's directory, `accountDir`, to `target`, which is how the account
 * names each file and directory it points to. `accountDir` must be a real path, since a `..`
 * out of a directory reached through a symbolic link, such as /tmp on macOS, climbs out of
 * the link's target. `target` is taken as its real path where it exists, so that the path
 * between two places under one such link stays short.
 */
function fromAccount(accountDir: string, target: string): string {
  return path.relative(accountDir, existsSync(target) ? realpathSync(target) : target) || '.';
}

function fullResults(item: ReadItem, accountDir: string): string[] {
  return item.evidence.fullResults.map((f) => fromAccount(accountDir, path.resolve(f)));
}

/** The facts of an item every entry of the account that names it carries, by its kind. */
function runFacts(request: ShowcaseRequest, item: ReadItem) {
  if (isCapture(item)) {
    const { maker, madeWith, script, surface, reach, run, revision } = item.evidence;
    return {
      kind: 'capture' as const,
      evidence: item.entry.id,
      role: ROLE_WORDS[item.entry.role],
      ...revisionFacts(request, item),
      recordedCommit: revision.recorded,
      tool: maker,
      madeWith,
      script,
      surface,
      reach,
      captureOutcome: run.outcome,
      stepCounts: run.counts,
    };
  }
  const { maker, run, ranIn } = item.evidence;
  return {
    kind: 'validation-run' as const,
    evidence: item.entry.id,
    role: ROLE_WORDS[item.entry.role],
    ...revisionFacts(request, item),
    tool: maker,
    run: run.id,
    runOutcome: run.outcome,
    runCounts: run.counts,
    browser: run.browser,
    ranIn,
  };
}

/** A capture's step as the account lists it, with its checks when `withChecks`. */
function captureStepEntry(step: CaptureStep, withChecks: boolean) {
  return { step: step.step, caption: step.caption, outcome: step.outcome, ...(withChecks ? { reason: step.reason, checks: step.checks } : {}) };
}

function sideEntry(request: ShowcaseRequest, side: ResolvedSide, accountDir: string) {
  if (side.kind === 'capture') {
    return {
      ...runFacts(request, side.item),
      steps: shownCaptureSteps(side).map((s) => captureStepEntry(s, true)),
      picture: side.picture?.step.recordedFile ?? null,
      note: side.side.note,
      fullResults: fullResults(side.item, accountDir),
    };
  }
  return {
    ...runFacts(request, side.item),
    scenario: side.scenario.name,
    scenarioOutcome: side.scenario.outcome,
    session: side.scenario.session,
    steps: shownSteps(side).map((s) => ({ text: s.text, status: s.status, checks: checksOf(s).map((c) => ({ check: c.check, outcome: c.outcome, actual: c.actual })) })),
    recorded: side.recorded,
    picture: side.picture?.ref.path ?? null,
    pictureLabel: side.picture?.ref.label ?? null,
    note: side.side.note,
    fullResults: fullResults(side.item, accountDir),
  };
}

function itemEntry(request: ShowcaseRequest, item: ReadItem, accountDir: string) {
  if (isCapture(item)) {
    return {
      ...runFacts(request, item),
      location: fromAccount(accountDir, item.dir),
      title: item.evidence.title,
      note: item.entry.note,
      steps: item.evidence.steps.map((s) => captureStepEntry(s, false)),
      fullResults: fullResults(item, accountDir),
    };
  }
  const { run, scenarios, notRun } = item.evidence;
  return {
    ...runFacts(request, item),
    location: fromAccount(accountDir, item.dir),
    createdAt: run.createdAt,
    corpusHash: run.corpusHash,
    note: item.entry.note,
    scenarios: scenarios.map((s) => ({ scenario: s.name, id: s.id, outcome: s.outcome, session: s.session })),
    notRun,
    fullResults: fullResults(item, accountDir),
  };
}

function sceneEntry(request: ShowcaseRequest, scene: ResolvedScene, accountDir: string) {
  switch (scene.kind) {
    case 'change':
      return {};
    case 'compare':
      return {
        definitions:
          scene.definitions === 'corpus-hash'
            ? "the two runs' corpus hashes are equal"
            : scene.definitions === 'step-texts-and-files'
              ? "the two runs' corpus hashes are not equal or not both recorded; they recorded the same step texts and definition files for the scenario, and the definitions' contents were not compared"
              : scene.definitions === 'script-digest'
                ? "the two captures' records give one script's SHA-256"
                : null,
        items: (['base', 'proposed'] as const).map((which) => {
          const side = scene[which];
          return isAbsentSide(side) ? { side: which, absent: side.absent } : { side: which, ...sideEntry(request, side, accountDir) };
        }),
      };
    case 'evidence':
      return { items: evidenceSides(scene).map((side) => sideEntry(request, side, accountDir)) };
    case 'results':
      return {
        runs: resultsRuns(scene).map((item) => ({ ...runFacts(request, item), fullResults: fullResults(item, accountDir) })),
        repeats: (scene.repeats as ReadItem[]).map((item) => ({ ...runFacts(request, item), fullResults: fullResults(item, accountDir) })),
        excluded: (scene.excluded as ReadItem[]).map((item) => ({ ...runFacts(request, item), reason: item.entry.note, fullResults: fullResults(item, accountDir) })),
      };
  }
}

/**
 * Each file in `outDir` that a showcase removes before it writes its own, so that the directory
 * never holds an earlier showcase's outputs beside this one's, even when this one fails: the
 * stills, the account and the video an earlier showcase left. A showcase writes no record beside
 * its video, its stills' directory or a still, so it also removes each record an earlier capture
 * left there, which would describe what that output held before: a text record
 * (capture-text.ts), and the record of each step beside a directory of screenshots
 * (step-record.ts). A still it writes takes a name the pattern here matches (numberedFileName),
 * so no write lands on a file this list leaves out.
 */
function replacedOutputs(outDir: string): string[] {
  const scenes = path.join(outDir, SCENES_DIR);
  const video = path.join(outDir, VIDEO);
  const stills = existsSync(scenes) ? readdirSync(scenes).filter((name) => /^\d+-[a-z0-9-]*\.png(\.text\.json)?$/.test(name)).map((name) => path.join(scenes, name)) : [];
  return [textRecordPath(video), textRecordPath(scenes), stepRecordPath(scenes), ...stills, path.join(outDir, ACCOUNT), video].filter((file) => lstatSync(file, { throwIfNoEntry: false }));
}

/** Remove each of `outDir`'s replaced outputs, a link there and not what it leads to. Throws when one cannot be removed. */
function clearOutputs(outDir: string): void {
  for (const file of replacedOutputs(outDir)) rmSync(file, { force: true });
}

/** Each file `evidence` holds that a showcase reads or names: its pictures and its full results. */
function evidenceFiles(evidence: ItemEvidence): string[] {
  const pictures = evidence.kind === 'capture' ? evidence.steps.map((s) => s.file) : evidence.scenarios.flatMap((s) => picturesOf(s.steps).map((p) => p.ref.file));
  return [...pictures, ...evidence.fullResults].filter((file): file is string => file !== null);
}

/**
 * Throw, before anything in `outDir` is touched, when a file the request's evidence holds is one
 * of the outputs a showcase there replaces, by whatever path leads to it, such as a capture saved
 * into the output's stills' directory, a link to it or a second name of the same file.
 */
function refuseEvidenceAmongOutputs(resolution: Resolution, outDir: string): void {
  const identity = (file: string): string | null => {
    const stat = statSync(file, { bigint: true, throwIfNoEntry: false });
    return stat ? `${stat.dev}:${stat.ino}` : null;
  };
  const outputs = new Map<string, string>();
  for (const file of replacedOutputs(outDir)) {
    const id = identity(file);
    if (id) outputs.set(id, file);
  }
  if (!outputs.size) return;
  for (const item of resolution.items.values()) {
    if (!item.evidence) continue;
    for (const file of evidenceFiles(item.evidence)) {
      const output = outputs.get(identity(file) ?? '');
      if (output) throw new Error(`showcase: evidence "${item.entry.id}" holds ${file}, which is ${output}, an output a showcase in ${outDir} replaces, so nothing was drawn; give -o a directory apart from the evidence`);
    }
  }
}

/** Runs in the page: whether everything it holds lies inside the still, in a scene's area above the caption bar or on a card. It measures main alone, so no box inside main but a picture's crop hides what overflows it. */
function inside(): boolean {
  const box = document.querySelector('main') ?? document.body;
  return box.scrollHeight <= box.clientHeight && box.scrollWidth <= box.clientWidth;
}

/** Draw `html` as `what` and save it as `file`. Throws when it holds more than the still shows, so that nothing is saved with part of it cut off. */
async function still(page: Page, html: string, file: string, what: string, caption: { idx: number; total: number; text: string } | null): Promise<void> {
  await page.setContent(html, { waitUntil: 'load' });
  if (!(await page.evaluate(inside))) throw new Error(`showcase: ${what} holds more than its still shows, so part of it would be cut off; make it hold less`);
  if (caption) await showCaption(page, caption.idx, caption.total, caption.text, false);
  await untilDrawn(page);
  await page.screenshot({ path: file });
}

/**
 * Make the showcase `opts.requestPath` asks for into `opts.outDir`: the stills of each scene,
 * account.json and, unless `opts.stills`, showcase.mp4. Throws before drawing anything when
 * the request does not parse, when request lint finds an error or when the evidence holds an
 * output the showcase replaces, and when a scene, the cover or the closing card holds more than
 * its still shows or an output cannot be saved. It saves whatever outcomes the evidence holds.
 */
export async function makeShowcase(opts: ShowcaseOptions): Promise<ShowcaseResult> {
  const log = opts.log ?? ((m: string) => console.log(m));
  const resolution = lintRequest(opts.requestPath);
  const errors = resolution.findings.filter((f) => f.severity === 'error');
  if (errors.length) {
    throw new Error(`showcase: request lint found ${errors.length} error(s), so nothing was drawn:\n${errors.map((f) => `  ✖ ${f.step === null ? 'request' : `scene ${f.step}`}: ${f.message}`).join('\n')}`);
  }
  if (!opts.stills) requireFfmpeg();
  const { request } = resolution;
  const scenes = resolution.scenes as ResolvedScene[];
  const outDir = path.resolve(opts.outDir);
  refuseEvidenceAmongOutputs(resolution, outDir);
  mkdirSync(path.join(outDir, SCENES_DIR), { recursive: true });
  clearOutputs(outDir);

  const closing = closingSections(resolution);
  const cover = scenes[0]?.kind !== 'change';
  const total = scenes.length + (cover ? 1 : 0) + (closing.length ? 1 : 0);
  // Each still's name, in the order the video shows them; a scene's further pages share its number.
  const names: string[] = [];
  const sceneStills: string[][] = [];
  const frames: Frame[] = [];

  const browser = await launchChromium();
  try {
    const page = await browser.newPage({ viewport: VIEWPORT });
    const draw = async (html: string, name: string, what: string, caption: Parameters<typeof still>[4], frame: Omit<Frame, 'file'>): Promise<void> => {
      await still(page, html, path.join(outDir, SCENES_DIR, name), what, caption);
      names.push(name);
      frames.push({ file: name, ...frame });
    };
    if (cover) {
      const meta = `base ${short(request.change.base.revision)} → proposed ${short(request.change.proposed.revision)} · ${scenes.length} scene${scenes.length === 1 ? '' : 's'} from recorded evidence`;
      await draw(cardDocument(coverInnerHtml(BRAND, request.change.title, request.label ?? '', meta)), numberedFileName(0, total, 'cover'), 'the cover', null, { narration: request.change.title, duration: request.hold.cover ?? COVER_HOLD, observation: null });
    }
    for (const [i, scene] of scenes.entries()) {
      const first = numberedFileName(i + 1, total, scene.scene.caption);
      const stills = (await sceneDocuments(page, resolution, scene)).map((html, p) => ({ html, name: p === 0 ? first : first.replace(/\.png$/, `-${p + 1}.png`) }));
      for (const [p, { html, name }] of stills.entries()) {
        const narration = p === 0 ? (scene.scene.narration ?? scene.scene.caption) : '';
        await draw(html, name, `scene ${i + 1}`, { idx: i + 1, total: scenes.length, text: scene.scene.caption }, { narration, duration: scene.scene.hold ?? SCENE_HOLD, observation: null });
      }
      sceneStills.push(stills.map((s) => s.name));
    }
    if (closing.length) {
      const items = closing.reduce((n, section) => n + section.items.length, 0);
      await draw(cardDocument(closingInner(closing)), numberedFileName(scenes.length + 1, total, 'limits'), 'the closing card', null, { narration: 'What the evidence cannot show', duration: request.hold.limits ?? Math.min(14, Math.max(6, items * 2.5)), observation: null });
    }
  } finally {
    await browser.close();
  }

  const accountDir = realpathSync(outDir);
  const account = {
    showcase: 1,
    madeBy: `sprintshow ${version()}`,
    label: request.label,
    change: request.change,
    scenes: scenes.map((scene, i) => ({ scene: i + 1, kind: scene.kind, caption: scene.scene.caption, narration: scene.scene.narration, stills: sceneStills[i].map((n) => `${SCENES_DIR}/${n}`), ...sceneEntry(request, scene, accountDir) })),
    evidence: ([...resolution.items.values()] as ReadItem[]).map((item) => itemEntry(request, item, accountDir)),
    setAside: resolution.setAside.map((item) => (item.entry.kind === 'capture' ? { evidence: item.entry.id, capture: entryLocation(item.entry), reason: item.entry.note } : { evidence: item.entry.id, run: item.evidence?.kind === 'validation-run' ? item.evidence.run.id : null, reason: item.entry.note })),
    absent: request.absent.map((a) => ({ ...a, location: a.location === null ? null : fromAccount(accountDir, path.resolve(resolution.dir, a.location)) })),
    limits: request.limits,
    outcomesNotShown: resolution.notShown,
  };
  const accountPath = path.join(outDir, ACCOUNT);
  writeFileSync(accountPath, JSON.stringify(account, null, 2) + '\n');
  const stills = names.map((n) => path.join(outDir, SCENES_DIR, n));
  const warnings = resolution.findings.filter((f) => f.severity === 'warn').map((f) => `${f.step === null ? 'request' : `scene ${f.step}`}: ${f.message}`);
  log(`showcase: ${stills.length} stills and the account → ${path.relative(process.cwd(), outDir) || '.'}`);
  if (opts.stills) return { stills, account: accountPath, video: null, narrated: false, warnings };

  const work = mkdtempSync(path.join(tmpdir(), 'sprintshow-showcase-'));
  try {
    for (const n of names) copyFileSync(path.join(outDir, SCENES_DIR, n), path.join(work, n));
    const manifest: Manifest = { title: request.change.title, frames };
    writeFileSync(path.join(work, 'manifest.json'), JSON.stringify(manifest, null, 2));
    const video = path.join(outDir, VIDEO);
    const result = await encodeVideo({ capturesDir: work, outputPath: video, noNarrate: opts.noNarrate, log });
    return { stills, account: accountPath, video: result.outputPath, narrated: result.narrated, warnings };
  } finally {
    rmSync(work, { recursive: true, force: true });
  }
}
