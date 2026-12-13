// On-screen chrome rendered inside the page: the step caption bar and the cover /
// scrutiny cards. Rendering in the DOM (not with ffmpeg `drawtext`) keeps text crisp in
// the app's own font and lets the walkthrough path show live, animated captions. A
// marker, a no-break space, makes the browser draw a frame that shows nothing new.
//
// The still-frame path injects a caption, screenshots, and removes it; the walkthrough
// path keeps the caption up, updates it in place and draws it again in each page a step
// loads, and shows the cards as full-screen overlays for a few seconds while recording
// continues.
//
// The chrome, the walkthrough's pointer included (browser.ts), is drawn in a layer of the
// engine's own (chromeLayer), which the browser draws above every element of the page,
// the app's open dialogs, popovers and fullscreen element among them.

import type { Disposable, Page } from 'playwright';

// The engine's palette and UI font, which the terminal page (terminal.ts) draws in too.
export const ACCENT = '#6ad08a';
export const ACCENT_FAIL = '#e0554e';
export const BG = '#0f1115';
export const FG = '#e7e9ee';
export const MUTED = '#9aa3b2';
export const FONT = "ui-sans-serif, system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif";

/** The step caption bar this module draws in a page. */
export const CAPTION_BAR = '#__ss_caption__';
/** A card this module shows over a page. */
export const CARD = '#__ss_card__';
/** The elements this module draws in a page that a viewer sees: the caption bar and a card. The layer that holds them (chromeLayer) shows nothing of its own. */
export const OVERLAY_CHROME = `${CAPTION_BAR},${CARD}`;

/** HTML-escape text bound for `innerHTML` / `setContent`. */
export function esc(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

/**
 * Runs in the page: the layer the engine draws its chrome in, made the first time a document
 * asks for it, and shown in the page's top layer above all else there.
 *
 * The browser draws its top layer above every z-index. The top layer holds what the page
 * shows there, such as an open modal dialog and its backdrop, a popover or a fullscreen
 * element, and draws each above the ones added before it. So the layer is a popover of its
 * own, and a raise, which hides it and shows it again, puts it above the rest. Each call
 * raises it, and so does the frame after the page adds anything else to the top layer. The
 * browser announces a dialog or a popover about to open with `beforetoggle`, and a change of
 * fullscreen with `fullscreenchange`. The raise waits for the next frame because a popover
 * that a `popovertarget` button opens announces itself while it is still being shown, and
 * showing another popover then fails. A dialog or a popover in a shadow root announces
 * itself only inside that root, where no listener of the document's hears it, so the layer
 * goes above one there at the next call, such as the next caption's or raiseChrome's.
 *
 * The layer is a manual popover: no click or key closes it, and showing it closes none of
 * the page's popovers. It has no size and shows nothing of its own. What it holds takes no
 * pointer events, so a click under the caption bar lands on the page. A page's rule for
 * its popovers, such as one that gives each a transform, would make the layer, and not the
 * viewport, the box the chrome is laid out in. So the layer's inline style unsets every
 * property (`all: unset`, so what it holds inherits from the body as if the layer were not
 * there) and sets the few it needs, each important, which outranks every rule of a page's
 * stylesheet. Its backdrop and its ::before and ::after, which no inline style reaches,
 * are hidden by a stylesheet the engine adopts into the document, which a page's Content
 * Security Policy does not refuse.
 */
export function chromeLayer(): HTMLElement {
  const id = '__ss_chrome__';
  const w = window as unknown as { __ss_chrome_sheet?: CSSStyleSheet };
  const raise = (layer: HTMLElement): void => {
    if (layer.matches(':popover-open')) layer.hidePopover();
    layer.showPopover();
  };
  let layer = document.getElementById(id);
  if (!layer) {
    layer = document.createElement('div');
    layer.id = id;
    layer.popover = 'manual';
    const style = { all: 'unset', position: 'fixed', top: '0', left: '0', width: '0', height: '0', 'pointer-events': 'none' };
    for (const [name, value] of Object.entries(style)) layer.style.setProperty(name, value, 'important');
    document.body.appendChild(layer);
  }
  if (!w.__ss_chrome_sheet) {
    w.__ss_chrome_sheet = new CSSStyleSheet();
    w.__ss_chrome_sheet.replaceSync(`#${id}::backdrop,#${id}::before,#${id}::after{display:none!important}`);
    let queued = false;
    const raiseNextFrame = (): void => {
      if (queued) return;
      queued = true;
      requestAnimationFrame(() => {
        queued = false;
        const shown = document.getElementById(id);
        if (shown) raise(shown);
      });
    };
    addEventListener(
      'beforetoggle',
      (e) => {
        if ((e as ToggleEvent).newState === 'open' && (e.target as Element).id !== id) raiseNextFrame();
      },
      true,
    );
    addEventListener('fullscreenchange', raiseNextFrame, true);
  }
  // A page can replace the sheets the document has adopted, and hide a popover it did not show.
  if (!document.adoptedStyleSheets.includes(w.__ss_chrome_sheet)) document.adoptedStyleSheets = [...document.adoptedStyleSheets, w.__ss_chrome_sheet];
  raise(layer);
  return layer;
}

/**
 * The script that runs the page function `fn` with the chrome's layer (chromeLayer) and
 * `arg`, for `page.evaluate` or `page.addInitScript`: Playwright hands the function it runs
 * one argument, which cannot be a function.
 */
export function withChromeLayer<A>(fn: (chrome: () => HTMLElement, arg: A) => unknown, arg: A): string {
  return `(${fn})(${chromeLayer}, ${JSON.stringify(arg)})`;
}

/**
 * Raise the chrome's layer (chromeLayer) above all the page shows in its top layer now.
 * That takes in a dialog or a popover the page has opened in a shadow root, which the
 * layer's listeners never hear open. Does nothing in a page with no body yet, or in one
 * that goes away first.
 */
export async function raiseChrome(page: Page): Promise<void> {
  await page.evaluate(withChromeLayer((chrome) => void chrome(), null)).catch(() => {});
}

/** How long a caption waits for the browser to report that it has shown it. */
const SHOWN_TIMEOUT_MS = 5000;
let captions = 0;

/** A caption bar to draw: the step's number of `total`, its text and whether its proof failed, in the engine's palette and font. */
interface CaptionBar {
  idx: number;
  total: number;
  text: string;
  failed: boolean;
  /** The Element Timing identifier the counter and the label are marked with, or null for none. */
  timing: string | null;
  ACCENT: string;
  ACCENT_FAIL: string;
  FONT: string;
}

/**
 * Runs in the page: draw the step caption bar at the bottom of the document, in the
 * chrome's layer, or retitle the one it holds. A document with no body yet, such as a new
 * one an init script runs in, gets the bar once the parser has added the body. An init
 * script runs in each child frame too, and a child frame gets no bar. Returns the
 * wall-clock time in ms at which it ran.
 */
function drawCaption(chrome: () => HTMLElement, { idx, total, text, failed, timing, ACCENT, ACCENT_FAIL, FONT }: CaptionBar): number {
  if (window.top === window) {
    const draw = (): void => {
      const ID = '__ss_caption__';
      const accent = failed ? ACCENT_FAIL : ACCENT;
      const layer = chrome();
      let bar = document.getElementById(ID);
      if (!bar) {
        bar = document.createElement('div');
        bar.id = ID;
        Object.assign(bar.style, {
          position: 'fixed',
          left: '0',
          right: '0',
          bottom: '0',
          zIndex: '2147483647',
          display: 'flex',
          alignItems: 'center',
          gap: '14px',
          padding: '16px 22px',
          background: 'rgba(9, 11, 15, 0.86)',
          color: '#e7e9ee',
          font: `18px/1.4 ${FONT}`,
          boxShadow: '0 -10px 30px rgba(0,0,0,0.35)',
          transition: 'border-color .2s ease',
        });
        const badge = document.createElement('span');
        badge.dataset.role = 'badge';
        Object.assign(badge.style, {
          marginLeft: 'auto',
          flex: '0 0 auto',
          color: '#0b0e12',
          fontWeight: '700',
          fontSize: '12px',
          letterSpacing: '0.06em',
          borderRadius: '6px',
          padding: '3px 8px',
          display: 'none',
        });
        badge.textContent = 'PROOF FAILED';
        bar.append(badge);
        layer.appendChild(bar);
      }
      bar.style.borderTop = `3px solid ${accent}`;
      const counter = document.createElement('span');
      counter.dataset.role = 'counter';
      Object.assign(counter.style, {
        flex: '0 0 auto',
        fontWeight: '700',
        fontVariantNumeric: 'tabular-nums',
        fontSize: '15px',
        borderRadius: '6px',
        padding: '2px 8px',
        color: accent,
        border: `1px solid ${accent}`,
      });
      counter.textContent = `${idx} / ${total}`;
      const label = document.createElement('span');
      label.dataset.role = 'label';
      label.textContent = text;
      if (timing) for (const el of [counter, label]) el.setAttribute('elementtiming', timing);
      bar.querySelectorAll('[data-role=counter], [data-role=label]').forEach((el) => el.remove());
      bar.prepend(counter, label);
      const badge = bar.querySelector('[data-role=badge]') as HTMLElement;
      badge.style.display = failed ? 'inline-block' : 'none';
      badge.style.background = accent;
    };
    if (document.body) draw();
    else {
      const observer = new MutationObserver(() => {
        if (!document.body) return;
        observer.disconnect();
        draw();
      });
      observer.observe(document, { childList: true, subtree: true });
    }
  }
  return performance.timeOrigin + performance.now();
}

/**
 * Show (or update, if already present) the step caption bar at the bottom of the page.
 * Idempotent, so the walkthrough path can call it every step to retitle the same bar.
 *
 * The counter and the label are fresh elements each time, marked for the page's Element
 * Timing, so the browser reports the frame in which it first showed their text. Resolves
 * once it has, with that frame's wall-clock time in ms. When the browser reports no frame
 * within SHOWN_TIMEOUT_MS, it resolves with the time the page was handed the caption.
 */
export async function showCaption(page: Page, idx: number, total: number, text: string, failed: boolean): Promise<number> {
  const timing = `__ss_caption_${++captions}`;
  const handedAt = await page.evaluate<number>(withChromeLayer(drawCaption, { idx, total, text, failed, timing, ACCENT, ACCENT_FAIL, FONT }));
  return (await shownAt(page, timing)) ?? handedAt;
}

/** The init script that draws the caption each page keeps (keepCaption). */
const kept = new WeakMap<Page, Disposable>();

/**
 * Show the step caption bar, as showCaption does, and keep it up in each document the page
 * loads from now on, such as one a `goto` or a click on a link opens, until the next call
 * replaces it. It resolves as showCaption does, with the bar's first showing in the
 * document the page holds now: the bar drawn again in a later one is marked for no Element
 * Timing, so the browser reports none of it.
 *
 * The new caption's script is registered before the last one's is removed, so a document
 * that loads in between still gets a bar, and showCaption then retitles it.
 */
export async function keepCaption(page: Page, idx: number, total: number, text: string, failed: boolean): Promise<number> {
  const script = await page.addInitScript(withChromeLayer(drawCaption, { idx, total, text, failed, timing: null, ACCENT, ACCENT_FAIL, FONT }));
  await kept.get(page)?.dispose();
  kept.set(page, script);
  return showCaption(page, idx, total, text, failed);
}

/**
 * The wall-clock time, in ms, of the frame in which the browser first showed the text of
 * the element marked `id`, as the page's Element Timing reports it. Null when the browser
 * reports none within SHOWN_TIMEOUT_MS, or the page goes away first.
 *
 * Element Timing reports a marked element for the first frame that shows its text, and
 * again each time the element is laid out anew, as raising the chrome's layer lays out
 * all it holds (chromeLayer). A page keeps only its first 150 such reports for an
 * observer that starts later, and this one starts once the element is in the page. So
 * the mark is taken off the element once its report is read, or none came, and nothing
 * that lays it out again reports it.
 */
async function shownAt(page: Page, id: string): Promise<number | null> {
  return page
    .evaluate(
      ({ id, timeout }) =>
        new Promise<number | null>((resolve) => {
          if (!PerformanceObserver.supportedEntryTypes.includes('element')) return resolve(null);
          const done = (at: number | null): void => {
            observer.disconnect();
            document.querySelectorAll(`[elementtiming="${id}"]`).forEach((el) => el.removeAttribute('elementtiming'));
            resolve(at);
          };
          const observer = new PerformanceObserver((list) => {
            const entry = (list.getEntries() as unknown as { identifier: string; renderTime: number }[]).find((e) => e.identifier === id && e.renderTime > 0);
            if (entry) done(performance.timeOrigin + entry.renderTime);
          });
          observer.observe({ type: 'element', buffered: true });
          setTimeout(() => done(null), timeout);
        }),
      { id, timeout: SHOWN_TIMEOUT_MS },
    )
    .catch(() => null);
}

let marks = 0;

/**
 * Make the browser draw a frame that shows nothing new: put a fresh marker in the page in
 * place of the last, marked for the page's Element Timing. Resolves with the wall-clock
 * time in ms of the frame in which the browser first showed it, or null when the browser
 * reports none within SHOWN_TIMEOUT_MS. It resolves null too when the page cannot take the
 * marker, such as one whose document is being replaced by another or has no body.
 *
 * The marker is text, a no-break space, which has no ink. A page's Content Security Policy
 * can refuse an image, which then never shows, but it has no say over text. Element Timing
 * reports no text drawn transparent, so the marker is drawn in an opaque colour, and in a
 * font the system holds, which never waits for a web font to load.
 *
 * The video keeps frames drawn while the marker is in the page, so the page's stylesheets
 * must not draw it. Its tag is the engine's own, which a rule for the page's own elements,
 * such as one for every span, does not select. Its inline style resets its properties
 * (`all: initial`) and sets the few it needs, each important, which outranks every rule of
 * a page's stylesheet that does select it. A ::before, ::after or ::first-line rule that
 * selects it, such as one for every element, can still draw on it, because no style on an
 * element reaches its pseudo-elements.
 */
export async function markFrame(page: Page): Promise<number | null> {
  const id = `__ss_mark_${++marks}`;
  const marked = await page.evaluate((id) => {
    document.getElementById('__ss_mark__')?.remove();
    const mark = document.createElement('sprintshow-mark');
    mark.id = '__ss_mark__';
    mark.setAttribute('elementtiming', id);
    mark.textContent = ' ';
    // `all` comes first, because it resets the properties that the rest then set.
    const style = { all: 'initial', position: 'fixed', left: '0', top: '0', font: '1px/1px sans-serif', color: '#000', 'z-index': '2147483647', 'pointer-events': 'none' };
    for (const [name, value] of Object.entries(style)) mark.style.setProperty(name, value, 'important');
    document.body.appendChild(mark);
    return true;
  }, id).catch(() => false);
  return marked ? shownAt(page, id) : null;
}

/** Take the marker out of the page. */
export async function removeMarker(page: Page): Promise<void> {
  await page.evaluate(() => document.getElementById('__ss_mark__')?.remove()).catch(() => {});
}

export async function removeCaption(page: Page): Promise<void> {
  await page.evaluate(() => document.getElementById('__ss_caption__')?.remove());
}

/** Inner HTML of the cover card — the title, subtitle and a one-line meta footer. */
export function coverInnerHtml(brand: string, title: string, description: string, meta: string): string {
  return (
    `<div style="color:${ACCENT};font-size:14px;letter-spacing:0.14em;text-transform:uppercase;font-weight:700;">${esc(brand)}</div>` +
    `<div style="font-size:44px;font-weight:700;line-height:1.15;">${esc(title)}</div>` +
    (description ? `<div style="font-size:20px;color:${MUTED};max-width:60ch;line-height:1.5;">${esc(description)}</div>` : '') +
    `<div style="font-size:15px;color:${MUTED};">${esc(meta)}</div>`
  );
}

/** Inner HTML of the scrutiny card — the "look here critically" list. */
export function scrutinyInnerHtml(items: string[]): string {
  return (
    `<div style="color:${ACCENT};font-size:14px;letter-spacing:0.14em;text-transform:uppercase;font-weight:700;">scrutiny — look here critically</div>` +
    `<ul style="margin:0;padding:0;list-style:none;display:flex;flex-direction:column;gap:16px;font-size:24px;line-height:1.4;max-width:70ch;">` +
    items.map((s) => `<li style="display:flex;gap:14px;"><span style="color:${ACCENT};">·</span><span>${esc(s)}</span></li>`).join('') +
    `</ul>`
  );
}

/**
 * Wrap card inner-HTML into a full document for `page.setContent` (the still-frame path).
 * The viewport tag lays the card out at a mobile device's own width. A mobile device lays
 * out a page that has none at a desktop's width and zooms it out to fit.
 */
export function cardDocument(inner: string): string {
  return (
    `<!doctype html><html><head><meta name="viewport" content="width=device-width, initial-scale=1"></head>` +
    `<body style="margin:0;height:100vh;display:flex;flex-direction:column;justify-content:center;gap:20px;padding:0 8vw;` +
    `background:${BG};color:${FG};font-family:${FONT};">${inner}</body></html>`
  );
}

/** Runs in the page: add a full-screen card, holding `inner`, to the chrome's layer and fade it in. Returns the wall-clock time in ms at which it added the card. */
function drawCard(chrome: () => HTMLElement, { inner, BG, FG, FONT }: { inner: string; BG: string; FG: string; FONT: string }): number {
  const el = document.createElement('div');
  el.id = '__ss_card__';
  Object.assign(el.style, {
    position: 'fixed',
    inset: '0',
    zIndex: '2147483647',
    display: 'flex',
    flexDirection: 'column',
    justifyContent: 'center',
    gap: '20px',
    padding: '0 8vw',
    background: BG,
    color: FG,
    fontFamily: FONT,
    opacity: '0',
    transition: 'opacity .35s ease',
  });
  el.innerHTML = inner;
  chrome().appendChild(el);
  // A transition runs from the style the browser last computed for the element, and a
  // page need not compute one for the card before the frame that draws it. Reading its
  // opacity computes it at 0 here, so setting 1 fades the card in.
  void getComputedStyle(el).opacity;
  el.style.opacity = '1';
  return performance.timeOrigin + performance.now();
}

/**
 * Show a full-screen card over the live page for `ms`, then remove it (the walkthrough
 * path, where the recording keeps rolling and the page must not be navigated away).
 * Resolves with the wall-clock time, in ms, at which the page added the card. Given
 * `whileShown`, it hands it that time once the page has added the card, and the card shows
 * for `ms` or until `whileShown` settles, whichever is later.
 */
export async function showCardOverlay(page: Page, inner: string, ms: number, whileShown?: (addedAt: number) => Promise<void>): Promise<number> {
  const addedAt = await page.evaluate<number>(withChromeLayer(drawCard, { inner, BG, FG, FONT }));
  await Promise.all([page.waitForTimeout(ms), whileShown?.(addedAt)]);
  await page.evaluate(() => {
    const el = document.getElementById('__ss_card__');
    if (!el) return;
    el.style.opacity = '0';
    setTimeout(() => el.remove(), 360);
  });
  await page.waitForTimeout(380);
  return addedAt;
}
