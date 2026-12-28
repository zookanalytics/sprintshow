// The record of each step beside a run's screenshots. A run given a directory for its
// screenshots writes beside it, at the directory's path with `.steps.json` added, the
// record of what each PNG shows: its step, how the step came out and what each of the
// step's checks found, the script that ran and the sprintshow and browser that made the
// PNGs, and how the run reached its app or shell (Reach, server.ts). A later reader, such
// as a showcase of a change that pairs the captures of its two revisions, takes each
// outcome and each revision from it, without running the app again.
//
// It is written with the text record of a terminal script's screenshots (capture-text.ts),
// once every screenshot is saved, and lives and goes with them (stepScreenshots,
// screenshot.ts): a run that ends saving nothing leaves none, and a run removes the one an
// earlier run left beside a directory of the same name before it saves any PNG, since that
// record would describe other PNGs.
//
// A step with no machine check is `manual`, never `passed`: nothing checked it against
// the app. The record holds no command line, no absolute path and no more of a web app's
// address than its origin, since a capture's record goes wherever its PNGs are published:
// a `--serve` command can carry a credential, a path names the host's directories, and a
// URL can carry a user, a password or a token.

import { createRequire } from 'node:module';
import { rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import type { Browser } from 'playwright';

import type { Demo, DemoStep, SurfaceKind } from './demo-script.ts';
import type { CheckOutcome, StepProof } from './browser.ts';
import type { Reach } from './server.ts';

/** How a step came out: its proof held, it failed, or it carries no machine check, so nothing checked it. */
export type StepOutcome = 'passed' | 'failed' | 'manual';

/** One step in the record. */
export interface StepEntry {
  /** The step's number, from 1. */
  step: number;
  /** The step's caption, as the script writes it. */
  caption: string;
  /** The step's PNG, by its path from the record's directory, such as `shots/01-the-board-boots-empty.png`. */
  file: string;
  outcome: StepOutcome;
  /** Why the step failed, as the run's log gives it, or '' for one that did not. */
  reason: string;
  /** The step's `_Prove:_` and `_Fail if:_` lines, in that order, for each it has: its words, less each code span and bold marker the line holds, its assertion as the script writes it, or null for a line that has none, and how it came out. */
  checks: { check: 'prove' | 'fail-if'; prose: string; assertion: string | null; outcome: CheckOutcome }[];
}

/** What made a capture's PNGs. */
export interface Maker {
  /** The package's name and version. */
  name: string;
  version: string;
  /** The browser that drew the PNGs, by Playwright's name for it and its build, or null when the device drew them, as an iOS app's do. */
  browser: { name: string; version: string } | null;
  /** The host's platform and processor architecture, as Node names them, such as `darwin` and `arm64`. */
  platform: string;
  arch: string;
}

/** The record beside a run's screenshots, as its JSON holds it. */
export interface StepRecord {
  /** The record's format: 1. A format that changes what a field means takes another number. */
  capture: 1;
  /** The demo's title. */
  title: string;
  /** The script's file, by its name, and the SHA-256 of the bytes the run parsed, or null for a demo its caller passed parsed. */
  script: { file: string; sha256: string } | null;
  surface: SurfaceKind;
  maker: Maker;
  /** How the run reached the app or shell its script drives. */
  reach: Reach;
  /** Each step, in order. */
  steps: StepEntry[];
  /** For a terminal script, the name of the record of the text each PNG shows, beside this one (capture-text.ts); otherwise null. */
  text: string | null;
}

/** Where the record of the screenshots in `dir` is written: beside it, at its path with `.steps.json` added. */
export function stepRecordPath(dir: string): string {
  return `${path.resolve(dir)}.steps.json`;
}

/** The record's entry for `step`, whose PNG is `file` among the screenshots in `dir`, and whose proof came to `proof`. */
export function stepEntry(dir: string, step: DemoStep, file: string, proof: StepProof): StepEntry {
  return {
    step: step.index,
    caption: step.narration,
    file: path.relative(path.dirname(stepRecordPath(dir)), path.resolve(file)),
    outcome: proof.manual ? 'manual' : proof.proved ? 'passed' : 'failed',
    reason: proof.reason,
    checks: proof.checks.map(({ check, outcome }) => {
      const line = check === 'prove' ? step.prove : step.failIf;
      // The dash that set the words off from the assertion goes with the assertion.
      return { check, prose: (line?.prose ?? '').replace(/\s*[—–]$/, ''), assertion: line?.assertion?.raw ?? null, outcome };
    }),
  };
}

/** What made a capture whose PNGs `browser` drew, or the device, given null. */
export function makerOf(browser: Browser | null): Maker {
  const { name, version } = createRequire(import.meta.url)('../package.json') as { name: string; version: string };
  return {
    name,
    version,
    browser: browser ? { name: browser.browserType().name(), version: browser.version() } : null,
    platform: process.platform,
    arch: process.arch,
  };
}

/** The record of a capture of `demo` on `surface`, which reached its app by `reach`, made by `maker`, with `steps`, and beside a text record named `text`, if any. */
export function stepRecord(demo: Demo, surface: SurfaceKind, maker: Maker, reach: Reach, steps: StepEntry[], text: string | null): StepRecord {
  return {
    capture: 1,
    title: demo.title,
    script: demo.source ? { file: path.basename(demo.source.path), sha256: demo.source.sha256 } : null,
    surface,
    maker,
    reach,
    steps,
    text,
  };
}

/** Write `record` beside the screenshots in `dir`, and return its path. */
export function writeStepRecord(dir: string, record: StepRecord): string {
  const file = stepRecordPath(dir);
  writeFileSync(file, `${JSON.stringify(record, null, 2)}\n`);
  return file;
}

/** Remove the record beside `dir`, a link there and not what it leads to. Throws when one is there and cannot be removed. */
export function dropStepRecord(dir: string): void {
  rmSync(stepRecordPath(dir), { force: true });
}
