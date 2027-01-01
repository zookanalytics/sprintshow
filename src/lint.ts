// The demo-script linter — the pre-flight that runs before a capture spends a browser
// and an encode. A script can parse and run yet capture nothing worth watching: pages
// shown without proving anything, a directive dropped for a typo, a caption too long to
// read. The linter reads a script exactly as the driver will and reports what the driver
// would silently do nothing about.
//
// PURE CORE, thin CLI — the same split as demo-script.ts: `lintDemo()` takes a parsed
// Demo plus an explicit environment snapshot and returns findings, so the rules are
// unit-tested (lint.test.ts) without a browser or a network.
//
// A script drives one surface, a page, a terminal or an iOS app, and the parser reads
// only that surface's directives and assertions. One written for another surface is
// dropped as prose, so the linter names the surface it belongs to. A directive whose verb
// is its own surface's is dropped only when its arguments do not parse, and the linter
// says so. A `press` reads its keys the same way on every surface, so a press in an iOS
// app script can name a key the app has none of, which a capture skips, and the linter
// warns of it.
//
// Nothing in a fenced code block runs, so a block holding a directive or an assertion of
// the script's surface, as a code span or as a whole line, is reported at the line it is on. A
// block no fence closes is an error, since every step after it is lost to it.
//
// A device a page script names is checked against the device names in the environment,
// which the CLI reads from Playwright's registry, the one a capture looks it up in.

import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { devices } from 'playwright';

import { parseDemoScript, parseAction, parseAssertion, inlineCodes, deviceName, keysIosLacks, unknownDevice, ACTION_VERBS, ASSERTION_KINDS, IOS_KEYS, REGEX_FLAGS, TERMINAL_VERBS, TERMINAL_ASSERTION_KINDS, SURFACE_VOCABULARY, VIEWPORT_SIZE_FORM, outputSlug, surfaceOf, type Demo, type Matcher, type SurfaceKind } from './demo-script.ts';

/** Step-count window from the demo-authoring contract: under 5 is thin, over 12 spans too much. */
const MIN_STEPS = 5;
const MAX_STEPS = 12;
/** A caption is one line on screen; past this many characters it wraps or clips. A script's captions and a showcase request's are held to it. */
export const MAX_CAPTION = 80;

/** The length of `caption` in characters, each code point counted once as the screen draws it, when it is past MAX_CAPTION; null when it fits. */
export function overlongCaption(caption: string): number | null {
  const length = [...caption].length;
  return length > MAX_CAPTION ? length : null;
}

export type Severity = 'error' | 'warn' | 'info';

export interface Finding {
  severity: Severity;
  /** Step number the finding belongs to, or null for script-level findings. */
  step: number | null;
  /** The script's line the finding is about, counted from 1, when it is about one. */
  line?: number;
  message: string;
}

/** Everything outside the script that the rules need — passed in so the core stays pure. */
export interface LintEnv {
  /** OPENAI_API_KEY present → the capture will narrate; absent → silent MP4. */
  narration: boolean;
  /** The device names a `**Device:**` line may name: those in the registry a capture looks a device up in. */
  devices: readonly string[];
}

/**
 * Verbs that mean "I meant to drive the browser here". A dropped span is only worth
 * reporting when it looks like an attempted directive — prose legitimately cites
 * selectors (`#panel`), URLs (`?tab=`) and commands (`npm run dev`) in backticks, and
 * flagging those would bury the real finding. So: the real verbs (to catch case slips
 * like `waitfor`) plus the plausible-wrong ones an author reaches for out of Playwright
 * habit.
 */
const DIRECTIVE_WORDS = new Set([
  ...ACTION_VERBS.map((v) => v.toLowerCase()),
  ...TERMINAL_VERBS.map((v) => v.toLowerCase()),
  'waitforselector',
  'waitforelement',
  'waitfortext',
  'sleep',
  'pause',
  'fill',
  'hover',
  'select',
  'check',
  'navigate',
  'open',
  'screenshot',
  'expect',
  'assert',
  'scrollto',
  'scrollintoview',
]);

/** Each surface's directives and assertions, as a finding names them. */
const VOCABULARY: Record<SurfaceKind, { verbs: readonly string[]; assertions: readonly string[] }> = SURFACE_VOCABULARY;

/** What a finding calls a script of each surface, after `a` or `an`. */
const SCRIPT_KIND: Record<SurfaceKind, string> = { page: 'a page script', terminal: 'a terminal script', ios: 'an iOS app script' };
/** What a finding calls a directive or an assertion of each surface. */
const OF_SURFACE: Record<SurfaceKind, string> = { page: 'a page', terminal: 'a terminal', ios: 'an iOS app' };

/** What a directive's arguments lack, for each verb whose arguments parseAction can refuse. */
const ARGUMENTS: Record<string, string> = {
  goto: 'it needs a path',
  wait: 'it needs a number of milliseconds',
  waitFor: 'it needs the element it waits for',
  waitForText: 'it needs the element it waits for',
  click: 'it needs the element it clicks',
  type: 'it needs the element it types into',
  scroll: 'it needs the element it scrolls to',
  run: 'it needs a command line',
  press: 'a quote is left open or sits inside a word, a string is empty, or there are no keys',
  waitForScreen: 'it needs a matcher',
  resize: `it needs a size, ${VIEWPORT_SIZE_FORM}`,
};

/** The verb a code span opens with, read as the parser reads it, when it is one of `surface`'s. */
function ownVerb(code: string, surface: SurfaceKind): string | null {
  const verb = code.trim().split(' ')[0];
  return VOCABULARY[surface].verbs.includes(verb) ? verb : null;
}

/** The surface a code span's lead word is a directive or an assertion of, when it is not one of `surface`'s. */
function otherSurface(code: string, surface: SurfaceKind, kind: 'verbs' | 'assertions'): SurfaceKind | null {
  const lead = leadWord(code);
  const has = (s: SurfaceKind): boolean => VOCABULARY[s][kind].some((w) => w.toLowerCase() === lead);
  if (has(surface)) return null;
  return (Object.keys(VOCABULARY) as SurfaceKind[]).find((s) => s !== surface && has(s)) ?? null;
}

/** First bare word of a code span, lowercased — '' when it does not start with one. */
function leadWord(code: string): string {
  const first = code.trim().split(/\s+/)[0] ?? '';
  return /^[A-Za-z]+$/.test(first) ? first.toLowerCase() : ''; // selectors, URLs, flags → prose
}

/** True when a dropped code span reads as an attempted directive rather than prose. */
export function looksLikeDirective(code: string): boolean {
  // An exact-case real verb never reaches here (it parsed); a case slip does.
  return DIRECTIVE_WORDS.has(leadWord(code));
}

/**
 * True when a code span on a `_Prove:_` / `_Fail if:_` line reads as an attempted
 * ASSERTION — e.g. `count #x` (missing its operator), `Visible #x`, or either surface's
 * assertion in a script of the other. Separate from the directive test because assertion
 * kinds are a different vocabulary from action verbs.
 */
export function looksLikeAssertion(code: string): boolean {
  const lead = leadWord(code);
  return [...ASSERTION_KINDS, ...TERMINAL_ASSERTION_KINDS].some((k) => k === lead) || DIRECTIVE_WORDS.has(lead);
}

/**
 * Why `m` does not match what it reads as, or null when it does: a regex that does not
 * compile comes to `uncompiled`, what a capture does with it where `m` is written, and a
 * bare matcher that opens with `/` but does not read as a regex is matched as the
 * substring it spells.
 */
function matcherFault(m: Matcher, uncompiled: string): string | null {
  if (m.type === 'regex') {
    try {
      new RegExp(m.value, m.flags);
      return null;
    } catch (e) {
      return `has a regex that does not compile (${(e as Error).message}) — ${uncompiled}`;
    }
  }
  return m.raw.startsWith('/')
    ? `has a matcher that opens with \`/\` but is not a \`/regex/\` followed by flags among \`${REGEX_FLAGS}\` — it is matched as the substring "${m.value}". Quote a substring that opens with \`/\`.`
    : null;
}

/** Apply every rule to a parsed script. Order: script-level findings first, then per step. */
export function lintDemo(demo: Demo, env: LintEnv): Finding[] {
  const out: Finding[] = [];
  const add = (severity: Severity, step: number | null, message: string, line?: number): void => {
    out.push({ severity, step, ...(line === undefined ? {} : { line }), message });
  };

  // ── Substrate: does the demo actually interact with the page or the terminal? ──
  //
  // A demo that performs no action and opens on a bare path captures a still life. A
  // query on the start URL (an app that arms itself from one) or any step action counts
  // as interaction. A terminal has no start URL: only its steps' actions drive it.
  const surface = surfaceOf(demo);
  const { verbs, assertions } = VOCABULARY[surface];
  const drivesByAction = demo.steps.some((s) => s.actions.length > 0);
  const hasQuery = demo.start.includes('?');
  if (surface === 'terminal') {
    if (!drivesByAction) {
      add('warn', null, `no step runs a command or presses a key — the capture shows the shell's first prompt and nothing else. Add actions (${verbs.join('/')}).`);
    }
    if (demo.start) add('warn', null, `**Start:** \`${demo.start}\` is ignored — a terminal script's shell starts in --cwd, not at a path.`);
  } else if (surface === 'ios') {
    if (!drivesByAction) {
      add('warn', null, `no step performs an action — the capture shows the app as it was given and nothing else. Add actions (${verbs.join('/')}).`);
    }
    if (demo.start) add('warn', null, `**Start:** \`${demo.start}\` is ignored — an iOS app script drives the app its caller names, as the app stands.`);
  } else if (!drivesByAction && !hasQuery) {
    add(
      'warn',
      null,
      `**Start:** \`${demo.start}\` has no query and no step performs an action — the capture opens the page and screenshots it without interacting. Add actions (goto/click/type/waitFor…) or a start query that arms the app.`,
    );
  }

  // ── Device: one the capture can emulate, on a surface that has one ──
  if (demo.device && surface === 'terminal') {
    add('warn', null, `**Device:** is ignored — a terminal script is filmed in the engine's own frame, and its size is its **Terminal:** columns and rows.`);
  } else if (demo.device && surface === 'ios') {
    add('warn', null, `**Device:** is ignored — an iOS app script runs on the simulator its caller names, at that device's size.`);
  } else if (demo.device && 'name' in demo.device && !deviceName(demo.device.name, env.devices)) {
    add('error', null, `${unknownDevice(demo.device.name, env.devices)} — the capture would refuse the script.`);
  }

  // ── Shape: the step-count window ──
  if (demo.steps.length < MIN_STEPS) {
    add('warn', null, `${demo.steps.length} steps — under ${MIN_STEPS}. Add context-setting steps, or fold this into another demo.`);
  } else if (demo.steps.length > MAX_STEPS) {
    add('warn', null, `${demo.steps.length} steps — over ${MAX_STEPS}. Split it, or narrow to the highest-impact behaviour.`);
  }

  // ── A code block no fence closes: every line after it is the block's ──
  const unclosedFence = 'the code block that opens on this line is never closed — every line after it is code, so no directive, assertion or step after it runs. Close it with a line of the fence that opened it.';
  if (demo.unclosedFence !== undefined && !demo.steps.some((s) => s.codeBlocks?.some((b) => b.line === demo.unclosedFence))) {
    add('error', null, unclosedFence, demo.unclosedFence);
  }

  // ── Per step ──
  for (const step of demo.steps) {
    const long = overlongCaption(step.narration);
    if (long !== null) add('warn', step.index, `caption is ${long} chars (max ${MAX_CAPTION}) — it will wrap or clip on screen.`);

    if (!step.prove) {
      add('warn', step.index, `no \`_Prove:_\` line — this step shows a screen without claiming anything about it.`);
    } else if (!step.prove.assertion) {
      const attempted = step.prove.codes.filter(looksLikeAssertion);
      const other = attempted.length ? otherSurface(attempted[0], surface, 'assertions') : null;
      add(
        'warn',
        step.index,
        attempted.length
          ? `\`_Prove:_\` carries \`${attempted[0]}\`, ${other ? `${OF_SURFACE[other]} assertion in ${SCRIPT_KIND[surface]}` : 'which is not a recognised assertion'} — the step is NOT checked. Assertions are ${assertions.join('/')}.`
          : `\`_Prove:_\` is prose only — nothing is checked against the ${surface === 'ios' ? 'app' : surface}. Add an assertion (${assertions.map((k) => `\`${k}\``).join('/')}) to make the step a proof.`,
      );
    }
    if (step.failIf && !step.failIf.assertion) {
      add('warn', step.index, `\`_Fail if:_\` is prose only — the condition is never evaluated.`);
    }

    for (const [i, code] of step.droppedCodes.entries()) {
      if (!looksLikeDirective(code)) continue;
      const line = step.droppedLines?.[i];
      const own = ownVerb(code, surface);
      const other = otherSurface(code, surface, 'verbs');
      // A dropped resize leaves every step after it at the size before it, a layout the
      // script did not mean to show, so a size that does not parse is an error.
      if (own === 'resize' && code.trim() !== own) {
        add('error', step.index, `\`${code}\` does not name a size, ${VIEWPORT_SIZE_FORM} — it is IGNORED at capture time, and the steps after it run at the size before it.`, line);
        continue;
      }
      add(
        'warn',
        step.index,
        own
          ? `\`${code}\` has malformed arguments: ${ARGUMENTS[own] ?? 'they do not parse'} — it is IGNORED at capture time.`
          : `\`${code}\` ${other ? `is ${OF_SURFACE[other]} directive in ${SCRIPT_KIND[surface]}` : 'is not a known directive'} — it is IGNORED at capture time (verbs: ${verbs.join(', ')}).`,
        line,
      );
    }

    // A code block is an example, so a directive or an assertion in one, a line's code span
    // or the whole line, is reported once for each block, at the first line that holds it.
    for (const block of step.codeBlocks ?? []) {
      const runnable = block.lines.flatMap(({ line, text }) => {
        return [text.trim(), ...inlineCodes(text)].filter((c) => parseAction(c, surface) || parseAssertion(c, surface)).map((code) => ({ code, line }));
      })[0];
      if (runnable) {
        add('warn', step.index, `\`${runnable.code}\` is in the code block that opens on line ${block.line}, and nothing in a code block runs — it is NOT run at capture time. To run it, write it as a code span on a line of the step, outside the block.`, runnable.line);
      }
    }
    if (demo.unclosedFence !== undefined && step.codeBlocks?.some((b) => b.line === demo.unclosedFence)) {
      add('error', step.index, unclosedFence, demo.unclosedFence);
    }

    // An iOS app types a character for only some keys, so a capture skips a press that has
    // another, and the steps after it run without it.
    if (surface === 'ios') {
      for (const act of step.actions) {
        const lacked = keysIosLacks(act.keys ?? []);
        if (lacked.length) {
          add('warn', step.index, `\`${act.raw}\` presses ${lacked.join(', ')}, which an iOS app has no key for — the capture SKIPS the whole press. An iOS app takes ${IOS_KEYS.join(', ')} or a "quoted string".`);
        }
      }
    }

    // A row or column past the terminal's edge is one no screen has.
    if (demo.terminal) {
      for (const a of [step.prove?.assertion, step.failIf?.assertion]) {
        if (a?.row !== undefined && Math.abs(a.row) > demo.terminal.rows) {
          add('warn', step.index, `\`${a.raw}\` names row ${a.row}, past the terminal's ${demo.terminal.rows} rows — it never holds.`);
        }
        if (a?.col !== undefined && a.col > demo.terminal.cols) {
          add('warn', step.index, `\`${a.raw}\` names column ${a.col}, past the terminal's ${demo.terminal.cols} columns — it never holds.`);
        }
      }
    }

    // A matcher read as a substring it was not meant as leaves a proof failing, a guard
    // silent and a wait unmet. A regex that does not compile fails its step's proof or
    // guard, and leaves a wait unmet.
    for (const act of step.actions) {
      const fault = act.matcher ? matcherFault(act.matcher, 'it never matches.') : null;
      if (fault) add('warn', step.index, `\`${act.raw}\` ${fault}`);
    }
    for (const a of [step.prove?.assertion, step.failIf?.assertion]) {
      const fault = a?.matcher ? matcherFault(a.matcher, 'the capture fails the step.') : null;
      if (a && fault) add('warn', step.index, `\`${a.raw}\` ${fault}`);
    }
  }

  add(
    'info',
    null,
    env.narration ? `OPENAI_API_KEY is set — the capture will narrate the MP4.` : `no OPENAI_API_KEY — the capture will produce a SILENT MP4 (narration is best-effort).`,
  );

  return out;
}

// ── CLI ──────────────────────────────────────────────────────────────────────

/** The MP4 path a run would write for this script, by the shared derivation (script filename, slugified, under demos/). */
export function outputPathFor(scriptPath: string, outDir = path.join(process.cwd(), 'demos')): string {
  return path.join(outDir, `${outputSlug(path.basename(scriptPath, path.extname(scriptPath)))}.mp4`);
}

/** Run the linter as a CLI over `scriptArg`; returns the process exit code. */
export function lintCli(scriptArg: string | undefined, strict: boolean): number {
  if (!scriptArg) {
    console.error('usage: sprintshow lint <demo-script.md> [--strict]');
    return 1;
  }
  const scriptPath = path.resolve(scriptArg);
  if (!existsSync(scriptPath)) {
    console.error(`demo script not found: ${scriptPath}`);
    return 1;
  }

  let demo: Demo;
  try {
    demo = parseDemoScript(readFileSync(scriptPath, 'utf8'));
  } catch (e) {
    // A parse failure is terminal: the driver would refuse the same file.
    console.error(`✖ ${path.relative(process.cwd(), scriptPath)} — ${(e as Error).message}`);
    return 1;
  }

  const out = outputPathFor(scriptPath);
  const findings = lintDemo(demo, {
    narration: Boolean(process.env.OPENAI_API_KEY),
    devices: Object.keys(devices),
  });

  console.log(`${path.relative(process.cwd(), scriptPath)} → ${path.relative(process.cwd(), out)}`);
  console.log(`"${demo.title}" — ${demo.steps.length} steps, ${demo.scrutiny.length} scrutiny item(s)`);
  console.log('');
  const mark = { error: '✖', warn: '⚠', info: 'ℹ' } as const;
  for (const f of findings) {
    console.log(`${mark[f.severity]} ${f.step === null ? 'script' : `step ${f.step}`}${f.line === undefined ? '' : `, line ${f.line}`}: ${f.message}`);
  }

  const errors = findings.filter((f) => f.severity === 'error').length;
  const warns = findings.filter((f) => f.severity === 'warn').length;
  console.log('');
  console.log(errors || warns ? `${errors} error(s), ${warns} warning(s)` : '✅ clean');
  return errors > 0 || (strict && warns > 0) ? 1 : 0;
}
