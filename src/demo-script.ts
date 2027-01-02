// The demo-script parser — the pure core of the engine.
//
// A demo script is markdown that reads as a human-legible walkthrough AND carries
// machine-checkable directives, so the same file documents the demo and drives it.
// Each `_Prove:_` may carry a selector/text/eval assertion the engine checks against
// the live page and records pass/fail, so a demo shows verified behaviour rather than
// a screen tour. Demos communicate to humans; the checks are there so what is shown is
// real, not so a demo becomes a regression gate.
//
// PURE — no Playwright, no ffmpeg, no I/O. Parsing is a `(markdown) -> Demo` function,
// so the grammar is pinned by unit tests (demo-script.test.ts) and the driver is the
// thin layer that executes the parsed structure.
//
// The file is read as CommonMark (markdown-it's strict preset), so a heading, a list item,
// emphasis and a code span are what CommonMark says they are. Only paragraphs and headings
// are read: text CommonMark makes literal, a fenced or indented code block or an HTML
// comment, is never a step, an action, a check or a setting.
//
// ── Grammar (see demos/sample.md and demos/terminal.md for worked examples) ──
//
//   ---                        (YAML front matter: the script's settings)
//   start: /<url path + query>             (a page script)
//   device: <device name> or <width>x<height>   (a page script; optional, 1280x900 by default)
//   terminal: <cols>x<rows>                (a terminal script; the size is optional)
//   platform: iOS                          (an iOS app script)
//   auth: yes|no               (optional; accepted and ignored — see below)
//   ---
//   # Demo: <title>            (or "# <title>")
//   <free prose>               (becomes the cover subtitle / description)
//   ## Steps
//   1. **<narration>**         (numbered item; bold = the on-screen caption)
//      `<action>`              (0+ backtick directives of the script's surface)
//      <free prose>            (step description; ignored by the driver)
//      _Prove:_ <prose> `<assertion>`
//      _Fail if:_ <prose> `<assertion>`   (both optional; assertion optional)
//   ## Scrutiny                (optional)
//   - <thing a viewer should check critically>
//
// ── Settings in bold lines ──
//
// A script with no front matter may give each setting in a bold line of its head, under
// the title: `**Start:** `/``, `**Device:** iPhone 15`, `**Terminal:** 100x30`,
// `**Platform:** iOS`, `**Auth:** yes`. Each takes the same value its front-matter key does,
// and the Demo records where each was given (settingLines) so the linter can name it. A
// script with front matter and a bold setting line is refused: the two could disagree.
//
// ── Three surfaces ──
//
// A page script drives an app in a browser page, and its start path is joined onto the
// app's origin. A script that sets `terminal:` drives a bash session in the engine's own
// terminal instead, and needs no start. A script that sets `platform: iOS` drives an iOS
// app on a simulator, the app its caller names, so it needs no start either. Each surface has its own actions and assertions, and the
// parser reads only the declared surface's. `wait` and `press` are actions of all three,
// and `press` reads its keys the same way on each. An iOS app script reads a page
// script's actions and assertions with a page script's grammar, less those that have no
// meaning on a device: `goto`, `resize`, `focused` and `eval`. A directive or an
// assertion of another surface stays prose, as any unrecognised code span does, and the
// linter reports it.
//
// ── A page script's device ──
//
// A page is driven at 1280x900 unless its script names a device: a device as Playwright's
// registry names it, such as `iPhone 15`, or a viewport size. No device name starts with a
// digit, so a value that does is read as a size. The parser checks a size and keeps a
// name as written; the capture looks the name up (browser.ts), and the linter checks it
// against the registry it is given. A `resize` step changes the viewport's size from there
// on. A terminal script's frame is the engine's, so its captures ignore a device.
//
// ── The generic demo:capture dialect is a subset ──
//
// A draft in the generic `demo:capture` format — an `auth:` setting, a `## Scrutiny`
// section, and `_Prove:_`/`_Fail if:_` as prose with no machine assertion — parses and
// runs as-is (its steps record manual proofs). Adapting it is additive: add actions and
// assertions, never restructure the file. Two generic constructs are handled explicitly:
//
//   • `auth:`, or an `**Auth:**` line, is accepted and dropped, so it never lands in the
//     cover subtitle.
//     Authentication, when a demo needs it, is arranged by the caller before the driver
//     runs (the seed-page bootstrap), not by a field in the script.
//   • `## Scrutiny` bullets are parsed into `Demo.scrutiny` and rendered as a closing
//     card, so the section a generated draft ships survives into the video.
//
// Page actions:         goto <path> · wait <ms> · waitFor <selector> · waitForText <selector> ~ <substr> · click <selector> · type <selector> ~ <text> · scroll <selector> · press <key or "text"> … · resize <width>x<height>
// Page assertions:      visible <sel> · hidden <sel> · focused <sel> · count <sel> <op> <n> · text <sel> ~ <matcher> · eval <js>
// Terminal actions:     run <command line> · press <key or "text"> … · waitForScreen <matcher> · wait <ms>
// Terminal assertions:  screen ~ <matcher> · row <n> ~ <matcher> · cursor <row> <col> · exit <op> <n>
// iOS app actions:      wait <ms> · waitFor <selector> · waitForText <selector> ~ <substr> · click <selector> · type <selector> ~ <text> · scroll <selector> · press <key or "text"> …
// iOS app assertions:   visible <sel> · hidden <sel> · count <sel> <op> <n> · text <sel> ~ <matcher>
//   <op> ∈ >= > == <= <   ·   <matcher> = /regex/ or "substring" or bare substring

import MarkdownIt, { type Token } from 'markdown-it';
import frontMatter from 'markdown-it-front-matter';
import { parse as parseYaml } from 'yaml';

/** What a script drives: an app in a browser page, a shell in the engine's terminal, or an iOS app on a simulator. */
export type SurfaceKind = 'page' | 'terminal' | 'ios';

export type PageVerb = 'goto' | 'wait' | 'waitFor' | 'waitForText' | 'click' | 'type' | 'scroll' | 'press' | 'resize';
export type TerminalVerb = 'run' | 'press' | 'waitForScreen' | 'wait';
export type IosVerb = Exclude<PageVerb, 'goto' | 'resize'>;
export type ActionVerb = PageVerb | TerminalVerb;
/** A page script's actions. */
export const ACTION_VERBS: readonly PageVerb[] = ['goto', 'wait', 'waitFor', 'waitForText', 'click', 'type', 'scroll', 'press', 'resize'];
/** A terminal script's actions. */
export const TERMINAL_VERBS: readonly TerminalVerb[] = ['run', 'press', 'waitForScreen', 'wait'];
/** An iOS app script's actions: a page script's, less those that have no meaning on a device. */
export const IOS_VERBS: readonly IosVerb[] = ['wait', 'waitFor', 'waitForText', 'click', 'type', 'scroll', 'press'];

/** One key a `press` presses: a key name as Playwright's keyboard names it, or text to type. */
export type PressKey = { key: string } | { text: string };
/** The keys a `press` in an iOS app script presses, besides text to type: those an iOS app types a character for. */
export const IOS_KEYS = ['Enter', 'Tab', 'Backspace', 'Space'] as const;
export type IosKey = (typeof IOS_KEYS)[number];

/** The keys among `keys` that a `press` in an iOS app cannot press, by name, in order. */
export function keysIosLacks(keys: readonly PressKey[]): string[] {
  return keys.flatMap((k) => ('key' in k && !(IOS_KEYS as readonly string[]).includes(k.key) ? [k.key] : []));
}

export interface DemoAction {
  verb: ActionVerb;
  /**
   * First selector/argument (for waitForText and type, the part before ` ~ `). For run, the
   * command line; for press and waitForScreen, the rest of the directive as written.
   */
  target: string;
  /** For waitForText: the substring to await. For type: the text to enter. */
  text?: string;
  /** For wait: milliseconds. */
  ms?: number;
  /** For press: the keys, in the order they are pressed. */
  keys?: PressKey[];
  /** For waitForScreen: what the screen's text must match. */
  matcher?: Matcher;
  /** For resize: the viewport's new size. */
  size?: ViewportSize;
  raw: string;
}

export type PageAssertionKind = 'visible' | 'hidden' | 'focused' | 'count' | 'text' | 'eval';
export type TerminalAssertionKind = 'screen' | 'row' | 'cursor' | 'exit';
export type IosAssertionKind = Exclude<PageAssertionKind, 'focused' | 'eval'>;
export type AssertionKind = PageAssertionKind | TerminalAssertionKind;
/** A page script's assertions. */
export const ASSERTION_KINDS: readonly PageAssertionKind[] = ['visible', 'hidden', 'focused', 'count', 'text', 'eval'];
/** A terminal script's assertions. */
export const TERMINAL_ASSERTION_KINDS: readonly TerminalAssertionKind[] = ['screen', 'row', 'cursor', 'exit'];
/** An iOS app script's assertions: a page script's, less those that have no meaning on a device. */
export const IOS_ASSERTION_KINDS: readonly IosAssertionKind[] = ['visible', 'hidden', 'count', 'text'];
export type CountOp = '>=' | '>' | '==' | '<=' | '<';
export const COUNT_OPS: readonly CountOp[] = ['>=', '>', '==', '<=', '<'];

/** Whether `actual` compares with `n` as `op` says, as a `count` assertion reads it. */
export function compareCount(actual: number, op: string, n: number): boolean {
  switch (op) {
    case '>=': return actual >= n;
    case '>': return actual > n;
    case '==': return actual === n;
    case '<=': return actual <= n;
    case '<': return actual < n;
    default: return false;
  }
}

/** The flags a regex matcher may carry after its closing `/`: those JavaScript's RegExp takes. */
export const REGEX_FLAGS = 'dgimsuvy';

export interface Matcher {
  type: 'regex' | 'substr';
  /** A regex's pattern, or the substring. */
  value: string;
  /** A regex's flags, as written after its closing `/`; empty for a substring. */
  flags: string;
  /** The matcher as the script writes it. */
  raw: string;
}

/** Whether `text` matches `m`, as a `text` assertion reads it: the regex, with its flags, finds a match in it, or it holds the substring. */
export function matchText(text: string, m: Matcher | undefined): boolean {
  return m?.type === 'regex' ? new RegExp(m.value, m.flags).test(text) : text.includes(m?.value ?? '');
}

export interface Assertion {
  kind: AssertionKind;
  /** Present for visible/hidden/focused/count/text. */
  selector?: string;
  /** count and exit. */
  op?: CountOp;
  n?: number;
  /** text, screen and row. */
  matcher?: Matcher;
  /** eval only — a JS expression evaluated in the page; truthy = pass. */
  expr?: string;
  /** row and cursor: a row of the screen, counted from 1 at the top, or from -1 at the bottom. */
  row?: number;
  /** cursor only: a column of the screen, counted from 1. */
  col?: number;
  raw: string;
}

/** The size of a terminal script's terminal, in character cells. */
export interface TerminalSpec {
  cols: number;
  rows: number;
}

/** The terminal a terminal setting with no size gets. */
export const DEFAULT_TERMINAL: TerminalSpec = { cols: 100, rows: 30 };
/** The columns and rows a terminal setting's size may name. Every size in range is drawn whole in a capture. */
export const TERMINAL_COLS = { min: 20, max: 300 };
export const TERMINAL_ROWS = { min: 5, max: 100 };

/** A viewport's size, in CSS pixels. */
export interface ViewportSize {
  width: number;
  height: number;
}

/**
 * The sides a viewport size may name, in CSS pixels: from narrower than the narrowest
 * phone to the width of a 4K screen. A side outside them is refused.
 */
export const VIEWPORT_SIDE = { min: 200, max: 3840 };

/** What a device setting names: a device as Playwright's registry names it, or a viewport size. */
export type DeviceSpec = { name: string } | { viewport: ViewportSize };

/** A `_Prove:_` / `_Fail if:_` contract line: human prose plus an optional machine assertion. */
export interface Contract {
  prose: string;
  assertion?: Assertion;
  /**
   * Every inline-code span on the line, whether or not one parsed as the assertion.
   * The driver ignores this; the linter uses it to tell "prose-only by intent" from
   * "carries something that LOOKS like a check but did not parse".
   */
  codes: string[];
  /** The line as the script writes it, after its `_Prove:_` or `_Fail if:_`. */
  raw: string;
}

export interface DemoStep {
  /** 1-based step number, in document order (independent of the markdown list number). */
  index: number;
  /** The bold heading — the on-screen caption, also spoken as narration. */
  narration: string;
  actions: DemoAction[];
  prove?: Contract;
  failIf?: Contract;
  /** Free prose under the step (context; not executed). */
  description: string;
  /**
   * Inline-code spans on the step's body lines that did NOT parse as an action.
   * The driver drops them (tolerance is deliberate: prose cites selectors and URLs
   * in backticks), but a typo'd verb lands here too and then the step silently loses
   * its wait or click — so the linter gets to see them.
   */
  droppedCodes: string[];
}

export interface Demo {
  title: string;
  /** Start URL path (+ query). The driver joins it onto the base origin. A terminal or iOS app script needs none, and it is '' there unless the script names one. */
  start: string;
  /** Free prose between the header and `## Steps` — the cover subtitle. */
  description: string;
  steps: DemoStep[];
  /** `## Scrutiny` bullets — what a viewer should check critically. Rendered as a closing card. */
  scrutiny: string[];
  /** Set when the script sets a terminal: its steps drive a shell in a terminal of this size, not a page. */
  terminal?: TerminalSpec;
  /** Set when the script sets a device: the device a page script's captures emulate. A terminal or iOS app script's captures ignore it. */
  device?: DeviceSpec;
  /** Set when the script sets the platform iOS: its steps drive an iOS app on a simulator, not a page. */
  platform?: Platform;
  /** Set when the script gives settings in bold lines in its head, the form read before front matter. */
  settingLines?: SettingLine[];
  /** Set when the script's front matter names keys that are not settings: each key, in the order it names them. */
  unknownSettings?: string[];
  /** Set when the demo was read from its script's file (loadDemo in script-file.ts): the file's path and the SHA-256 of the bytes it was parsed from. */
  scriptFile?: { path: string; sha256: string };
}

/** A platform the platform setting may name. */
export type Platform = 'iOS';
export const PLATFORMS: readonly Platform[] = ['iOS'];

/** The surface a parsed script drives. */
export function surfaceOf(demo: Demo): SurfaceKind {
  return demo.terminal ? 'terminal' : demo.platform === 'iOS' ? 'ios' : 'page';
}

/** Each surface's actions and assertions. */
export const SURFACE_VOCABULARY: Record<SurfaceKind, { verbs: readonly ActionVerb[]; assertions: readonly AssertionKind[] }> = {
  page: { verbs: ACTION_VERBS, assertions: ASSERTION_KINDS },
  terminal: { verbs: TERMINAL_VERBS, assertions: TERMINAL_ASSERTION_KINDS },
  ios: { verbs: IOS_VERBS, assertions: IOS_ASSERTION_KINDS },
};

/**
 * Parse one action directive of `surface`: on a page, `goto /x`, `waitFor #y`,
 * `waitForText #z ~ hi`, `wait 500`, `click #b`, `type #i ~ hello`, `press Shift+Tab`,
 * `resize 1280x800`; in a terminal, `run ls -la`, `press ArrowDown "text" Enter`,
 * `waitForScreen /ready/`, `wait 500`; in an iOS app, a page's, less `goto` and `resize`,
 * such as `click add` or `type new-task ~ hello`. Returns null for anything else, another
 * surface's verbs included.
 */
export function parseAction(code: string, surface: SurfaceKind = 'page'): DemoAction | null {
  const raw = code.trim();
  const sp = raw.indexOf(' ');
  const verb = (sp === -1 ? raw : raw.slice(0, sp)) as string;
  if (!SURFACE_VOCABULARY[surface].verbs.includes(verb as ActionVerb)) return null;
  const rest = sp === -1 ? '' : raw.slice(sp + 1).trim();
  if (verb === 'wait') {
    const ms = Number(rest);
    return { verb, target: rest, ms: Number.isFinite(ms) ? ms : 0, raw };
  }
  if (verb === 'waitForText' || verb === 'type') {
    const [sel, ...matchParts] = rest.split(' ~ ');
    return { verb, target: sel.trim(), text: matchParts.join(' ~ ').trim(), raw };
  }
  if (verb === 'run') return rest ? { verb, target: rest, raw } : null;
  if (verb === 'press') {
    const keys = parseKeys(rest);
    return keys ? { verb, target: rest, keys, raw } : null;
  }
  if (verb === 'waitForScreen') return rest ? { verb, target: rest, matcher: parseMatcher(rest), raw } : null;
  if (verb === 'resize') {
    const size = parseViewportSize(rest);
    return size ? { verb, target: rest, size, raw } : null;
  }
  return { verb: verb as ActionVerb, target: rest, raw };
}

/**
 * The keys of a `press`, split on whitespace: a double-quoted string is text to type, and
 * any other word is a key name (`Enter`, `Shift+Tab`, `ArrowDown`, `Control+C`, `q`). Null
 * when a quote is left open or sits inside a word, a string is empty, or there are no keys
 * at all.
 */
export function parseKeys(spec: string): PressKey[] | null {
  const keys: PressKey[] = [];
  let i = 0;
  while (i < spec.length) {
    if (/\s/.test(spec[i])) {
      i++;
      continue;
    }
    if (spec[i] === '"') {
      const end = spec.indexOf('"', i + 1);
      if (end <= i + 1) return null;
      keys.push({ text: spec.slice(i + 1, end) });
      i = end + 1;
      if (i < spec.length && !/\s/.test(spec[i])) return null;
      continue;
    }
    let j = i;
    while (j < spec.length && !/\s/.test(spec[j])) j++;
    const key = spec.slice(i, j);
    if (key.includes('"')) return null;
    keys.push({ key });
    i = j;
  }
  return keys.length ? keys : null;
}

/**
 * Parse the assertion code span from a `_Prove:_` / `_Fail if:_` line of a `surface`
 * script. Returns null if unrecognised, another surface's assertions included. An iOS app
 * script's assertions read as a page script's do.
 */
export function parseAssertion(code: string, surface: SurfaceKind = 'page'): Assertion | null {
  const raw = code.trim();
  const sp = raw.indexOf(' ');
  const kind = (sp === -1 ? raw : raw.slice(0, sp)) as string;
  const rest = sp === -1 ? '' : raw.slice(sp + 1).trim();
  if (surface === 'terminal') return parseTerminalAssertion(kind, rest, raw);
  if (!SURFACE_VOCABULARY[surface].assertions.includes(kind as AssertionKind)) return null;

  switch (kind) {
    case 'visible':
    case 'hidden':
    case 'focused':
      return { kind, selector: rest, raw };
    case 'eval':
      return { kind, expr: rest, raw };
    case 'count': {
      // Parse from the right so the selector may contain spaces: `#a .b >= 2`.
      const toks = rest.split(/\s+/);
      const n = Number(toks.pop());
      const op = toks.pop() as CountOp;
      const selector = toks.join(' ');
      if (!COUNT_OPS.includes(op) || !Number.isFinite(n) || !selector) return null;
      return { kind, selector, op, n, raw };
    }
    case 'text': {
      const idx = rest.indexOf(' ~ ');
      if (idx === -1) return null;
      const selector = rest.slice(0, idx).trim();
      const rhs = rest.slice(idx + 3).trim();
      return { kind, selector, matcher: parseMatcher(rhs), raw };
    }
    default:
      return null;
  }
}

/** `screen ~ <matcher>`, `row <n> ~ <matcher>`, `cursor <row> <col>` and `exit <op> <n>`. */
function parseTerminalAssertion(kind: string, rest: string, raw: string): Assertion | null {
  switch (kind) {
    case 'screen': {
      const m = rest.match(/^~\s+(.+)$/);
      return m ? { kind, matcher: parseMatcher(m[1].trim()), raw } : null;
    }
    case 'row': {
      const m = rest.match(/^(-?\d+)\s+~\s+(.+)$/);
      const row = m ? Number(m[1]) : 0;
      return m && row !== 0 ? { kind, row, matcher: parseMatcher(m[2].trim()), raw } : null;
    }
    case 'cursor': {
      const m = rest.match(/^(-?\d+)\s+(\d+)$/);
      const [row, col] = m ? [Number(m[1]), Number(m[2])] : [0, 0];
      return m && row !== 0 && col >= 1 ? { kind, row, col, raw } : null;
    }
    case 'exit': {
      const m = rest.match(/^(\S+)\s+(\d+)$/);
      const op = m?.[1] as CountOp;
      return m && COUNT_OPS.includes(op) ? { kind, op, n: Number(m[2]), raw } : null;
    }
    default:
      return null;
  }
}

/**
 * Read the terminal setting's value: empty for the default size, else `<cols>x<rows>`.
 * Throws on anything else, and on a size outside the range a terminal is drawn at, naming
 * the setting as `setting`.
 */
export function parseTerminalSpec(value: string, setting = '`terminal:`'): TerminalSpec {
  const v = value.replace(/`/g, '').trim();
  if (!v) return { ...DEFAULT_TERMINAL };
  const m = v.match(/^(\d+)\s*[x×]\s*(\d+)$/i);
  if (!m) throw new Error(`demo script: ${setting} takes an optional size, <cols>x<rows> (got "${v}")`);
  const [cols, rows] = [Number(m[1]), Number(m[2])];
  if (cols < TERMINAL_COLS.min || cols > TERMINAL_COLS.max || rows < TERMINAL_ROWS.min || rows > TERMINAL_ROWS.max) {
    throw new Error(
      `demo script: ${setting} ${cols}x${rows} is out of range; a terminal is ${TERMINAL_COLS.min} to ${TERMINAL_COLS.max} columns by ${TERMINAL_ROWS.min} to ${TERMINAL_ROWS.max} rows`,
    );
  }
  return { cols, rows };
}

/** How a viewport size is written, for a message that refuses one. */
export const VIEWPORT_SIZE_FORM = `<width>x<height>, each side from ${VIEWPORT_SIDE.min} to ${VIEWPORT_SIDE.max} CSS pixels`;

/** Read a viewport size, `<width>x<height>`, each side within VIEWPORT_SIDE. Null for anything else. */
export function parseViewportSize(value: string): ViewportSize | null {
  const m = value.trim().match(/^(\d+)\s*[x×]\s*(\d+)$/i);
  if (!m) return null;
  const [width, height] = [Number(m[1]), Number(m[2])];
  const fits = (side: number): boolean => side >= VIEWPORT_SIDE.min && side <= VIEWPORT_SIDE.max;
  return fits(width) && fits(height) ? { width, height } : null;
}

/**
 * Read the platform setting's value: a platform PLATFORMS holds, in any letter case.
 * Throws on anything else, naming the setting as `setting`.
 */
export function parsePlatform(value: string, setting = '`platform:`'): Platform {
  const v = value.replace(/`/g, '').trim();
  const platform = PLATFORMS.find((p) => p.toLowerCase() === v.toLowerCase());
  if (!platform) throw new Error(`demo script: ${setting} takes ${PLATFORMS.join(' or ')}, for an app on its simulator (got "${v}")`);
  return platform;
}

/**
 * Read the device setting's value: a viewport size when it starts with a digit, else a
 * device's name, kept as written. Throws on an empty value, and on a size that
 * parseViewportSize refuses, naming the setting as `setting`.
 */
export function parseDeviceSpec(value: string, setting = '`device:`'): DeviceSpec {
  const v = value.replace(/`/g, '').trim();
  if (/^\d/.test(v)) {
    const viewport = parseViewportSize(v);
    if (viewport) return { viewport };
  } else if (v) {
    return { name: v };
  }
  throw new Error(`demo script: ${setting} takes a device Playwright names, such as "iPhone 15", or a size, ${VIEWPORT_SIZE_FORM} (got "${v}")`);
}

/**
 * The name `names` gives the device `written` names: the same name, or one that differs
 * from it only in case or in the spaces between its words. Null when none does.
 */
export function deviceName(written: string, names: readonly string[]): string | null {
  const key = (name: string): string => name.trim().replace(/\s+/g, ' ').toLowerCase();
  return names.find((n) => n === written) ?? names.find((n) => key(n) === key(written)) ?? null;
}

/** How many single characters must be inserted, removed or replaced to turn `a` into `b`. */
function editDistance(a: string, b: string): number {
  let row = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const next = [i];
    for (let j = 1; j <= b.length; j++) next[j] = Math.min(row[j] + 1, next[j - 1] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    row = next;
  }
  return row[b.length];
}

/** Why a device name that `names` does not hold is refused, naming the setting as `setting` and the three of `names` nearest to it. */
export function unknownDevice(written: string, names: readonly string[], setting = '`device:`'): string {
  const near = names
    .map((name) => ({ name, distance: editDistance(written.toLowerCase(), name.toLowerCase()) }))
    .sort((a, b) => a.distance - b.distance)
    .slice(0, 3)
    .map((n) => `"${n.name}"`);
  return `${setting} "${written}" is not a device Playwright describes${near.length ? `; the nearest it describes are ${near.join(', ')}` : ''}`;
}

/**
 * `/re/flags` → regex, closed by its last `/` and followed by any of REGEX_FLAGS; `"str"` →
 * substring; bare → substring, one that opens with `/` but does not read as a regex included.
 */
export function parseMatcher(rhs: string): Matcher {
  const close = rhs.lastIndexOf('/');
  const flags = rhs.slice(close + 1);
  if (rhs.startsWith('/') && close > 0 && [...flags].every((f) => REGEX_FLAGS.includes(f))) {
    return { type: 'regex', value: rhs.slice(1, close), flags, raw: rhs };
  }
  if (rhs.length >= 2 && rhs.startsWith('"') && rhs.endsWith('"')) {
    return { type: 'substr', value: rhs.slice(1, -1), flags: '', raw: rhs };
  }
  return { type: 'substr', value: rhs, flags: '', raw: rhs };
}

/** The settings a script's head gives, by their front-matter keys. */
export const SETTINGS = ['start', 'terminal', 'device', 'platform', 'auth'] as const;
export type SettingKey = (typeof SETTINGS)[number];

/** Whether `name` is one of `SETTINGS`, as front matter and a bold line's label both name it. */
function isSetting(name: string): name is SettingKey {
  return (SETTINGS as readonly string[]).includes(name);
}

/** Where a script gives a setting in a bold line of its head, the form read before front matter. */
export interface SettingLine {
  key: SettingKey;
  /** The line in the script's file, counted from 1. */
  line: number;
}

/** The bold line the older form gives `key` in, such as `**Start:**`. */
export function boldSetting(key: SettingKey): string {
  return `**${key[0].toUpperCase()}${key.slice(1)}:**`;
}

/** How a message names `demo`'s setting `key`: as the bold line the script gives it in, or else as its front-matter key. */
export function settingName(demo: Pick<Demo, 'settingLines'>, key: SettingKey): string {
  return demo.settingLines?.some((s) => s.key === key) ? boldSetting(key) : `\`${key}:\``;
}

/**
 * CommonMark, strictly, with a YAML front-matter block at the very top of a file taken out
 * of the document: markdown-it-front-matter hands back its text, and markdown-it never sees
 * its `---` lines as a rule or a heading's underline.
 */
const markdown = new MarkdownIt('commonmark').use(frontMatter, () => {});

/** One line of a paragraph or a heading: its inline tokens, up to a line break, and its line in the file, counted from 1. */
interface Line {
  tokens: Token[];
  number: number;
}

/** The lines of a paragraph's or a heading's inline content. CommonMark joins a paragraph's lines into one block; a script's grammar is read line by line. */
function linesOf(inline: Token): Line[] {
  const first = (inline.map?.[0] ?? 0) + 1;
  const lines: Line[] = [];
  let tokens: Token[] = [];
  for (const t of inline.children ?? []) {
    if (t.type === 'softbreak' || t.type === 'hardbreak') {
      lines.push({ tokens, number: first + lines.length });
      tokens = [];
    } else {
      tokens.push(t);
    }
  }
  lines.push({ tokens, number: first + lines.length });
  return lines;
}

/**
 * The text of a line's inline tokens, written back as the script writes it, less an HTML
 * comment inside it. Its code spans are kept as written (`keep`), left out (`drop`) or
 * kept as their text alone (`text`), and its strong emphasis keeps its markers or not.
 */
function textOf(tokens: readonly Token[], codes: 'keep' | 'drop' | 'text', strong: boolean): string {
  let out = '';
  const links: Token[] = [];
  for (const t of tokens) {
    switch (t.type) {
      case 'text':
        out += t.content;
        break;
      case 'code_inline':
        out += codes === 'keep' ? `${t.markup}${t.content}${t.markup}` : codes === 'text' ? t.content : '';
        break;
      case 'strong_open':
      case 'strong_close':
        if (strong) out += t.markup;
        break;
      case 'em_open':
      case 'em_close':
        out += t.markup;
        break;
      case 'link_open':
        links.push(t);
        out += t.markup === 'autolink' ? '<' : '[';
        break;
      case 'link_close': {
        const open = links.pop();
        const title = open?.attrGet('title');
        out += open?.markup === 'autolink' ? '>' : `](${open?.attrGet('href') ?? ''}${title ? ` "${title}"` : ''})`;
        break;
      }
      case 'image':
        out += `![${t.content}](${t.attrGet('src') ?? ''})`;
        break;
      case 'html_inline':
        if (!t.content.startsWith('<!--')) out += t.content;
        break;
    }
  }
  return out;
}

/** A line as human prose: its code spans and strong emphasis's markers go, and its spaces collapse. */
function proseOf(tokens: readonly Token[]): string {
  return textOf(tokens, 'drop', false).replace(/\s+/g, ' ').trim();
}

/** A scrutiny bullet is read as human prose: emphasis markers go, code-span TEXT stays. */
function bulletText(tokens: readonly Token[]): string {
  return textOf(tokens, 'text', false).replace(/\s+/g, ' ').trim();
}

/** Every code span on a line, in order, as CommonMark reads it. */
function codesOf(tokens: readonly Token[]): string[] {
  return tokens.filter((t) => t.type === 'code_inline').map((t) => t.content.trim());
}

/** A line's tokens less the empty text tokens markdown-it leaves at its start. */
function leading(tokens: readonly Token[]): readonly Token[] {
  let i = 0;
  while (i < tokens.length && tokens[i].type === 'text' && !tokens[i].content.trim()) i++;
  return tokens.slice(i);
}

/** The tokens inside a line that is one strong emphasis and nothing else, such as a step's `**caption**`; null for any other line. */
function strongOnly(tokens: readonly Token[]): Token[] | null {
  const ts = [...leading(tokens)];
  while (ts.length && ts[ts.length - 1].type === 'text' && !ts[ts.length - 1].content.trim()) ts.pop();
  if (ts.length < 3 || ts[0].type !== 'strong_open' || ts[ts.length - 1].type !== 'strong_close') return null;
  // The opening marker's own close must end the line: `**a** and **b**` is two emphases.
  let depth = 0;
  for (let i = 0; i < ts.length; i++) {
    if (ts[i].type === 'strong_open') depth++;
    else if (ts[i].type === 'strong_close' && --depth === 0 && i !== ts.length - 1) return null;
  }
  return ts.slice(1, -1);
}

/** When a line opens with emphasis of `kind` around plain text, such as `**Start:**` or `_Prove:_`: that text, and the tokens after it. */
function leadLabel(tokens: readonly Token[], kind: 'strong' | 'em'): { label: string; rest: Token[] } | null {
  const ts = leading(tokens);
  if (ts[0]?.type !== `${kind}_open` || ts[1]?.type !== 'text' || ts[2]?.type !== `${kind}_close`) return null;
  return { label: ts[1].content, rest: ts.slice(3) };
}

/** Parse a `_Prove:_` / `_Fail if:_` line, after its label, into prose + (optional) machine assertion. */
function parseContract(tokens: readonly Token[], surface: SurfaceKind): Contract {
  const codes = codesOf(tokens);
  // The assertion is the LAST recognised code span; earlier spans stay in the prose.
  let assertion: Assertion | undefined;
  for (let i = codes.length - 1; i >= 0; i--) {
    const a = parseAssertion(codes[i], surface);
    if (a) {
      assertion = a;
      break;
    }
  }
  return { prose: proseOf(tokens), assertion, codes, raw: textOf(tokens, 'keep', true).trim() };
}

/** What kind of list a list item is in. */
type ListKind = 'ordered' | 'bullet';
const STEPS_TITLE = /^Steps\b/i;
const SCRUTINY_TITLE = /^Scrutiny\b/i;
const PROVE = /^Prove:$/i;
const FAIL_IF = /^Fail if:$/i;

/**
 * Read a script's front matter: each setting it gives, as text, and each key it names that
 * is not a setting. `auth` is accepted and dropped. Throws when the front matter is not YAML,
 * is not a map, or gives a setting a value that is not text.
 */
function readFrontMatter(yaml: string): { values: [SettingKey, string][]; unknown: string[] } {
  let data: unknown;
  try {
    data = parseYaml(yaml);
  } catch (e) {
    throw new Error(`demo script: the front matter is not YAML: ${(e as Error).message.split('\n')[0]}`);
  }
  if (data === null || data === undefined) return { values: [], unknown: [] };
  if (typeof data !== 'object' || Array.isArray(data)) throw new Error('demo script: the front matter is not a map of settings, such as "start: /"');
  const values: [SettingKey, string][] = [];
  const unknown: string[] = [];
  for (const [key, value] of Object.entries(data)) {
    if (!isSetting(key)) {
      unknown.push(key);
      continue;
    }
    if (key === 'auth') continue;
    if (value !== null && typeof value !== 'string') {
      const got = Array.isArray(value) ? 'a list' : typeof value === 'object' ? 'a map' : String(value);
      throw new Error(`demo script: \`${key}:\` in the front matter takes text, and got ${got}; quote the value to give it as text`);
    }
    values.push([key, value ?? '']);
  }
  return { values, unknown };
}

/**
 * Parse a demo-script markdown string into a `Demo`. Tolerant: unknown lines become
 * step description prose; a `_Prove:_` without a recognised assertion is kept as a
 * prose-only (manual) contract. Throws only when the document has no title, no steps,
 * or no start in a page script — the things the driver cannot run without — or when the
 * terminal setting names a size a terminal is not drawn at, the device setting names
 * neither a device nor a viewport size, the platform setting names no platform, a script
 * sets both a terminal and a platform, its front matter does not read as settings, or it
 * has front matter and also gives a setting in a bold line.
 */
export function parseDemoScript(source: string): Demo {
  // A byte-order mark, which some editors save a file with, is not the file's text, and
  // front matter and a heading are found only at its first character.
  const md = source.replace(/^\uFEFF/, '');
  const tokens = markdown.parse(md, {});
  const fm = tokens[0]?.type === 'front_matter' ? tokens[0] : undefined;
  let title = '';
  let start = '';
  let terminal: TerminalSpec | undefined;
  let device: DeviceSpec | undefined;
  let platform: Platform | undefined;
  const settingLines: SettingLine[] = [];
  const descParts: string[] = [];
  const steps: DemoStep[] = [];
  const scrutiny: string[] = [];

  const apply = (key: SettingKey, value: string, name: string): void => {
    switch (key) {
      case 'start':
        start = value.trim().replace(/^`|`$/g, '').trim();
        break;
      case 'terminal':
        terminal = parseTerminalSpec(value, name);
        break;
      case 'device':
        device = parseDeviceSpec(value, name);
        break;
      case 'platform':
        platform = parsePlatform(value, name);
        break;
      case 'auth':
        break; // generic-dialect field; auth is arranged by the caller
    }
  };

  let unknownSettings: string[] = [];
  if (fm) {
    // markdown-it-front-matter closes an unclosed block at the end of the file.
    const close = md.split(/\r?\n/)[(fm.map?.[1] ?? 1) - 1] ?? '';
    if ((fm.map?.[1] ?? 0) < 2 || !/^(-{3,}|\.{3})\s*$/.test(close)) {
      throw new Error('demo script: the front matter that opens on line 1 is never closed; end it with a line of ---');
    }
    const read = readFrontMatter(String(fm.meta));
    for (const [key, value] of read.values) apply(key, value, `\`${key}:\``);
    unknownSettings = read.unknown;
  }
  const name = (key: SettingKey): string => (fm ? `\`${key}:\`` : boldSetting(key));

  // Every `##` heading switches section: `Steps` and `Scrutiny` are consumed, anything
  // else is ignored until the next heading. That is what keeps a trailing `## Scrutiny`
  // out of the last step's description, and it also means prose under some other
  // pre-Steps heading is NOT taken as cover subtitle — only the free prose directly
  // under the title is.
  type Section = 'head' | 'steps' | 'scrutiny' | 'ignored';
  let section: Section = 'head';
  let cur: DemoStep | null = null;
  const pushDesc = (s: string): void => {
    if (!cur) return;
    cur.description = cur.description ? `${cur.description} ${s}` : s;
  };

  const readHeadLine = (line: Line): void => {
    const lead = leadLabel(line.tokens, 'strong');
    // A bold setting line's label is a setting's name and a colon, in any letter case.
    const label = lead?.label.endsWith(':') ? lead.label.slice(0, -1).toLowerCase() : undefined;
    const key = label !== undefined && isSetting(label) ? label : undefined;
    if (lead && key) {
      const value = textOf(lead.rest, 'keep', true).trim();
      // A start line with no value has always been read as prose.
      if (key !== 'start' || value) {
        if (fm) throw new Error(`demo script: line ${line.number} gives ${boldSetting(key)} in the script's body, and the script has front matter; give \`${key}:\` in the front matter instead`);
        settingLines.push({ key, line: line.number });
        apply(key, value, boldSetting(key));
        return;
      }
    }
    // Prose between the header and ## Steps → the description.
    const text = textOf(line.tokens, 'keep', true).trim();
    if (text) descParts.push(text);
  };

  const readStepLine = (line: Line, opensItem: ListKind | null): void => {
    const caption = opensItem === 'ordered' ? strongOnly(line.tokens) : null;
    if (caption) {
      cur = { index: steps.length + 1, narration: textOf(caption, 'keep', true).trim(), actions: [], description: '', droppedCodes: [] };
      steps.push(cur);
      return;
    }
    if (!cur || !textOf(line.tokens, 'keep', true).trim()) return;

    // Every setting is read before `## Steps`, so the surface is settled by now.
    const surface: SurfaceKind = terminal ? 'terminal' : platform === 'iOS' ? 'ios' : 'page';
    const contract = leadLabel(line.tokens, 'em');
    if (contract && PROVE.test(contract.label)) {
      cur.prove = parseContract(contract.rest, surface);
      return;
    }
    if (contract && FAIL_IF.test(contract.label)) {
      cur.failIf = parseContract(contract.rest, surface);
      return;
    }

    // Any inline-code action directives on this line?
    const codes = codesOf(line.tokens);
    const actions = codes.map((c) => parseAction(c, surface)).filter((a): a is DemoAction => a !== null);
    // Spans that are not directives: usually prose citing a selector or a URL, but
    // a typo'd verb is indistinguishable here — keep them for the linter to judge.
    for (const c of codes) {
      if (parseAction(c, surface) === null) cur.droppedCodes.push(c);
    }
    if (actions.length) {
      cur.actions.push(...actions);
      // Keep any non-directive prose on the same line as description.
      const prose = proseOf(line.tokens);
      if (prose) pushDesc(prose);
      return;
    }

    pushDesc(proseOf(line.tokens));
  };

  const readLine = (line: Line, opensItem: ListKind | null): void => {
    if (section === 'head') {
      readHeadLine(line);
    } else if (section === 'scrutiny') {
      if (opensItem === 'bullet') {
        scrutiny.push(bulletText(line.tokens));
      } else if (scrutiny.length) {
        // A wrapped bullet continues the item above it.
        scrutiny[scrutiny.length - 1] = `${scrutiny[scrutiny.length - 1]} ${bulletText(line.tokens)}`.trim();
      }
    } else if (section === 'steps') {
      readStepLine(line, opensItem);
    }
  };

  // Only paragraphs and headings are read. A fenced or indented code block and an HTML
  // block are literal text in CommonMark, so nothing in one is a step, an action, a check
  // or a setting.
  const lists: ListKind[] = [];
  let item: ListKind | null = null;
  for (let i = 0; i < tokens.length; i++) {
    const t = tokens[i];
    // A list item's first block, when it is a paragraph, is what may open a step or a bullet.
    const opensItem = item;
    item = null;
    switch (t.type) {
      case 'ordered_list_open':
        lists.push('ordered');
        break;
      case 'bullet_list_open':
        lists.push('bullet');
        break;
      case 'ordered_list_close':
      case 'bullet_list_close':
        lists.pop();
        break;
      case 'list_item_open':
        item = lists[lists.length - 1] ?? null;
        break;
      case 'heading_open': {
        const inline = tokens[i + 1];
        if (t.tag === 'h2') {
          const heading = textOf(inline.children ?? [], 'keep', true).trim();
          section = STEPS_TITLE.test(heading) ? 'steps' : SCRUTINY_TITLE.test(heading) ? 'scrutiny' : 'ignored';
          cur = null;
        } else if (t.tag === 'h1' && section === 'head') {
          if (!title) title = textOf(inline.children ?? [], 'keep', true).trim().replace(/^Demo:\s*/i, '').trim();
        } else {
          for (const line of linesOf(inline)) readLine(line, null);
        }
        break;
      }
      case 'paragraph_open': {
        const [first, ...rest] = linesOf(tokens[i + 1]);
        readLine(first, opensItem);
        for (const line of rest) readLine(line, null);
        break;
      }
    }
  }

  if (!title) throw new Error('demo script: missing "# Demo: <title>" heading');
  if (terminal && platform) throw new Error(`demo script: a script drives one surface; declare ${name('terminal')} for a terminal or ${name('platform')} for an app on its simulator, not both`);
  if (!start && !terminal && !platform) {
    const unread = unknownSettings.length ? `; the front matter names ${unknownSettings.map((k) => `"${k}"`).join(', ')}, which is not a setting` : '';
    throw new Error(`demo script: missing "start:" in the front matter (or "terminal:" for a terminal script, or "platform: iOS" for an iOS app)${unread}`);
  }
  if (steps.length === 0) throw new Error('demo script: no steps found under "## Steps"');

  return {
    title,
    start,
    description: descParts.join(' ').replace(/\s+/g, ' ').trim(),
    steps,
    scrutiny,
    ...(terminal ? { terminal } : {}),
    ...(device ? { device } : {}),
    ...(platform ? { platform } : {}),
    ...(settingLines.length ? { settingLines } : {}),
    ...(unknownSettings.length ? { unknownSettings } : {}),
  };
}

/**
 * File-safe form of a demo script's BASENAME, used to name its MP4 and captures dir.
 *
 * Deliberately NOT `slugify`: a script is often named after the thing it demos (an id
 * or version that may contain dots, e.g. `checkout.v2.md`), and slugify would flatten
 * the dots and break the mapping from artifact back to source. Dots, dashes and
 * underscores survive; everything else collapses.
 */
export function outputSlug(basename: string): string {
  return basename
    .replace(/[^A-Za-z0-9._-]+/g, '-')
    .replace(/^[-.]+|-+$/g, '')
    .toLowerCase();
}

/** URL/file-safe slug of a title: lowercased, non-alphanumeric runs → '-', trimmed. */
export function slugify(title: string): string {
  return title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}
