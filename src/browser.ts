// Browser-driving primitives shared by the capture drivers: the synthetic pointer and
// its human-paced glide helpers, the action runner that executes a parsed directive, the
// assertion evaluator that checks a `_Prove:_` / `_Fail if:_` contract against the live
// DOM, terminal or iOS app, the step runner that runs one demo step's actions and then
// checks its proof, and connectSurface and openSurface, which bring up what a script
// drives: the app at its start path, past Vercel's sign-in when the app is behind it
// (vercel.ts), the engine's own terminal (terminal.ts), or an iOS app on a simulator
// (ios.ts). contextOptions, videoFrame and lastViewport say what page a capture drives a
// script in: the device the script names, the frame its video is filmed in, and the
// viewport its last step leaves. launchChromium starts the browser a capture drives, and
// names the fetch of the build it finds missing.
//
// The pointer is a DOM element the engine moves, so a click or a keystroke reads on
// screen in the walkthrough recording (a real Playwright click leaves no visible cursor).
// It is drawn in the chrome's layer (overlay.ts), so it shows above a dialog it clicks in.
// The still-frame and screenshot paths skip it and drive the page directly, for speed and
// determinism. A terminal needs no pointer: what is typed shows where the shell echoes it.
// Nor does a page's `press`: its keys go wherever the page's focus is, and where keys
// move focus the browser draws the page's own focus ring, unless the page's style hides it.
// An iOS app's page draws the pointer as a touch, which glides to where a step taps.

import { createRequire } from 'node:module';
import { chromium, devices, type Browser, type BrowserContextOptions, type Page } from 'playwright';
import { compareCount, deviceName, matchText, settingName, surfaceOf, unknownDevice, type Assertion, type Demo, type DemoAction, type DemoStep, type Matcher, type ViewportSize } from './demo-script.ts';
import { pressKeys } from './keyboard.ts';
import { openTerminal, hasTerminalSession, terminalRun, terminalPress, terminalWaitForScreen, checkTerminalAssertion } from './terminal.ts';
import { connectIosApp, showIosApp, hasIosApp, runIosAction, checkIosAssertion } from './ios.ts';
import { passVercelSignIn, stopAtVercelSignIn } from './vercel.ts';
import { chromeLayer, raiseChrome } from './overlay.ts';

/** The viewport a script that names no device is driven at, and every terminal or iOS app script's frame. */
export const VIEWPORT = { width: 1280, height: 900 };
export const ACTION_TIMEOUT = 15000; // per waitFor/waitForText/click/type, and a terminal's waitForScreen
export const PROVE_TIMEOUT = 10000; // how long a `_Prove:_` assertion is polled before failing, and a check that throws is tried again
export const COMMAND_TIMEOUT = 60000; // how long a terminal `run` waits for its command to settle
const POLL_MS = 200;
const GLIDE_MS = 480; // pointer travel time; matches the CSS transition below
const TYPE_DELAY_MS = 55; // per keystroke in humanized typing
const KEY_PAUSE_MS = 400; // between the keys a `press` presses, in humanized driving
const READ_PAUSE_MS = 1000; // once a `press`, a terminal `run` or a `resize` is done, in humanized driving, so its effect reads

export const sleep = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms));

export function joinUrl(base: string, pathAndQuery: string): string {
  return base.replace(/\/$/, '') + (pathAndQuery.startsWith('/') ? '' : '/') + pathAndQuery;
}

/**
 * Chromium's setuid/namespace sandbox cannot start as root, so a rootful container has
 * to disable it. Localhost content on a dev box makes the practical risk low, but it is
 * still a real sandbox removal, so it is opt-in rather than unconditional:
 *
 *   uid 0            no sandbox is possible — drop it, or Chromium will not start
 *   PW_NO_SANDBOX=1  explicit opt-out where the sandbox cannot work (a container with
 *                    no CAP_SYS_ADMIN, a locked-down userns)
 *
 * Everywhere else the sandbox stays on.
 */
export function chromiumLaunchArgs(): string[] {
  const rootful = process.getuid?.() === 0;
  return rootful || process.env.PW_NO_SANDBOX === '1' ? ['--no-sandbox'] : [];
}

/**
 * Launch Chromium for a capture, headless unless `headed`, with chromiumLaunchArgs. When
 * the build the launch needs is missing, the error names the command that fetches it for
 * the Playwright the engine runs, at that Playwright's version: the headless shell, or
 * Chromium itself for a headed launch. Playwright's own error names `npx playwright
 * install`, which, where no Playwright is installed, fetches the newest Playwright, whose
 * builds can differ from the ones this one looks for. A missing build is told by the words
 * of Playwright's error, as Playwright's own tools tell it.
 */
export async function launchChromium(headed = false): Promise<Browser> {
  try {
    return await chromium.launch({ headless: !headed, args: chromiumLaunchArgs() });
  } catch (e) {
    const missing = /Executable doesn't exist at ([^\r\n]+)/.exec((e as Error).message);
    if (!missing) throw e;
    const { version } = createRequire(import.meta.url)('playwright/package.json') as { version: string };
    throw new Error(
      `no Chromium build at ${missing[1].trim()}, where Playwright ${version} looks for one — fetch it once with ` +
        `\`npx playwright@${version} install ${headed ? 'chromium' : 'chromium-headless-shell'}\`, adding --with-deps on a bare host.`,
    );
  }
}

/**
 * The options a capture of `demo` makes its browser context with. A device a page script
 * names is emulated as Playwright's registry describes it: its viewport, screen, scale
 * factor and user agent, and whether it is a mobile device and has touch. A size is that
 * viewport at scale 1, with no touch. A page script that names no device, and every
 * terminal or iOS app script, gets VIEWPORT. Throws when the name is not in the registry,
 * before anything is started.
 */
export function contextOptions(demo: Demo): BrowserContextOptions {
  const device = surfaceOf(demo) === 'page' ? demo.device : undefined;
  if (!device) return { viewport: { ...VIEWPORT } };
  if ('viewport' in device) return { viewport: { ...device.viewport } };
  const names = Object.keys(devices);
  const name = deviceName(device.name, names);
  if (!name) throw new Error(`demo script: ${unknownDevice(device.name, names, settingName(demo, 'device'))}`);
  // Captures drive Chromium whatever browser the device ships with.
  const { defaultBrowserType: _browser, viewport, ...rest } = devices[name];
  return { ...rest, viewport: { ...viewport } };
}

/** Each viewport `demo` shows, in order: the one it starts at, and the size each `resize` names. */
function viewportSizes(demo: Demo): ViewportSize[] {
  return [contextOptions(demo).viewport as ViewportSize, ...demo.steps.flatMap((s) => s.actions.flatMap((a) => (a.size ? [a.size] : [])))];
}

/**
 * The frame a video of `demo` is filmed in: as wide as the widest viewport the script
 * shows and as tall as the tallest, counting the one it starts at and each `resize`. A
 * recording draws a viewport smaller than its frame at the frame's top-left corner, on
 * gray, and the still-frame assembly lays out a smaller frame the same way.
 */
export function videoFrame(demo: Demo): ViewportSize {
  const sizes = viewportSizes(demo);
  return { width: Math.max(...sizes.map((s) => s.width)), height: Math.max(...sizes.map((s) => s.height)) };
}

/**
 * The viewport `demo`'s last step leaves: the size its last `resize` names, or the one it
 * starts at. A capture runs every action of every step, whatever its proof, so the last
 * size named is the last one set.
 */
export function lastViewport(demo: Demo): ViewportSize {
  return viewportSizes(demo).at(-1) as ViewportSize;
}

/**
 * Init script (re-run on every navigation) that installs the pointer's `window.__ss` API in
 * the top frame. The pointer is drawn by its first move, so a page that no step points at
 * shows none. An init script runs in each child frame too, where nothing moves a pointer,
 * so a child frame gets neither the API nor a pointer.
 */
const POINTER_INIT = `(() => {
  if (window.top !== window || window.__ss_installed) return; window.__ss_installed = true;
  const chrome = ${chromeLayer};
  const sheet = () => {
    if (document.getElementById('__ss_pointer_style__')) return;
    const style = document.createElement('style');
    style.id = '__ss_pointer_style__';
    style.textContent =
      '#__ss_pointer__{position:fixed;z-index:2147483646;width:24px;height:24px;margin:-3px 0 0 -3px;' +
      'pointer-events:none;left:50%;top:45%;filter:drop-shadow(0 2px 3px rgba(0,0,0,.45));' +
      'transition:left ${GLIDE_MS}ms cubic-bezier(.22,.61,.36,1),top ${GLIDE_MS}ms cubic-bezier(.22,.61,.36,1);}' +
      '.__ss_ripple__{position:fixed;z-index:2147483645;width:16px;height:16px;margin:-8px 0 0 -8px;border-radius:50%;' +
      'pointer-events:none;background:rgba(106,208,138,.55);animation:__ss_r .55s ease-out forwards}' +
      '@keyframes __ss_r{from{transform:scale(.3);opacity:.9}to{transform:scale(3.6);opacity:0}}';
    document.head.appendChild(style);
  };
  const build = () => {
    if (document.getElementById('__ss_pointer__')) return;
    sheet();
    const p = document.createElement('div');
    p.id = '__ss_pointer__';
    p.innerHTML = '<svg width="24" height="24" viewBox="0 0 24 24" fill="none">' +
      '<path d="M3 2l7 18 2.9-7.4L20 9.7 3 2z" fill="#fff" stroke="#111" stroke-width="1.3" stroke-linejoin="round"/></svg>';
    chrome().appendChild(p);
    // Its style is computed here, at its start, so that its first move glides from there.
    getComputedStyle(p).left;
  };
  window.__ss = {
    moveTo(x, y) { if (!document.body) return; build(); const el = document.getElementById('__ss_pointer__'); el.style.left = x + 'px'; el.style.top = y + 'px'; },
    ripple(x, y) { if (!document.body) return; sheet(); const r = document.createElement('div'); r.className = '__ss_ripple__'; r.style.left = x + 'px'; r.style.top = y + 'px'; chrome().appendChild(r); setTimeout(() => r.remove(), 560); },
  };
})()`;

/** The elements the pointer draws in a page: the pointer and its ripples. */
export const POINTER_CHROME = '#__ss_pointer__,.__ss_ripple__';

/** The pages the pointer is registered in. */
const pointed = new WeakSet<Page>();

/** Register the pointer so every navigation re-installs it. Call once, before the first goto. */
export async function installPointer(page: Page): Promise<void> {
  await page.addInitScript(POINTER_INIT);
  pointed.add(page);
}

/** Move the pointer to a viewport coordinate and wait for the CSS glide to settle. */
export async function glideTo(page: Page, x: number, y: number): Promise<void> {
  await page.evaluate(({ x, y }) => (window as unknown as { __ss?: { moveTo(x: number, y: number): void } }).__ss?.moveTo(x, y), { x, y });
  await page.waitForTimeout(GLIDE_MS + 40);
}

/** Glide the pointer to a viewport coordinate and ripple there, as a click or a tap lands. */
async function glideAndRipple(page: Page, x: number, y: number): Promise<void> {
  await glideTo(page, x, y);
  await page.evaluate(({ x, y }) => (window as unknown as { __ss?: { ripple(x: number, y: number): void } }).__ss?.ripple(x, y), { x, y });
  await page.waitForTimeout(120);
}

/** Glide the pointer to a selector's centre, ripple, then click it. */
export async function glideAndClick(page: Page, selector: string): Promise<void> {
  const loc = page.locator(selector).first();
  await loc.scrollIntoViewIfNeeded({ timeout: ACTION_TIMEOUT }).catch(() => {});
  const box = await loc.boundingBox();
  if (box) await glideAndRipple(page, box.x + box.width / 2, box.y + box.height / 2);
  await loc.click({ timeout: ACTION_TIMEOUT });
}

/** Glide to a field, focus it, clear it, and type character by character at a human pace. */
export async function glideAndType(page: Page, selector: string, text: string): Promise<void> {
  const loc = page.locator(selector).first();
  await loc.scrollIntoViewIfNeeded({ timeout: ACTION_TIMEOUT }).catch(() => {});
  const box = await loc.boundingBox();
  if (box) await glideTo(page, box.x + box.width / 2, box.y + box.height / 2);
  await loc.click({ timeout: ACTION_TIMEOUT });
  await loc.fill('').catch(() => {});
  await loc.pressSequentially(text, { delay: TYPE_DELAY_MS });
}

/**
 * Execute one parsed action. `humanize` routes clicks and typing through the pointer
 * glide, paces a terminal's typing and keys for a viewer, and holds a resized page for a
 * beat; without it the page is driven directly. An action timeout is logged, not thrown —
 * the step's `_Prove:_` is the real gate, so a genuinely stuck step still shows a frame
 * and fails its proof rather than aborting the run. In a page that shows an iOS app, the
 * action goes to the app (ios.ts).
 */
export async function runAction(page: Page, base: string, act: DemoAction, humanize: boolean, log: (m: string) => void): Promise<void> {
  try {
    if (hasIosApp(page)) {
      const touch = humanize ? (x: number, y: number) => glideAndRipple(page, x, y) : null;
      await runIosAction(page, act, { timeout: ACTION_TIMEOUT, keyPause: humanize ? KEY_PAUSE_MS : 0, pause: humanize ? READ_PAUSE_MS : 0, touch });
      return;
    }
    switch (act.verb) {
      case 'goto':
        await page.goto(joinUrl(base, act.target), { waitUntil: 'load', timeout: ACTION_TIMEOUT });
        return;
      case 'wait':
        await page.waitForTimeout(act.ms ?? 0);
        return;
      case 'waitFor':
        await page.waitForSelector(act.target, { state: 'visible', timeout: ACTION_TIMEOUT });
        return;
      case 'waitForText':
        await page.waitForFunction(
          ({ sel, sub }) => (document.querySelector(sel)?.textContent ?? '').includes(sub),
          { sel: act.target, sub: act.text ?? '' },
          { timeout: ACTION_TIMEOUT },
        );
        return;
      case 'click':
        if (humanize) await glideAndClick(page, act.target);
        else await page.click(act.target, { timeout: ACTION_TIMEOUT });
        return;
      case 'type':
        if (humanize) await glideAndType(page, act.target, act.text ?? '');
        else await page.locator(act.target).first().fill(act.text ?? '', { timeout: ACTION_TIMEOUT });
        return;
      case 'scroll':
        // Centre the element so the frame actually SHOWS it (a panel below the fold
        // passes its DOM assertion but is off-screen).
        await page.locator(act.target).first().evaluate((el) => el.scrollIntoView({ block: 'center', inline: 'nearest' }));
        await page.waitForTimeout(150);
        return;
      case 'resize':
        // The viewport only: a device's scale factor, user agent and touch stay as the context made them.
        await page.setViewportSize(act.size as ViewportSize);
        if (humanize) await page.waitForTimeout(READ_PAUSE_MS);
        return;
      case 'run':
        await terminalRun(
          page,
          act.target,
          { typeDelay: humanize ? TYPE_DELAY_MS : 0, promptTimeout: ACTION_TIMEOUT, commandTimeout: COMMAND_TIMEOUT, pause: humanize ? READ_PAUSE_MS : 0 },
          log,
        );
        return;
      case 'press': {
        // A terminal script's keys go to its shell. A page script's go to the app, wherever
        // its focus is: the engine moves no focus of its own before it presses.
        const pace = { typeDelay: humanize ? TYPE_DELAY_MS : 0, keyPause: humanize ? KEY_PAUSE_MS : 0, pause: humanize ? READ_PAUSE_MS : 0 };
        if (hasTerminalSession(page)) await terminalPress(page, act.keys ?? [], pace);
        else await pressKeys(page, act.keys ?? [], pace);
        return;
      }
      case 'waitForScreen':
        await terminalWaitForScreen(page, act.matcher as Matcher, ACTION_TIMEOUT);
        return;
    }
  } catch (e) {
    log(`  · action \`${act.verb} ${act.target}\` did not settle: ${(e as Error).message.split('\n')[0]}`);
  }
}

/**
 * Evaluate one assertion against the live page, its terminal or the iOS app it shows, once,
 * with no polling. It resolves with whether the assertion holds, and rejects with the error
 * its check throws, such as a regex that does not compile, a selector that does not parse,
 * or a page that navigated while it was read.
 */
export async function checkAssertion(page: Page, a: Assertion): Promise<boolean> {
  // A page's or an app's `text` check compiles its regex before it reads anything, so one
  // that does not compile throws whatever is shown, as when nothing matches the selector.
  // A terminal's regex runs in its page, where checkTerminalAssertion compiles it.
  if (a.kind === 'text' && a.matcher?.type === 'regex') new RegExp(a.matcher.value, a.matcher.flags);
  if (hasIosApp(page)) return await checkIosAssertion(page, a);
  switch (a.kind) {
    case 'visible':
      return await page.locator(a.selector as string).first().isVisible();
    case 'hidden': {
      // Hidden means NO match is visible — it must not pass just because the first
      // match is hidden while a later one is showing.
      const loc = page.locator(a.selector as string);
      const c = await loc.count();
      for (let i = 0; i < c; i++) {
        if (await loc.nth(i).isVisible()) return false;
      }
      return true;
    }
    case 'focused':
      // One element at most has focus, so the assertion holds when any match has it.
      return await page.locator(a.selector as string).evaluateAll((els) => els.some((el) => el.matches(':focus')));
    case 'count': {
      const c = await page.locator(a.selector as string).count();
      return compareCount(c, a.op as string, a.n as number);
    }
    case 'text': {
      // allTextContents reads what matches now, where textContent would wait for a match
      // and throw once Playwright's default timeout passed. With no match, no text matches.
      const [text] = await page.locator(a.selector as string).first().allTextContents();
      return text !== undefined && matchText(text, a.matcher);
    }
    case 'eval':
      return Boolean(await page.evaluate(a.expr as string));
    case 'screen':
    case 'row':
    case 'cursor':
    case 'exit':
      return await checkTerminalAssertion(page, a);
    default:
      return false;
  }
}

/**
 * Check an assertion every POLL_MS until `done` takes its answer or `timeoutMs` has
 * elapsed, and resolve with the last answer. A check that throws gives no answer and is
 * checked again, because a throw can clear by the next poll, as one from a page that
 * navigated mid-check does. When the last check threw, this rejects with its error.
 */
async function pollAssertion(page: Page, a: Assertion, timeoutMs: number, done: (holds: boolean) => boolean): Promise<boolean> {
  const deadline = Date.now() + timeoutMs;
  for (;;) {
    let last: { holds: boolean } | { error: unknown };
    try {
      last = { holds: await checkAssertion(page, a) };
    } catch (error) {
      last = { error };
    }
    if ('holds' in last && done(last.holds)) return last.holds;
    if (Date.now() >= deadline) {
      if ('error' in last) throw last.error;
      return last.holds;
    }
    await sleep(POLL_MS);
  }
}

/**
 * Poll an assertion until it holds or the timeout elapses, and resolve with whether it
 * held. A check that throws is polled again, and when the last one threw, this rejects
 * with its error.
 */
export async function awaitAssertion(page: Page, a: Assertion, timeoutMs: number): Promise<boolean> {
  return pollAssertion(page, a, timeoutMs, (holds) => holds);
}

/**
 * How one of a step's checks came out. `passed`: its `_Prove:_` held, or its `_Fail if:_`
 * did not match. `failed`: its `_Prove:_` did not hold, or its `_Fail if:_` matched.
 * `error`: it could not be checked, because checking it still threw once the step's time
 * to settle had passed. `not-reached`: a `_Fail if:_` left unchecked because the step's
 * `_Prove:_` had already failed it. `manual`: a line that carries no machine assertion, so
 * nothing checked it against the page.
 */
export type CheckOutcome = 'passed' | 'failed' | 'error' | 'not-reached' | 'manual';

/** One of a step's checks, its `_Prove:_` or its `_Fail if:_`, and how it came out. */
export interface CheckResult {
  check: 'prove' | 'fail-if';
  outcome: CheckOutcome;
}

/** What one step's proof came to. */
export interface StepProof {
  /** The step's `_Prove:_` held and its `_Fail if:_` did not match. A step with neither records a manual proof. */
  proved: boolean;
  /** The step carries no machine assertion, so nothing about it was checked against the page. */
  manual: boolean;
  /** Why the proof failed, or '' when it held. */
  reason: string;
  /** How each of the step's `_Prove:_` and `_Fail if:_` lines came out, in that order, for each it has. */
  checks: CheckResult[];
}

/**
 * Run one demo step: execute its actions, then check its proof against the live page.
 * Every capture drives its steps through here, so a proof means the same thing in a
 * video and in a screenshot. The step and its result are logged in the form every
 * capture prints.
 *
 * `beforeActions` runs after the step's header line is logged and before its actions. A
 * driver that draws something for the step, such as the walkthrough's caption, draws it
 * there, so when drawing it fails, the last line logged names the step that was starting.
 */
export async function runStep(page: Page, base: string, step: DemoStep, total: number, humanize: boolean, log: (m: string) => void, beforeActions?: () => Promise<void>): Promise<StepProof> {
  log(`step ${step.index}/${total}: ${step.narration}`);
  await beforeActions?.();
  for (const act of step.actions) {
    await runAction(page, base, act, humanize, log);
    // A humanized step is filmed with the pointer and the caption up, and a dialog or a
    // popover the action opened in a shadow root covers them until they are raised.
    if (humanize) await raiseChrome(page);
  }

  // A prove-assertion must become true; a failIf-assertion becoming true overrides it. A
  // check that still throws once PROVE_TIMEOUT has passed fails the step, naming its error,
  // for a `_Fail if:_` as for a `_Prove:_`, since what it would say of the page is unknown.
  let proved = true;
  let reason = '';
  const prove = step.prove?.assertion;
  const failIf = step.failIf?.assertion;
  // A line with no machine assertion is the reader's to check.
  let proveOutcome: CheckOutcome = 'manual';
  let failIfOutcome: CheckOutcome = 'manual';
  if (prove) {
    try {
      proved = await awaitAssertion(page, prove, PROVE_TIMEOUT);
      proveOutcome = proved ? 'passed' : 'failed';
      if (!proved) reason = `_Prove:_ did not hold: \`${prove.raw}\``;
    } catch (e) {
      proved = false;
      proveOutcome = 'error';
      reason = `_Prove:_ could not be checked: \`${prove.raw}\` (${(e as Error).message.split('\n')[0]})`;
    }
  }
  if (failIf && !proved) failIfOutcome = 'not-reached';
  if (proved && failIf) {
    // A `_Fail if:_` is checked once, when it first answers. A check that throws is tried
    // again for as long as a `_Prove:_` is polled, which is the time a step's page is given
    // to settle.
    try {
      if (await pollAssertion(page, failIf, PROVE_TIMEOUT, () => true)) {
        proved = false;
        failIfOutcome = 'failed';
        reason = `_Fail if:_ condition matched: \`${failIf.raw}\``;
      } else {
        failIfOutcome = 'passed';
      }
    } catch (e) {
      proved = false;
      failIfOutcome = 'error';
      reason = `_Fail if:_ could not be checked: \`${failIf.raw}\` (${(e as Error).message.split('\n')[0]})`;
    }
  }
  const manual = !prove && !failIf;
  const checks: CheckResult[] = [
    ...(step.prove ? [{ check: 'prove' as const, outcome: proveOutcome }] : []),
    ...(step.failIf ? [{ check: 'fail-if' as const, outcome: failIfOutcome }] : []),
  ];
  log(proved ? (manual ? '  ✓ (manual — no machine assertion)' : '  ✓ proof held') : `  ✗ ${reason}`);
  return { proved, manual, reason, checks };
}

/** What a capture drives a demo's steps against, once it is up in a page. */
export interface Surface {
  /**
   * Wait until the surface shows everything it has been sent, so a frame taken now shows
   * it. A recorded iOS app's can fall short of that under load on the host (ios.ts).
   */
  settle(): Promise<void>;
  /**
   * Save the state the surface shows now as the PNG `file`, for a surface that takes its
   * own stills rather than having the page captured: an iOS app's is the device's
   * screenshot. Absent on a page or a terminal, whose stills the page gives.
   */
  still?(file: string): Promise<void>;
  /** A terminal's: the command its shell was started with, its program, then each of its arguments. Absent on a page or an iOS app. */
  readonly shell?: readonly string[];
  /**
   * A terminal's: run `act` while the shell's output is held back from the page, once the
   * page has drawn all it was sent before, so the window shows one state while `act`
   * reads and captures it (terminal.ts). Absent on a page or an iOS app.
   */
  holdOutput?<T>(act: () => Promise<T>): Promise<T>;
  /** Release what the surface holds: a terminal's shell is ended, a shown iOS app's screen is no longer drawn, and a page holds nothing. */
  close(): Promise<void>;
}

/** What a capture is connected to before a page shows it. */
export interface SurfaceConnection {
  /** Bring the surface up in `page`, framed on a backdrop above the caption band when `backdrop` is set, as the videos show it. */
  show(page: Page, backdrop: boolean): Promise<Surface>;
  /** Release what the connection holds, once the surface it showed is closed: an iOS app's session and its device's dressing. */
  close(): Promise<void>;
}

export interface OpenSurfaceOptions {
  /** The origin a page script's start path is joined onto, or an iOS app script's simulator URL. A terminal script needs none. */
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
  /** Frame a terminal or an iOS app on a backdrop above the caption band, as the videos show it. A still leaves it off. */
  backdrop?: boolean;
  /**
   * Whether the page is recorded as it changes, as a walkthrough records it, rather than
   * captured only once a step has settled. An iOS app's screen is then drawn from the
   * frames WebDriverAgent streams of it, and otherwise from the device's own screenshot
   * that each settle takes (ios.ts). A page or a terminal is shown the same either way,
   * and a recorded terminal notes each line its window shows (drawnLines, terminal.ts).
   */
  recorded?: boolean;
  log?: (m: string) => void;
}

/**
 * Connect to what `demo` drives, before a page shows it. Only an iOS app script's surface
 * needs it: its connection checks the device, dresses it and starts a session on the app
 * through Appium (ios.ts), which takes seconds, so a walkthrough connects before it starts
 * recording. A page's and a terminal's connection holds nothing, and brings everything up
 * when it shows the surface.
 */
export async function connectSurface(demo: Demo, opts: Omit<OpenSurfaceOptions, 'backdrop'>): Promise<SurfaceConnection> {
  const log = opts.log ?? ((m: string) => console.log(m));
  if (surfaceOf(demo) === 'ios') {
    const conn = await connectIosApp(opts.baseUrl, log, opts.port);
    const show = async (page: Page): Promise<Surface> => {
      const surface = await showIosApp(page, conn, { title: demo.title, log, stream: Boolean(opts.recorded) });
      // The device page is written in place, which runs no init script, so a page that
      // shows the pointer gets its API here.
      try {
        if (pointed.has(page)) await page.evaluate(POINTER_INIT);
      } catch (e) {
        await surface.close();
        throw e;
      }
      return surface;
    };
    return { show, close: () => conn.close() };
  }
  return { show: (page, backdrop) => showSurface(page, demo, { ...opts, backdrop, log }), close: async () => {} };
}

/** Bring up a page or terminal script's surface in `page`. */
async function showSurface(page: Page, demo: Demo, opts: OpenSurfaceOptions & { log: (m: string) => void }): Promise<Surface> {
  const { log } = opts;
  if (demo.terminal) {
    return openTerminal(page, {
      spec: demo.terminal,
      title: demo.title,
      cwd: opts.cwd,
      backdrop: Boolean(opts.backdrop),
      readyTimeout: ACTION_TIMEOUT,
      record: Boolean(opts.recorded),
      log,
    });
  }
  if (!opts.baseUrl) throw new Error('a page script needs a base URL to join its start path onto');
  const start = joinUrl(opts.baseUrl, demo.start);
  await passVercelSignIn(page, start, log);
  await stopAtVercelSignIn(page, start, () => page.goto(start, { waitUntil: 'load' }));
  return { settle: async () => {}, close: async () => {} };
}

/**
 * Bring up what `demo` drives in `page`: for a page script, navigate to its start path on
 * `baseUrl`, once the page's context can pass Vercel's sign-in if the app answers with it,
 * and never onto the sign-in page (vercel.ts); for a terminal script, write the engine's
 * terminal page and start its shell (terminal.ts); for an iOS app script, connect to the
 * app `baseUrl` names and show its screen (ios.ts). The caller closes the surface once the
 * capture no longer shows it, which also closes its connection.
 */
export async function openSurface(page: Page, demo: Demo, opts: OpenSurfaceOptions): Promise<Surface> {
  const connection = await connectSurface(demo, opts);
  let surface: Surface;
  try {
    surface = await connection.show(page, Boolean(opts.backdrop));
  } catch (e) {
    await connection.close();
    throw e;
  }
  return {
    ...surface,
    async close() {
      try {
        await surface.close();
      } finally {
        await connection.close();
      }
    },
  };
}
