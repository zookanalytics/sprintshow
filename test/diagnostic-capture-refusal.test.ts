// A diagnostic for ss-osply, run on CI from a draft PR that is never merged.
//
// On CI's Linux runners Chromium sometimes refuses a capture with "Unable to capture
// screenshot" within half a second: test/screenshot.test.ts's --selector capture of #feed
// at 256-pixel tiles, and the showcase's capture of its cover, the first in a browser just
// launched. Chromium answers so when six copies of the page's surface in a row come back
// empty. This file repeats those captures with the browser's own log on, beside rounds of
// fresh browsers like those that launch near the failing runs. Its loops run at once:
//
//   pair    test/screenshot.test.ts's two 256-pixel-tile captures in one browser that stays
//           up: the full page of bands, then #feed's top with --selector, each on a new page
//           at scale 2.
//   nav     the screenshot command's capture of a short page's viewport, on a new page at
//           scale 2 in a browser that stays up: a navigation and a capture, with no tall area.
//   cover   the showcase's still of its cover, as makeShowcase draws it: a browser just
//           launched, a page at 1280x900, setContent, a check of what it holds and a
//           capture of the viewport, with nothing else between the launch and the capture.
//           Three run at once.
//   rounds  the transparent-corners test's body: a browser just launched and three pages
//           at once, each taking a transparent capture of a card and then an opaque one.
//
// The pair, nav and cover loops take each capture four ways in turn: as the engine takes
// it, under Chromium's trace, after two animation frames in the page ("drawn"), and drawn
// under the trace. A traced capture prints where the page's frame sink in viz stood when
// the first copy reached viz. A refusal prints the browser's log from a second before the
// capture to half a second after it, when the page first painted, and, when traced, the
// trace a second past the refusal. Every line starts with DIAG.

import { test } from 'node:test';
import { createRequire } from 'node:module';
import { cpus, freemem, loadavg, totalmem } from 'node:os';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { chromium, type Browser, type BrowserContextOptions, type Page } from 'playwright';

import { chromiumLaunchArgs, VIEWPORT } from '../src/browser.ts';
import { parseDemoScript } from '../src/demo-script.ts';
import { cardDocument, coverInnerHtml } from '../src/overlay.ts';
import { captureScreenshot } from '../src/screenshot.ts';
import { serveSite, scratchDir } from './browser-fixture.ts';

/** How long the loops start new captures for. The test script's --test-timeout ends a test at 10 minutes. */
const BUDGET_MS = Number(process.env.DIAG_BUDGET_MS ?? 8 * 60_000);
/** The refusals of each kind whose log and trace print in full; later ones print their summary alone. */
const PRINTED_PER_KIND = 3;
/** How long a refused capture's trace runs on past the refusal, to show what came after it. */
const TRACE_AFTER_REFUSAL_MS = 1000;

const LOG_ARGS = ['--enable-logging=stderr', '--v=1'];
const TRACE_CATEGORIES = ['viz', 'renderer_host', 'devtools', 'cc', 'disabled-by-default-viz.surface_id_flow'];
/** The trace events that show where a copy of the page's surface went, and when the page's renderer asked for its frame sink. */
const COPY_EVENTS = new Set([
  'FrameSinkManagerImpl::RequestCopyOfOutput',
  'FrameSinkManagerImpl::CreateCompositorFrameSink',
  'FrameSinkManagerImpl::InvalidateFrameSinkId',
  'FrameSinkManagerImpl::UnregisterFrameSinkHierarchy',
  'DelegatedFrameHost::EmbedSurface',
  'RenderWidgetHostImpl::WasShown',
  'RenderWidgetHostImpl::WasHidden',
  'ProxyMain::RequestNewLayerTreeFrameSink',
  'ProxyMain::DidInitializeLayerTreeFrameSink',
  'LocalSurfaceId decreased',
  'Submit rejected to evicted surface',
  'CopyOutputRequests not allowed',
  'Surface belongs to another client',
  'QueueFrame failed',
  'DidRejectCompositorFrame',
  'EncodeBitmapAsPngFast',
  'EncodeBitmapAsPngSlow',
]);

const started = Date.now();
const at = (t = Date.now()): string => `${((t - started) / 1000).toFixed(1)}s`;
const log = (line: string): void => console.log(`DIAG ${line}`);
const counts = new Map<string, number>();
const bump = (key: string): void => void counts.set(key, (counts.get(key) ?? 0) + 1);
const errorLines = new Map<string, number>();
/** How long each kind's captures that Chromium answered took, in ms. */
const took = new Map<string, number[]>();
let refusals = 0;

// Playwright hands each line the browser writes to stderr to its `pw:browser` debug log,
// which nothing reads unless DEBUG names it. Here every line is kept, with the time it came
// and the browser's process id, so that a refusal can print the lines around it.
const { debug } = createRequire(import.meta.url)('playwright-core/lib/utilsBundle') as { debug: { enable(names: string): void; log: (line: string) => void } };
const browserLines: { t: number; pid: number; text: string }[] = [];
debug.enable('pw:browser');
debug.log = (line: string): void => {
  const m = /\[pid=(\d+)\]\[(?:err|out)\] (.*)$/.exec(line);
  if (!m) return;
  const text = m[2];
  // Chromium prints its histograms as the browser exits, in lines that carry no log prefix.
  if (!text.startsWith('[')) return;
  browserLines.push({ t: Date.now(), pid: Number(m[1]), text });
  if (browserLines.length > 60_000) browserLines.splice(0, 20_000);
  const severity = /^\[[^\]]*:(ERROR|WARNING|FATAL):/.exec(text);
  if (severity) {
    const key = text.replace(/^\[[^:]*:/, '[').replace(/0x[0-9a-f]+/g, '0x…').slice(0, 220);
    errorLines.set(key, (errorLines.get(key) ?? 0) + 1);
  }
};

/** A browser launched as the engine and the tests launch one, with its log on. */
const launch = (): Promise<Browser> => chromium.launch({ headless: true, args: [...chromiumLaunchArgs(), ...LOG_ARGS] });

/** The ids of `browser`'s own process and of its GPU process. */
async function processes(browser: Browser): Promise<{ browser: number; gpu: number | null }> {
  try {
    const cdp = await browser.newBrowserCDPSession();
    const { processInfo } = (await cdp.send('SystemInfo.getProcessInfo')) as { processInfo: { type: string; id: number }[] };
    await cdp.detach().catch(() => {});
    return { browser: processInfo.find((p) => p.type === 'browser')?.id ?? -1, gpu: processInfo.find((p) => p.type === 'GPU')?.id ?? null };
  } catch {
    return { browser: -1, gpu: null };
  }
}

/** Runs in the page: when it first painted, as wall-clock times, and whether it is shown. */
function paintTimes(): { paints: [string, number][]; visibility: string; focus: boolean } {
  return {
    paints: performance.getEntriesByType('paint').map((e) => [e.name, Math.round(performance.timeOrigin + e.startTime)] as [string, number]),
    visibility: document.visibilityState,
    focus: document.hasFocus(),
  };
}

/** Wait for the page to begin two animation frames: the second begins once the browser has drawn the first. */
async function twoFrames(page: Page): Promise<void> {
  let timer: NodeJS.Timeout | undefined;
  const frames = page.evaluate(() => new Promise<void>((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))));
  try {
    await Promise.race([frames, new Promise((_, reject) => (timer = setTimeout(() => reject(new Error('drawn: the page began no two frames in 15 s')), 15_000)))]);
  } finally {
    clearTimeout(timer);
    frames.catch(() => {});
  }
}

interface TraceEvent {
  name: string;
  ph: string;
  pid: number;
  ts: number;
  args?: Record<string, unknown>;
}

interface Trace {
  events: TraceEvent[];
  names: Map<number, string>;
  bytes: number;
}

function parseTrace(buffer: Buffer): Trace {
  const parsed = JSON.parse(buffer.toString('utf8')) as { traceEvents?: TraceEvent[] } | TraceEvent[];
  const all = Array.isArray(parsed) ? parsed : (parsed.traceEvents ?? []);
  const names = new Map<number, string>();
  for (const e of all) if (e.ph === 'M' && e.name === 'process_name') names.set(e.pid, String(e.args?.name ?? e.pid));
  // A flow's start, step and end markers carry no arguments of their own; the slice beside each does.
  const events = all.filter((e) => !['s', 't', 'f', 'M'].includes(e.ph) && (COPY_EVENTS.has(e.name) || e.name.startsWith('LocalSurfaceId.'))).sort((a, b) => a.ts - b.ts);
  return { events, names, bytes: buffer.length };
}

/** The frame sink a trace event names, as "client,id". */
function sinkOf(v: unknown): string | null {
  if (v && typeof v === 'object') {
    const o = v as Record<string, unknown>;
    return 'frame_sink_client_id' in o ? `${o.frame_sink_client_id},${o.frame_sink_id}` : null;
  }
  const m = /FrameSinkId\((\d+), (\d+)\)/.exec(String(v ?? ''));
  return m ? `${m[1]},${m[2]}` : null;
}

interface Story {
  /** The page's frame sink: the last one of a renderer's that the browser embedded before the first copy. */
  sink: string | null;
  copies: number;
  /** When viz created the page's frame sink, in ms from the first copy reaching viz; null when the trace holds no such event. */
  created: number | null;
  /** When viz activated the page's first surface, in ms from the first copy. */
  activated: number | null;
  /** When a renderer asked for a frame sink, and when one was bound, each in ms from the first copy, with the renderer's process. */
  asked: string[];
  bound: string[];
  /** When the browser showed a widget, in ms from the first copy. */
  shown: number[];
}

function story({ events, names }: Trace): Story | null {
  const copies = events.filter((e) => e.name === 'FrameSinkManagerImpl::RequestCopyOfOutput');
  if (!copies.length) return null;
  const t0 = copies[0].ts;
  const rel = (e: TraceEvent): number => Math.round((e.ts - t0) / 100) / 10;
  let sink: string | null = null;
  for (const e of events) {
    if (e.ts > t0) break;
    if (e.name !== 'LocalSurfaceId.Embed.Flow' || e.args?.step !== 'SetSurfaceId' || names.get(e.pid) !== 'Browser') continue;
    const s = sinkOf(e.args?.surface_id);
    if (s && !s.startsWith('0,')) sink = s;
  }
  const created = events.find((e) => e.name === 'FrameSinkManagerImpl::CreateCompositorFrameSink' && sinkOf(e.args?.frame_sink_id) === sink);
  const activated = events.find((e) => e.name === 'LocalSurfaceId.Submission.Flow' && e.args?.step === 'FirstSurfaceActivation' && sinkOf(e.args?.surface_id) === sink);
  const where = (e: TraceEvent): string => `${rel(e)}@${e.pid}`;
  return {
    sink,
    copies: copies.length,
    created: created ? rel(created) : null,
    activated: activated ? rel(activated) : null,
    asked: events.filter((e) => e.name === 'ProxyMain::RequestNewLayerTreeFrameSink').map(where),
    bound: events.filter((e) => e.name === 'ProxyMain::DidInitializeLayerTreeFrameSink').map(where),
    shown: events.filter((e) => e.name === 'RenderWidgetHostImpl::WasShown' && names.get(e.pid) === 'Browser').map(rel),
  };
}

const ms = (v: number | null): string => (v === null ? 'none' : `${v > 0 ? '+' : ''}${v}ms`);
const told = (s: Story): string =>
  `sink=(${s.sink}) copies=${s.copies} created=${ms(s.created)} activated=${ms(s.activated)} renderer-asked=[${s.asked.join(' ')}] renderer-bound=[${s.bound.join(' ')}] shown=[${s.shown.join(' ')}]`;

/** The copy's events from 300 ms before the first copy to the trace's end, one line each, timed from the first copy. */
function eventLines({ events, names }: Trace, sink: string | null): string[] {
  const first = events.find((e) => e.name === 'FrameSinkManagerImpl::RequestCopyOfOutput');
  const t0 = first?.ts ?? events[0]?.ts ?? 0;
  const relevant = (e: TraceEvent): boolean => {
    if (!e.name.startsWith('LocalSurfaceId.')) return true;
    // The surface id flows of other frame sinks, such as the browser's own, are left out.
    const s = sinkOf(e.args?.surface_id) ?? sinkOf(e.args?.child_surface_id);
    return s === null || s === sink;
  };
  return events
    .filter((e) => e.ts >= t0 - 300_000 && relevant(e))
    .slice(0, 160)
    .map((e) => {
      const args = Object.entries(e.args ?? {})
        .filter(([k]) => k !== 'data')
        .map(([k, v]) => `${k}=${typeof v === 'object' ? JSON.stringify(v) : String(v)}`)
        .join(' ');
      const t = (e.ts - t0) / 1000;
      return `${t >= 0 ? '+' : ''}${t.toFixed(1)}ms ${names.get(e.pid) ?? '?'}:${e.pid} ${e.name}${e.ph === 'X' || e.ph === 'B' ? '' : ` (${e.ph})`} ${args}`.trim();
    });
}

const refused = (e: unknown): boolean => /Unable to capture screenshot/.test((e as Error)?.message ?? '');

interface Attempt {
  /** The loop and capture, such as pair-selector. */
  kind: string;
  /** The browser to open the page in, or a launcher for a browser of the capture's own that closes after it. */
  browser: Browser | (() => Promise<Browser>);
  traced: boolean;
  /** Whether each capture waits for two animation frames in the page first. */
  drawn: boolean;
  pageOptions: BrowserContextOptions;
  /** Drive the page and take the capture. */
  body: (page: Page) => Promise<void>;
}

/** One capture on a new page, counted, and printed in full when Chromium refuses it. */
async function attempt({ kind, browser, traced, drawn, pageOptions, body }: Attempt): Promise<void> {
  const label = `${kind}${drawn ? '+drawn' : ''}${traced ? '+trace' : ''}`;
  const t0 = Date.now();
  const own = typeof browser === 'function';
  const b = typeof browser === 'function' ? await browser() : browser;
  try {
    // A browser that stays up is asked for its GPU process first, to see whether it changes; a
    // browser just launched is asked nothing until the capture is over, as the showcase asks nothing.
    const before = own ? null : await processes(b);
    if (traced) await b.startTracing(undefined, { categories: TRACE_CATEGORIES });
    const page = await b.newPage(pageOptions);
    const shots: { start: number; end: number; error?: string }[] = [];
    const screenshot = page.screenshot.bind(page);
    (page as { screenshot: Page['screenshot'] }).screenshot = async (opts) => {
      if (drawn) await twoFrames(page);
      const start = Date.now();
      try {
        const png = await screenshot(opts);
        shots.push({ start, end: Date.now() });
        return png;
      } catch (e) {
        shots.push({ start, end: Date.now(), error: (e as Error).message.split('\n')[0] });
        throw e;
      }
    };
    let error: unknown = null;
    try {
      await body(page);
    } catch (e) {
      error = e;
    }
    const t1 = Date.now();
    // The trace stops before anything else is done to the page, so that it ends with the
    // capture, but a refused capture's runs on a little, to show what came after the refusal.
    if (traced && refused(error)) await new Promise((r) => setTimeout(r, TRACE_AFTER_REFUSAL_MS));
    const buffer = traced ? await b.stopTracing().catch(() => null) : null;
    const trace = buffer ? parseTrace(buffer) : null;
    const paint = await page.evaluate(paintTimes).catch((e: Error) => ({ error: e.message.split('\n')[0] }));
    await page.close().catch(() => {});
    const after = await processes(b);
    const shot = shots.find((s) => s.error) ?? shots.at(-1);
    if (shot && 'paints' in paint) {
      const first = paint.paints.find(([name]) => name === 'first-paint')?.[1];
      bump(`${label} ${first === undefined ? 'never-painted' : first <= shot.start ? 'painted-before-capture' : 'painted-after-capture-began'}`);
    }
    bump(`${label} captures`);
    if (before && before.gpu !== after.gpu) {
      bump(`${label} gpu-changed`);
      log(`gpu process changed kind=${label} ${before.gpu} -> ${after.gpu} at=${at()}`);
    }
    const outcome = !error ? 'ok' : refused(error) ? 'refused' : 'error';
    bump(`${label} ${outcome}`);
    const s = trace ? story(trace) : null;
    if (trace) {
      const stood = !s ? 'no-copy-in-trace' : s.created === null ? 'no-sink-in-trace' : s.created < 0 ? 'sink-before-copy' : 'sink-after-copy';
      bump(`${label} ${outcome} ${stood}`);
      // Every traced refusal prints its story; a traced capture that came back prints it when
      // the sink was not there before the copy, or for the first three of its kind.
      if (outcome !== 'ok' || stood !== 'sink-before-copy' || (counts.get(`${label} ok`) ?? 0) <= 3) {
        log(`story kind=${label} ${outcome} at=${at()} took=${t1 - t0}ms trace=${Math.round(trace.bytes / 2 ** 10)}KiB ${s ? told(s) : 'no copy reached viz'}`);
      }
    }
    if (outcome === 'ok') {
      if (shot) (took.get(label) ?? took.set(label, []).get(label))?.push(shot.end - shot.start);
      return;
    }
    if (outcome === 'error') {
      log(`error kind=${label} at=${at()} took=${t1 - t0}ms: ${(error as Error).message.split('\n')[0]}`);
      return;
    }
    refusals++;
    log(
      `REFUSED #${refusals} kind=${label} at=${at()} took=${t1 - t0}ms capture=${shot ? `${shot.end - shot.start}ms, began ${shot.start - t0}ms in` : 'not through page.screenshot'} ` +
        `gpu=${before?.gpu ?? '-'}->${after.gpu} load=${loadavg()[0].toFixed(1)} free=${Math.round(freemem() / 2 ** 20)}MiB paint=${JSON.stringify(paint)} shotStart=${shot?.start ?? '-'}`,
    );
    log(`  error: ${(error as Error).message.split('\n')[0]}`);
    if ((counts.get(`${label} refused`) ?? 0) > PRINTED_PER_KIND) return;
    const from = t0 - 1000;
    const to = t1 + 500;
    const lines = browserLines.filter((l) => l.pid === after.browser && l.t >= from && l.t <= to);
    log(`  browser log of pid ${after.browser}, ${lines.length} lines from ${from - t0}ms to +${to - t0}ms:`);
    for (const l of lines.slice(-200)) log(`  log +${l.t - t0}ms ${l.text.slice(0, 400)}`);
    if (trace) {
      const events = eventLines(trace, s?.sink ?? null);
      log(`  trace, ${events.length} events from 300 ms before the first copy:`);
      for (const line of events) log(`  trace ${line}`);
    }
    log(`  pressure: ${pressure()}`);
  } finally {
    if (own) await b.close().catch(() => {});
  }
}

/** The host's memory and CPU pressure, as Linux reports them. */
function pressure(): string {
  const read = (file: string): string => {
    try {
      return readFileSync(file, 'utf8').trim().split('\n')[0];
    } catch {
      return '-';
    }
  };
  return `mem{${read('/proc/pressure/memory')}} cpu{${read('/proc/pressure/cpu')}} total=${Math.round(totalmem() / 2 ** 20)}MiB`;
}

/** Bands 100 px tall, each a colour that encodes its index, as in test/screenshot.test.ts. */
const bands = (count: number): string => Array.from({ length: count }, (_, n) => `<div${n === count - 1 ? ' id="end"' : ''} style="height:100px;background:rgb(${n % 256},${Math.floor(n / 256)},200)"></div>`).join('');
const BANDS_HTML = `<!doctype html><body style="margin:0">${bands(300)}</body>`;
const FEED_HTML = `<!doctype html><body style="margin:0"><div style="height:5000px"></div><div id="feed" style="margin-left:100px">${bands(300)}</div></body>`;
const SHORT_HTML = `<!doctype html><body style="margin:0">${bands(6)}</body>`;
const CARD_HTML = '<!doctype html><style>html,body{margin:0;background:transparent}.card{margin:24px;width:160px;height:80px;border-radius:24px;background:#1f6feb}</style><div class="card"></div>';
const script = (start: string, wait: string): string => `# Demo: Diagnostic

**Start:** \`${start}\`

## Steps

1. **The page is up**
   \`waitFor ${wait}\`
   _Prove:_ it shows — \`count ${wait} == 1\`
`;
const COVER = cardDocument(coverInnerHtml('sprintshow', 'Clear only the done tasks', 'A diagnostic still', 'base 1a2b3c4 → proposed 5d6e7f8 · 3 scenes from recorded evidence'));
const quiet = (): void => {};
const deadline = started + BUDGET_MS;
/** The way the i-th capture of a loop is taken: as the engine takes it, traced, drawn, then drawn and traced. */
const way = (i: number): { traced: boolean; drawn: boolean } => ({ traced: i % 2 === 1, drawn: Math.floor(i / 2) % 2 === 1 });

/** Captures through the screenshot command on new pages at scale 2 of one browser that stays up. */
async function commandLoop(kinds: { kind: string; file: string; start: string; wait: string; area: { fullPage?: boolean; selector?: string } }[], pages: Record<string, string>): Promise<void> {
  const b = await launch();
  const site = await serveSite(pages);
  try {
    for (let i = 0; Date.now() < deadline; i++) {
      for (const { kind, file, start, wait, area } of kinds) {
        await attempt({
          kind,
          browser: b,
          ...way(i),
          pageOptions: { deviceScaleFactor: 2 },
          body: (page) => captureScreenshot({ page, baseUrl: site.baseUrl, demo: parseDemoScript(script(start, wait)), outputPath: path.join(site.dir, file), ...area, log: quiet }).then(() => {}),
        });
      }
    }
  } finally {
    await site.close();
    await b.close();
  }
}

async function coverLoop(worker: number): Promise<void> {
  const { dir, cleanup } = scratchDir();
  try {
    for (let i = 0; Date.now() < deadline; i++) {
      await attempt({
        kind: 'cover',
        browser: launch,
        ...way(i),
        pageOptions: { viewport: VIEWPORT },
        body: async (page) => {
          // As the showcase's still draws its cover: set the document, check what it holds, capture.
          await page.setContent(COVER, { waitUntil: 'load' });
          await page.evaluate(() => document.body.scrollHeight <= document.body.clientHeight);
          await page.screenshot({ path: path.join(dir, `cover-${worker}.png`) });
        },
      });
    }
  } finally {
    cleanup();
  }
}

async function roundsLoop(): Promise<void> {
  const site = await serveSite({ 'card.html': CARD_HTML });
  try {
    while (Date.now() < deadline) {
      const b = await launch();
      try {
        await Promise.all(
          [1, 2, 3].map((n) =>
            attempt({
              kind: 'rounds',
              browser: b,
              traced: false,
              drawn: false,
              pageOptions: {},
              body: async (page) => {
                await captureScreenshot({ page, baseUrl: site.baseUrl, demo: parseDemoScript(script('/card.html', '.card')), outputPath: path.join(site.dir, `clear-${n}.png`), selector: '.card', transparent: true, log: quiet });
                await captureScreenshot({ page, baseUrl: site.baseUrl, demo: parseDemoScript(script('/card.html', '.card')), outputPath: path.join(site.dir, `opaque-${n}.png`), selector: '.card', log: quiet });
              },
            }),
          ),
        );
      } finally {
        await b.close();
      }
    }
  } finally {
    await site.close();
  }
}

function report(when: string): void {
  const lines = [...counts].sort(([a], [b]) => a.localeCompare(b)).map(([k, n]) => `${k}=${n}`);
  log(`counts (${when}, ${at()}, load ${loadavg()[0].toFixed(1)}, free ${Math.round(freemem() / 2 ** 20)}MiB): ${lines.join(' ')}`);
  const times = [...took].sort(([a], [b]) => a.localeCompare(b)).map(([k, v]) => {
    const sorted = [...v].sort((x, y) => x - y);
    return `${k} min=${sorted[0]} median=${sorted[Math.floor(sorted.length / 2)]} max=${sorted.at(-1)}`;
  });
  log(`capture ms (${when}): ${times.join('; ')}`);
}

const { browser: probe } = await (async () => {
  try {
    return { browser: await chromium.launch({ headless: true }) };
  } catch {
    return { browser: null };
  }
})();
await probe?.close();

test('diagnostic: why Chromium refuses a capture on CI', { skip: probe ? false : 'no headless Chromium provisioned', timeout: 9.5 * 60_000 }, async () => {
  log(`node ${process.version}, ${cpus().length} cpus, ${Math.round(totalmem() / 2 ** 20)}MiB, budget ${BUDGET_MS / 1000}s, pressure ${pressure()}`);
  const timer = setInterval(() => report('running'), 60_000);
  try {
    const loops = [
      commandLoop(
        [
          { kind: 'pair-full', file: 'bands.png', start: '/bands.html', wait: '#end', area: { fullPage: true } },
          { kind: 'pair-selector', file: 'feed.png', start: '/feed.html', wait: '#end', area: { selector: '#feed' } },
        ],
        { 'bands.html': BANDS_HTML, 'feed.html': FEED_HTML },
      ),
      commandLoop([{ kind: 'nav', file: 'short.png', start: '/short.html', wait: '#end', area: {} }], { 'short.html': SHORT_HTML }),
      coverLoop(1),
      coverLoop(2),
      coverLoop(3),
      roundsLoop(),
    ].map((loop, i) =>
      loop.catch((e: Error) => {
        bump('loop failures');
        log(`loop ${i} failed at=${at()}: ${e.message.split('\n')[0]}`);
      }),
    );
    await Promise.all(loops);
  } finally {
    clearInterval(timer);
  }
  report('final');
  const top = [...errorLines].sort(([, a], [, b]) => b - a).slice(0, 40);
  log(`browser ERROR, WARNING and FATAL lines, ${errorLines.size} kinds:`);
  for (const [line, n] of top) log(`  ${n}x ${line}`);
});
