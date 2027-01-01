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
// ── Grammar (see demos/sample.md and demos/terminal.md for worked examples) ──
//
//   # Demo: <title>            (or "# <title>")
//   **Start:** `<url path + query>`        (a page script)
//   **Device:** <device name> or <width>x<height>   (a page script; optional, 1280x900 by default)
//   **Terminal:** <cols>x<rows>            (a terminal script; the size is optional)
//   **Platform:** iOS                      (an iOS app script)
//   **Auth:** yes|no           (optional; accepted and ignored — see below)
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
// A fenced code block, between two lines of ``` or ~~~ as CommonMark reads them, is an
// example: nothing in it is read, as a directive, an assertion, a heading, a step or
// prose. Its opening fence can follow the marker of a list item or a quote, and its closing
// fence sits inside the same quotes, so a quoted fence in an unquoted block is the block's
// text. A step keeps its blocks, with their lines, for the linter. A block no fence
// closes runs to the script's end, as it does in CommonMark. An indented code block is
// not set apart: a step's lines are list-item content, whose indent varies.
//
// ── Three surfaces ──
//
// A page script drives an app in a browser page, and its `**Start:**` path is joined
// onto the app's origin. A script that declares `**Terminal:**` drives a bash session in
// the engine's own terminal instead, and needs no `**Start:**`. A script that declares
// `**Platform:** iOS` drives an iOS app on a simulator, the app its caller names, so it
// needs no `**Start:**` either. Each surface has its own actions and assertions, and the
// parser reads only the declared surface's. `wait` and `press` are actions of all three,
// and `press` reads its keys the same way on each. An iOS app script reads a page
// script's actions and assertions with a page script's grammar, less those that have no
// meaning on a device: `goto`, `resize`, `focused` and `eval`. A directive or an
// assertion of another surface stays prose, as any unrecognised code span does, and the
// linter reports it. So does a directive that lacks what its verb needs, such as a `click`
// with no target or a `wait` with no number of milliseconds.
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
// A draft in the generic `demo:capture` format — an `**Auth:**` line, a `## Scrutiny`
// section, and `_Prove:_`/`_Fail if:_` as prose with no machine assertion — parses and
// runs as-is (its steps record manual proofs). Adapting it is additive: add actions and
// assertions, never restructure the file. Two generic constructs are handled explicitly:
//
//   • `**Auth:**` is accepted and dropped, so it never lands in the cover subtitle.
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

/** The terminal a `**Terminal:**` line with no size gets. */
export const DEFAULT_TERMINAL: TerminalSpec = { cols: 100, rows: 30 };
/** The columns and rows a `**Terminal:**` size may name. Every size in range is drawn whole in a capture. */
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

/** What a `**Device:**` line names: a device as Playwright's registry names it, or a viewport size. */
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

/** A fenced code block in a step: an example, which nothing runs. */
export interface CodeBlock {
  /** The line its opening fence is on, counted from 1. */
  line: number;
  /** The lines between its fences, as the block holds them: without the markers of the quotes it sits in. */
  lines: { line: number; text: string }[];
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
  /** The line each of droppedCodes is on, counted from 1, at the same index. Set when the step was parsed from a script. */
  droppedLines?: number[];
  /** The step's fenced code blocks. Set when the step was parsed from a script. */
  codeBlocks?: CodeBlock[];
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
  /** Set when the script declares `**Terminal:**`: its steps drive a shell in a terminal of this size, not a page. */
  terminal?: TerminalSpec;
  /** Set when the script declares `**Device:**`: the device a page script's captures emulate. A terminal or iOS app script's captures ignore it. */
  device?: DeviceSpec;
  /** Set when the script declares `**Platform:** iOS`: its steps drive an iOS app on a simulator, not a page. */
  platform?: Platform;
  /** Set when a fenced code block is never closed: the line its opening fence is on. Every line after it is the block's. */
  unclosedFence?: number;
  /** Set when the demo was read from its script's file (loadDemo in script-file.ts): the file's path and the SHA-256 of the bytes it was parsed from. */
  scriptFile?: { path: string; sha256: string };
}

/** A platform a `**Platform:**` line may name. */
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

/** Pull every inline-code span `` `...` `` out of a line, in order. */
export function inlineCodes(line: string): string[] {
  const out: string[] = [];
  const re = /`([^`]+)`/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(line)) !== null) out.push(m[1].trim());
  return out;
}

/** Strip every inline-code span and surrounding markdown emphasis from a line → plain prose. */
function proseOf(line: string): string {
  return line
    .replace(/`[^`]+`/g, '')
    .replace(/\*\*/g, '')
    .replace(/^[-*]\s+/, '')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Parse one action directive of `surface`: on a page, `goto /x`, `waitFor #y`,
 * `waitForText #z ~ hi`, `wait 500`, `click #b`, `type #i ~ hello`, `press Shift+Tab`,
 * `resize 1280x800`; in a terminal, `run ls -la`, `press ArrowDown "text" Enter`,
 * `waitForScreen /ready/`, `wait 500`; in an iOS app, a page's, less `goto` and `resize`,
 * such as `click add` or `type new-task ~ hello`. Returns null for anything else: another
 * surface's verbs, and a verb without what it acts on, such as `click` with no target or
 * `wait` with no number.
 */
export function parseAction(code: string, surface: SurfaceKind = 'page'): DemoAction | null {
  const raw = code.trim();
  const sp = raw.indexOf(' ');
  const verb = (sp === -1 ? raw : raw.slice(0, sp)) as string;
  if (!SURFACE_VOCABULARY[surface].verbs.includes(verb as ActionVerb)) return null;
  const rest = sp === -1 ? '' : raw.slice(sp + 1).trim();
  if (verb === 'wait') {
    const ms = rest ? Number(rest) : NaN;
    return Number.isFinite(ms) ? { verb, target: rest, ms, raw } : null;
  }
  if (verb === 'waitForText' || verb === 'type') {
    const [sel, ...matchParts] = rest.split(' ~ ');
    return sel.trim() ? { verb, target: sel.trim(), text: matchParts.join(' ~ ').trim(), raw } : null;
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
  // goto, waitFor, click and scroll: the path or the element they act on.
  return rest ? { verb: verb as ActionVerb, target: rest, raw } : null;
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
 * Read a `**Terminal:**` line's value: empty for the default size, else `<cols>x<rows>`.
 * Throws on anything else, and on a size outside the range a terminal is drawn at.
 */
export function parseTerminalSpec(value: string): TerminalSpec {
  const v = value.replace(/`/g, '').trim();
  if (!v) return { ...DEFAULT_TERMINAL };
  const m = v.match(/^(\d+)\s*[x×]\s*(\d+)$/i);
  if (!m) throw new Error(`demo script: **Terminal:** takes an optional size, <cols>x<rows> (got "${v}")`);
  const [cols, rows] = [Number(m[1]), Number(m[2])];
  if (cols < TERMINAL_COLS.min || cols > TERMINAL_COLS.max || rows < TERMINAL_ROWS.min || rows > TERMINAL_ROWS.max) {
    throw new Error(
      `demo script: **Terminal:** ${cols}x${rows} is out of range; a terminal is ${TERMINAL_COLS.min} to ${TERMINAL_COLS.max} columns by ${TERMINAL_ROWS.min} to ${TERMINAL_ROWS.max} rows`,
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
 * Read a `**Platform:**` line's value: a platform PLATFORMS holds, in any letter case.
 * Throws on anything else.
 */
export function parsePlatform(value: string): Platform {
  const v = value.replace(/`/g, '').trim();
  const platform = PLATFORMS.find((p) => p.toLowerCase() === v.toLowerCase());
  if (!platform) throw new Error(`demo script: **Platform:** takes ${PLATFORMS.join(' or ')}, for an app on its simulator (got "${v}")`);
  return platform;
}

/**
 * Read a `**Device:**` line's value: a viewport size when it starts with a digit, else a
 * device's name, kept as written. Throws on an empty value, and on a size that
 * parseViewportSize refuses.
 */
export function parseDeviceSpec(value: string): DeviceSpec {
  const v = value.replace(/`/g, '').trim();
  if (/^\d/.test(v)) {
    const viewport = parseViewportSize(v);
    if (viewport) return { viewport };
  } else if (v) {
    return { name: v };
  }
  throw new Error(`demo script: **Device:** takes a device Playwright names, such as "iPhone 15", or a size, ${VIEWPORT_SIZE_FORM} (got "${v}")`);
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

/** Why a `**Device:**` name that `names` does not hold is refused, naming the three of `names` nearest to it. */
export function unknownDevice(written: string, names: readonly string[]): string {
  const near = names
    .map((name) => ({ name, distance: editDistance(written.toLowerCase(), name.toLowerCase()) }))
    .sort((a, b) => a.distance - b.distance)
    .slice(0, 3)
    .map((n) => `"${n.name}"`);
  return `**Device:** "${written}" is not a device Playwright describes${near.length ? `; the nearest it describes are ${near.join(', ')}` : ''}`;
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

/** Parse a `_Prove:_` / `_Fail if:_` line into prose + (optional) machine assertion. */
function parseContract(body: string, surface: SurfaceKind): Contract {
  const codes = inlineCodes(body);
  // The assertion is the LAST recognised code span; earlier spans stay in the prose.
  let assertion: Assertion | undefined;
  for (let i = codes.length - 1; i >= 0; i--) {
    const a = parseAssertion(codes[i], surface);
    if (a) {
      assertion = a;
      break;
    }
  }
  return { prose: proseOf(body), assertion, codes, raw: body };
}

const H1 = /^#\s+(?:Demo:\s*)?(.+)$/i;
const START = /^\*\*Start:\*\*\s*(.+)$/i;
const TERMINAL = /^\*\*Terminal:\*\*\s*(.*)$/i;
const DEVICE = /^\*\*Device:\*\*\s*(.*)$/i;
const PLATFORM = /^\*\*Platform:\*\*\s*(.*)$/i;
/** Generic-dialect header line; accepted so it never lands in the cover subtitle. */
const AUTH = /^\*\*Auth:\*\*/i;
/** A `##` section heading (`###` and deeper stay prose). */
const SECTION = /^##\s+(.+?)\s*$/;
const STEPS_TITLE = /^Steps\b/i;
const SCRUTINY_TITLE = /^Scrutiny\b/i;
const STEP_ITEM = /^\d+\.\s+\*\*(.+?)\*\*\s*$/;
const BULLET = /^[-*]\s+(.+)$/;
const PROVE = /^_Prove:_\s*(.*)$/i;
const FAIL_IF = /^_Fail if:_\s*(.*)$/i;
/** A fence that opens a code block: three or more backticks or tildes, and an info string, which after backticks holds none. */
const FENCE_OPEN = /^(`{3,}|~{3,})(.*)$/;
/** The markers of the list items and block quotes a line opens or continues, which a fence can follow. */
const CONTAINER_MARKERS = /^(?:(?:[-*+]|\d{1,9}[.)])\s+|>\s*)*/;
const QUOTE_MARKER = /^\s*>\s?/;

/** The code block `line` opens: the fence it opens with and the number of quotes it sits in, or null when it opens none. The block can open a list item or a quote. */
function openingFence(line: string): { mark: string; quotes: number } | null {
  const prefix = line.match(CONTAINER_MARKERS)?.[0] ?? '';
  const m = line.slice(prefix.length).match(FENCE_OPEN);
  return m && !(m[1][0] === '`' && m[2].includes('`')) ? { mark: m[1], quotes: prefix.split('>').length - 1 } : null;
}

/** `line` without the markers of the first `quotes` quotes it opens with: the line as a block inside that many quotes holds it. */
function withinQuotes(line: string, quotes: number): string {
  let rest = line;
  for (let n = 0; n < quotes && QUOTE_MARKER.test(rest); n++) rest = rest.replace(QUOTE_MARKER, '');
  return rest;
}

/** Whether `line` closes the code block `fence` opened inside `quotes` quotes: every one of those quotes' markers, then a run of its character at least as long, and nothing else. A `>` past them is the block's own text, and a fence short of them leaves the block open. */
function closesFence(line: string, fence: string, quotes: number): boolean {
  let rest = line;
  for (let n = 0; n < quotes; n++) {
    if (!QUOTE_MARKER.test(rest)) return false;
    rest = rest.replace(QUOTE_MARKER, '');
  }
  rest = rest.trim();
  return rest.length >= fence.length && [...rest].every((c) => c === fence[0]);
}

/** A scrutiny bullet is read as human prose: markers and emphasis go, code-span TEXT stays. */
function bulletText(s: string): string {
  return s
    .replace(/^[-*]\s+/, '')
    .replace(/\*\*/g, '')
    .replace(/`/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Parse a demo-script markdown string into a `Demo`. Tolerant: unknown lines become
 * step description prose; a `_Prove:_` without a recognised assertion is kept as a
 * prose-only (manual) contract. Throws only when the document has no title, no steps,
 * or no `**Start:**` in a page script — the things the driver cannot run without — or
 * when `**Terminal:**` names a size a terminal is not drawn at, `**Device:**` names
 * neither a device nor a viewport size, `**Platform:**` names no platform, or a script
 * declares both `**Terminal:**` and `**Platform:**`.
 */
export function parseDemoScript(md: string): Demo {
  const lines = md.split(/\r?\n/);
  let title = '';
  let start = '';
  let terminal: TerminalSpec | undefined;
  let device: DeviceSpec | undefined;
  let platform: Platform | undefined;
  const descParts: string[] = [];
  const steps: DemoStep[] = [];
  const scrutiny: string[] = [];

  // Every `##` heading switches section: `Steps` and `Scrutiny` are consumed, anything
  // else is ignored until the next heading. That is what keeps a trailing `## Scrutiny`
  // out of the last step's description, and it also means prose under some other
  // pre-Steps heading is NOT taken as cover subtitle — only the free prose directly
  // under the title is.
  type Section = 'head' | 'steps' | 'scrutiny' | 'ignored';
  let section: Section = 'head';
  let cur: DemoStep | null = null;
  /** The fence the code block the loop is in opened with, the line it is on, and the step it belongs to, if any. */
  let fence: { mark: string; quotes: number; line: number; block: CodeBlock | null } | null = null;
  const pushDesc = (s: string): void => {
    if (!cur) return;
    cur.description = cur.description ? `${cur.description} ${s}` : s;
  };

  for (const [i, rawLine] of lines.entries()) {
    const line = rawLine.trim();
    const lineNo = i + 1;

    if (fence) {
      if (closesFence(line, fence.mark, fence.quotes)) fence = null;
      else fence.block?.lines.push({ line: lineNo, text: withinQuotes(rawLine, fence.quotes) });
      continue;
    }
    const opened = openingFence(line);
    if (opened) {
      const block: CodeBlock | null = section === 'steps' && cur ? { line: lineNo, lines: [] } : null;
      if (block) cur?.codeBlocks?.push(block);
      fence = { ...opened, line: lineNo, block };
      continue;
    }

    const sec = line.match(SECTION);
    if (sec) {
      const heading = sec[1].trim();
      section = STEPS_TITLE.test(heading) ? 'steps' : SCRUTINY_TITLE.test(heading) ? 'scrutiny' : 'ignored';
      cur = null;
      continue;
    }

    if (section === 'head') {
      if (!title) {
        const h = line.match(H1);
        if (h) {
          title = h[1].trim();
          continue;
        }
      }
      const s = line.match(START);
      if (s) {
        start = s[1].trim().replace(/^`|`$/g, '').trim();
        continue;
      }
      const t = line.match(TERMINAL);
      if (t) {
        terminal = parseTerminalSpec(t[1]);
        continue;
      }
      const dv = line.match(DEVICE);
      if (dv) {
        device = parseDeviceSpec(dv[1]);
        continue;
      }
      const pf = line.match(PLATFORM);
      if (pf) {
        platform = parsePlatform(pf[1]);
        continue;
      }
      if (AUTH.test(line)) continue; // generic-dialect field; auth is arranged by the caller
      // Prose between the header and ## Steps → the description (skip the title line).
      if (line && !H1.test(line)) descParts.push(line);
      continue;
    }

    if (section === 'scrutiny') {
      const b = line.match(BULLET);
      if (b) {
        scrutiny.push(bulletText(b[1]));
      } else if (line && scrutiny.length) {
        // A wrapped bullet continues the item above it.
        scrutiny[scrutiny.length - 1] = `${scrutiny[scrutiny.length - 1]} ${bulletText(line)}`.trim();
      }
      continue;
    }

    if (section === 'ignored') continue;

    // Inside the steps section.
    const item = line.match(STEP_ITEM);
    if (item) {
      cur = { index: steps.length + 1, narration: item[1].trim(), actions: [], description: '', droppedCodes: [], droppedLines: [], codeBlocks: [] };
      steps.push(cur);
      continue;
    }
    if (!cur || !line) continue;

    // Every head line comes before `## Steps`, so the surface is settled by now.
    const surface: SurfaceKind = terminal ? 'terminal' : platform === 'iOS' ? 'ios' : 'page';
    const pv = line.match(PROVE);
    if (pv) {
      cur.prove = parseContract(pv[1], surface);
      continue;
    }
    const fi = line.match(FAIL_IF);
    if (fi) {
      cur.failIf = parseContract(fi[1], surface);
      continue;
    }

    // Any inline-code action directives on this line?
    const codes = inlineCodes(line);
    const actions = codes.map((c) => parseAction(c, surface)).filter((a): a is DemoAction => a !== null);
    // Spans that are not directives: usually prose citing a selector or a URL, but
    // a typo'd verb is indistinguishable here — keep them for the linter to judge.
    for (const c of codes) {
      if (parseAction(c, surface) !== null) continue;
      cur.droppedCodes.push(c);
      cur.droppedLines?.push(lineNo);
    }
    if (actions.length) {
      cur.actions.push(...actions);
      // Keep any non-directive prose on the same line as description.
      const prose = proseOf(line);
      if (prose) pushDesc(prose);
      continue;
    }

    pushDesc(proseOf(line));
  }

  if (!title) throw new Error('demo script: missing "# Demo: <title>" heading');
  if (terminal && platform) throw new Error('demo script: a script drives one surface; declare **Terminal:** for a terminal or **Platform:** for an app on its simulator, not both');
  if (!start && !terminal && !platform) throw new Error('demo script: missing "**Start:** <url>" (or "**Terminal:**" for a terminal script, or "**Platform:** iOS" for an iOS app)');
  if (steps.length === 0) {
    const unclosed = fence ? ` (the code block that opens on line ${fence.line} is never closed, so every line after it is code)` : '';
    throw new Error(`demo script: no steps found under "## Steps"${unclosed}`);
  }

  return {
    title,
    start,
    description: descParts.join(' ').replace(/\s+/g, ' ').trim(),
    steps,
    scrutiny,
    ...(terminal ? { terminal } : {}),
    ...(device ? { device } : {}),
    ...(platform ? { platform } : {}),
    ...(fence ? { unclosedFence: fence.line } : {}),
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
