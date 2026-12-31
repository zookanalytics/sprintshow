// The still-frame ("proof") driver: one screenshot per step, each with its caption
// burned in and its `_Prove:_` assertion checked against the live DOM. This is the
// agent-proof path — deterministic, fast, and the shape an agent produces when it drives
// the browser itself and hands frames to `assemble`.
//
// It accepts a ready page (the Playwright seed-test bootstrap: the caller authenticates
// or arms the app, then hands the page in), so it owns neither the browser nor the
// server — the caller does. A terminal script needs neither: the driver opens the
// engine's terminal in the page, and ends its shell once the steps are done.
//
// The driver sets the page's viewport to the one the script starts at. The rest of a
// device the script names, its scale factor, user agent and touch, belongs to the page's
// context, which the caller makes with contextOptions (browser.ts), as runDemo does.
//
// Given a screenshot directory, it also saves a PNG of the state each step leaves
// (screenshot.ts), before it draws the step's caption, and the record of each step beside
// the directory (step-record.ts).
//
// For a terminal script, it writes the text the video shows beside it (capture-text.ts):
// the text of its cover, of each step's frame, the caption and the terminal's window,
// and of its closing card. The shell's output is held back from the page from a step's
// screenshot to its frame, so the frame's text is what the frame shows.

import { mkdirSync, mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import path from 'node:path';
import type { Page } from 'playwright';

import { outputSlug, type Demo, type DemoStep, type ViewportSize } from './demo-script.ts';
import { loadDemo } from './script-file.ts';
import { encodeVideo, type Frame, type Manifest } from './assemble.ts';
import { runStep, openSurface, contextOptions, videoFrame, type Surface } from './browser.ts';
import { showCaption, removeCaption, coverInnerHtml, scrutinyInnerHtml, cardDocument, CAPTION_BAR } from './overlay.ts';
import { captureOf, driverReach, stepFileName, stepScreenshots, withOutputHeld, type StepScreenshots } from './screenshot.ts';
import { shownLines } from './terminal.ts';
import { dropTextRecord, laidOutLines, saveTextBeside, videoText } from './capture-text.ts';
import type { Reach } from './server.ts';

const BRAND = 'sprintshow · proof';

/** Where a video capture makes its working directory: `.captures` in `captureRoot`, the working directory by default. */
export function capturesRoot(captureRoot?: string): string {
  return path.join(captureRoot ?? process.cwd(), '.captures');
}

/** The `.gitignore` in `.captures`: one rule, which ignores everything there, itself included. */
const IGNORE_ALL = "# Created by sprintshow, which keeps each video capture's working directory here.\n*\n";

/** What makeCapturesDir adds to a video's name to name a run's working directory: the time the run starts, and six random characters. */
const RUN_SUFFIX = /-\d+-[A-Za-z0-9]{6}$/;

/**
 * Make the working directory of one run of the video `outputPath` names, in
 * `capturesRoot(captureRoot)`, and return its path. It is named for the video, the time
 * the run starts and six random characters, and made at once under a name no other
 * directory there has, so it is the run's own even beside a run of the same video that
 * starts in the same millisecond. A `.captures` with no `.gitignore` is first given one
 * that ignores everything in it, so a git checkout the run works in shows none of it.
 */
export function makeCapturesDir(outputPath: string, captureRoot?: string): string {
  const root = capturesRoot(captureRoot);
  mkdirSync(root, { recursive: true });
  try {
    writeFileSync(path.join(root, '.gitignore'), IGNORE_ALL, { flag: 'wx' });
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code !== 'EEXIST') throw e;
  }
  const slug = outputSlug(path.basename(outputPath, path.extname(outputPath)));
  return mkdtempSync(path.join(root, `${slug}-${Date.now()}-`));
}

/** The name of the video whose run a working directory holds: the directory's name, less what makeCapturesDir adds to the video's. */
export function capturedVideoName(capturesDir: string): string {
  return path.basename(path.resolve(capturesDir)).replace(RUN_SUFFIX, '');
}

export interface CaptureProofOptions {
  /** A ready page — already authenticated / on the right origin if the demo needs it. */
  page: Page;
  /** Origin a page script's start path is joined onto. A terminal script needs none. */
  baseUrl?: string;
  /** The directory a terminal script's shell starts in (default: the working directory). */
  cwd?: string;
  /**
   * For an iOS app script, the loopback ports of the servers the driver starts to drive the
   * app, Appium's, WebDriverAgent's and its stream of the screen's frames, one for each in
   * that order (iosPorts). Each listens on a free port the system assigns unless this
   * names them. A page or terminal script's driver starts no server, and reads none.
   */
  port?: number | readonly number[];
  /** The path of the demo script's file, or the parsed demo, such as `parseDemoScript` makes of a script's markdown. */
  demo: Demo | string;
  /** Final mp4 path. */
  outputPath: string;
  noNarrate?: boolean;
  musicPath?: string | null;
  /** Keep the `.captures/<run>/` frames + manifest.json + issues.json on a clean pass. */
  keep?: boolean;
  /** Where the `.captures/<run>/` working dir is created (default: cwd). */
  captureRoot?: string;
  /** Also save a PNG of the state each step leaves into this directory, a new or empty one (stepScreenshots), with the record of each step beside it. */
  screenshotDir?: string;
  /** How the run reached the app or shell, for the record of each step beside `screenshotDir` (CaptureScreenshotsOptions.reach). */
  reach?: Reach;
  log?: (m: string) => void;
}

export interface CaptureResult {
  outputPath: string;
  narrated: boolean;
  music: boolean;
  /** Steps whose proof failed. Non-zero means the demo showed a broken behaviour. */
  failures: number;
  /** The working dir, if it was kept (a failed run, or `keep`); otherwise null. */
  capturesDir: string | null;
  /** Each step's screenshot, in step order, for a capture given a screenshot directory; otherwise none. */
  screenshots: string[];
}

interface StepResult {
  frame: Frame;
  issue: { severity: 'error'; step: number; description: string; screenshot: string } | null;
  /** The lines the frame shows, top to bottom, for a terminal script's; otherwise none. */
  lines: string[];
}

/** Save what `page` shows now, the whole viewport, as the frame `file` in `capturesDir`. Throws when one capture cannot hold it whole (captureOf). */
async function saveFrame(page: Page, capturesDir: string, file: string): Promise<void> {
  await (await captureOf(page, 'viewport', 'a viewport')).save({ path: path.join(capturesDir, file) });
}

async function proofStep(page: Page, base: string, step: DemoStep, total: number, capturesDir: string, surface: Surface, shots: StepScreenshots | null, log: (m: string) => void): Promise<StepResult> {
  const proof = await runStep(page, base, step, total, false, log);
  const { proved, manual, reason } = proof;
  await surface.settle();

  const file = stepFileName(step, total);
  const lines = await withOutputHeld(surface, async () => {
    await shots?.take(page, surface, step, proof);
    await showCaption(page, step.index, total, step.narration, !proved);
    const shown = surface.shell ? [...(await shownLines(page)), ...(await laidOutLines(page, CAPTION_BAR))] : [];
    await saveFrame(page, capturesDir, file);
    await removeCaption(page);
    return shown;
  });

  const frame: Frame = {
    file,
    narration: step.narration,
    duration: 3.5,
    observation: proved ? (manual ? 'manual proof (no machine assertion)' : null) : reason,
    proof: proved ? 'passed' : 'failed',
    severity: proved ? null : 'error',
  };
  const issue = proved ? null : { severity: 'error' as const, step: step.index, description: `${step.prove?.prose ?? step.narration} — ${reason}`, screenshot: file };
  return { frame, issue, lines };
}

/** A dark cover card matching the theme, screenshotted as the opening frame. */
async function captureCover(page: Page, demo: Demo, capturesDir: string): Promise<Frame> {
  const meta = `${demo.steps.length} proof steps`;
  await page.setContent(cardDocument(coverInnerHtml(BRAND, demo.title, demo.description, meta)));
  await page.waitForTimeout(150);
  const file = '00-cover.png';
  await saveFrame(page, capturesDir, file);
  return { file, narration: demo.title, duration: 5, observation: null, proof: 'passed', severity: null };
}

/** A closing card listing the script's `## Scrutiny` items — what a viewer should check critically. */
async function captureScrutiny(page: Page, items: string[], capturesDir: string): Promise<Frame> {
  await page.setContent(cardDocument(scrutinyInnerHtml(items)));
  await page.waitForTimeout(150);
  const file = '99-scrutiny.png';
  await saveFrame(page, capturesDir, file);
  const duration = Math.min(14, Math.max(6, items.length * 2.5));
  return { file, narration: 'What to check critically', duration, observation: null, proof: 'passed', severity: null };
}

/**
 * Drive `demo` against `page` in still-frame mode and assemble the MP4. Screenshots the
 * steps on the app first, then the cover and scrutiny cards, so the manifest order is
 * cover → steps → scrutiny. Each frame is the whole viewport, and one that a capture at
 * the page's scale cannot hold whole is refused (captureOf). A capture that throws keeps
 * none of the step screenshots it saved.
 */
export async function captureProof(opts: CaptureProofOptions): Promise<CaptureResult> {
  const log = opts.log ?? ((m: string) => console.log(m));
  const demo = loadDemo(opts.demo);
  // Read before anything is written: a device the registry does not hold throws here.
  const start = contextOptions(demo).viewport as ViewportSize;
  const frameSize = videoFrame(demo);
  // Read before a terminal script's shell starts, which can write into its checkout.
  const shots = opts.screenshotDir ? stepScreenshots(demo, opts.screenshotDir, log, await driverReach(demo, opts), [opts.outputPath, capturesRoot(opts.captureRoot)]) : null;
  try {
    return await proofVideo(opts, demo, start, frameSize, shots, log);
  } catch (e) {
    shots?.discard();
    throw e;
  }
}

async function proofVideo(opts: CaptureProofOptions, demo: Demo, start: ViewportSize, frameSize: ViewportSize, shots: StepScreenshots | null, log: (m: string) => void): Promise<CaptureResult> {
  const { page, baseUrl } = opts;

  const capturesDir = makeCapturesDir(opts.outputPath, opts.captureRoot);
  mkdirSync(path.dirname(path.resolve(opts.outputPath)), { recursive: true });

  await page.setViewportSize(start).catch(() => {});
  const surface = await openSurface(page, demo, { baseUrl, cwd: opts.cwd, port: opts.port, backdrop: true, log });
  const { shell } = surface;

  const frames: Frame[] = [];
  const issues: NonNullable<StepResult['issue']>[] = [];
  const stepLines: string[] = [];
  try {
    for (const step of demo.steps) {
      const { frame, issue, lines } = await proofStep(page, baseUrl ?? '', step, demo.steps.length, capturesDir, surface, shots, log);
      frames.push(frame);
      if (issue) issues.push(issue);
      stepLines.push(...lines);
    }
  } finally {
    // The cards below replace the page, so the surface is done once the steps are.
    await surface.close();
  }
  const failures = issues.length;

  // The cards fill the frame, which a script that resizes is wider or taller than at some steps.
  await page.setViewportSize(frameSize).catch(() => {});
  // A card's text is read while the page still shows it, once its frame is saved.
  const cover = await captureCover(page, demo, capturesDir);
  const coverLines = shell ? await laidOutLines(page, 'body') : [];
  const scrutinyFrame = demo.scrutiny.length ? await captureScrutiny(page, demo.scrutiny, capturesDir) : null;
  const scrutinyLines = shell && scrutinyFrame ? await laidOutLines(page, 'body') : [];
  const manifest: Manifest = {
    title: demo.title,
    frames: [cover, ...frames, ...(scrutinyFrame ? [scrutinyFrame] : [])],
    ...(demo.scrutiny.length ? { scrutiny: demo.scrutiny } : {}),
  };
  writeFileSync(path.join(capturesDir, 'manifest.json'), JSON.stringify(manifest, null, 2));
  writeFileSync(path.join(capturesDir, 'issues.json'), JSON.stringify(issues, null, 2));

  // Before the video exists, so a run whose screenshots' records cannot be written, or whose
  // video's earlier record cannot be removed, saves nothing.
  shots?.saveRecords();
  if (!shell) {
    try {
      dropTextRecord(opts.outputPath);
    } catch (e) {
      throw new Error(`proof: could not remove the text record an earlier capture left beside ${path.basename(opts.outputPath)}: ${(e as Error).message.split('\n')[0]}`);
    }
  }
  const result = await encodeVideo({ capturesDir, outputPath: opts.outputPath, noNarrate: opts.noNarrate, musicPath: opts.musicPath, log });
  if (shell) {
    const text = videoText([...coverLines, ...stepLines, ...scrutinyLines]);
    let record: string;
    try {
      record = saveTextBeside(result.outputPath, shell, text);
    } catch (e) {
      throw new Error(`proof: could not write the text ${path.basename(result.outputPath)} shows beside it: ${(e as Error).message.split('\n')[0]}`);
    }
    log(`proof: the text it shows and its shell's command → ${path.basename(record)}`);
  }

  // A failed run keeps its working dir so issues.json + the proof frames are inspectable;
  // a clean pass cleans up unless asked to keep.
  const keep = opts.keep || failures > 0;
  if (!keep) rmSync(capturesDir, { recursive: true, force: true });

  return { outputPath: result.outputPath, narrated: result.narrated, music: result.music, failures, capturesDir: keep ? capturesDir : null, screenshots: shots ? [...shots.saved] : [] };
}
