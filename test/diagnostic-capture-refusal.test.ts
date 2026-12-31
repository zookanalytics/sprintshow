// A diagnostic for ss-osply, run on CI from a draft PR that is never merged.
//
// On CI's Linux runners Chromium sometimes refuses a capture with "Unable to capture
// screenshot" within half a second: test/screenshot.test.ts's --selector capture of #feed
// at 256-pixel tiles, and the showcase's capture of its cover, the first in a browser just
// launched. Chromium answers so when six copies of the page's surface in a row come back
// empty. This file repeats those captures with the browser's own log on, beside rounds of
// fresh browsers like those that launch near the failing runs, to find which empty copy it
// is. Its loops run at once:
//
//   pair    test/screenshot.test.ts's two 256-pixel-tile captures in one browser that stays
//           up: the full page of bands, then #feed's top with --selector, each on a new page
//           at scale 2. Every other pair runs under Chromium's trace of the copy.
//   cover   the showcase's still of its cover: a browser just launched, a page at 1280x900,
//           setContent and a capture of the viewport. Two run at once, and every other one
//           runs under the trace.
//   rounds  the transparent-corners test's body: a browser just launched and three pages
//           at once, each taking a transparent capture of a card and then an opaque one.
//
// Each capture counts. A refusal prints the browser's log from a second before the capture
// to half a second after it, the GPU process's id before and after, when the page first
// painted, and, when traced, the trace events of the copy and the surfaces it named. Every
// line starts with DIAG.

import { test } from 'node:test';
import { createRequire } from 'node:module';
import { cpus, freemem, loadavg, totalmem } from 'node:os';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { chromium, type Browser, type BrowserContextOptions, type CDPSession, type Page } from 'playwright';

import { chromiumLaunchArgs, VIEWPORT } from '../src/browser.ts';
import { parseDemoScript } from '../src/demo-script.ts';
import { cardDocument, coverInnerHtml } from '../src/overlay.ts';
import { captureScreenshot } from '../src/screenshot.ts';
import { serveSite, scratchDir } from './browser-fixture.ts';

/** How long the loops start new captures for. The test script's --test-timeout ends a test at 10 minutes. */
const BUDGET_MS = Number(process.env.DIAG_BUDGET_MS ?? 8 * 60_000);
/** The refusals whose log and trace print in full; later ones print one line each. */
const PRINTED_REFUSALS = 12;

const LOG_ARGS = ['--enable-logging=stderr', '--v=1'];
const TRACE_CATEGORIES = ['viz', 'renderer_host', 'devtools', 'disabled-by-default-viz.surface_id_flow'];
/** The trace events that show where a copy of the page's surface went. */
const COPY_EVENTS = new Set([
  'FrameSinkManagerImpl::RequestCopyOfOutput',
  'FrameSinkManagerImpl::CreateCompositorFrameSink',
  'FrameSinkManagerImpl::InvalidateFrameSinkId',
  'FrameSinkManagerImpl::UnregisterFrameSinkHierarchy',
  'DelegatedFrameHost::EmbedSurface',
  'RenderWidgetHostImpl::WasShown',
  'RenderWidgetHostImpl::WasHidden',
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

interface Launched {
  browser: Browser;
  pid: number;
  cdp: CDPSession;
}

/** A browser launched as the engine and the tests launch one, with its log on. */
async function launch(): Promise<Launched> {
  const before = browserLines.length;
  const browser = await chromium.launch({ headless: true, args: [...chromiumLaunchArgs(), ...LOG_ARGS] });
  const cdp = await browser.newBrowserCDPSession();
  const { processInfo } = (await cdp.send('SystemInfo.getProcessInfo')) as { processInfo: { type: string; id: number }[] };
  const pid = processInfo.find((p) => p.type === 'browser')?.id ?? browserLines.slice(before).at(-1)?.pid ?? -1;
  return { browser, pid, cdp };
}

async function gpuPid(b: Launched): Promise<number | null> {
  try {
    const { processInfo } = (await b.cdp.send('SystemInfo.getProcessInfo')) as { processInfo: { type: string; id: number }[] };
    return processInfo.find((p) => p.type === 'GPU')?.id ?? null;
  } catch {
    return null;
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

interface TraceEvent {
  name: string;
  ph: string;
  pid: number;
  ts: number;
  args?: Record<string, unknown>;
}

/** The copy's events in a trace, one line each, timed from the trace's first such event. */
function copyEvents(buffer: Buffer): { lines: string[]; copies: number } {
  const parsed = JSON.parse(buffer.toString('utf8')) as { traceEvents?: TraceEvent[] } | TraceEvent[];
  const events = Array.isArray(parsed) ? parsed : (parsed.traceEvents ?? []);
  const names = new Map<number, string>();
  for (const e of events) if (e.ph === 'M' && e.name === 'process_name') names.set(e.pid, String(e.args?.name ?? e.pid));
  // A flow's start, step and end markers carry no arguments of their own; the slice beside each does.
  const kept = events.filter((e) => !['s', 't', 'f', 'M'].includes(e.ph) && (COPY_EVENTS.has(e.name) || e.name.startsWith('LocalSurfaceId.'))).sort((a, b) => a.ts - b.ts);
  const t0 = kept[0]?.ts ?? 0;
  const lines = kept.slice(-150).map((e) => {
    const args = Object.entries(e.args ?? {})
      .filter(([k]) => k !== 'data')
      .map(([k, v]) => `${k}=${typeof v === 'object' ? JSON.stringify(v) : String(v)}`)
      .join(' ');
    return `+${((e.ts - t0) / 1000).toFixed(1)}ms ${names.get(e.pid) ?? e.pid} ${e.name}${e.ph === 'X' || e.ph === 'B' ? '' : ` (${e.ph})`} ${args}`.trim();
  });
  return { lines, copies: kept.filter((e) => e.name === 'FrameSinkManagerImpl::RequestCopyOfOutput').length };
}

const refused = (e: unknown): boolean => /Unable to capture screenshot/.test((e as Error)?.message ?? '');

interface Attempt {
  /** The loop and capture, such as pair-selector. */
  kind: string;
  b: Launched;
  traced: boolean;
  pageOptions: BrowserContextOptions;
  /** Drive the page and take the capture. */
  body: (page: Page) => Promise<void>;
}

/** One capture on a new page of `b`, counted, and printed in full when Chromium refuses it. */
async function attempt({ kind, b, traced, pageOptions, body }: Attempt): Promise<void> {
  const label = `${kind}${traced ? '+trace' : ''}`;
  const t0 = Date.now();
  const gpuBefore = await gpuPid(b);
  if (traced) await b.browser.startTracing(undefined, { categories: TRACE_CATEGORIES });
  const page = await b.browser.newPage(pageOptions);
  const shots: { start: number; end: number; error?: string }[] = [];
  const screenshot = page.screenshot.bind(page);
  (page as { screenshot: Page['screenshot'] }).screenshot = async (opts) => {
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
  // The trace stops before anything else is done to the page, so that it ends with the capture.
  const trace = traced ? await b.browser.stopTracing().catch(() => null) : null;
  const paint = await page.evaluate(paintTimes).catch((e: Error) => ({ error: e.message.split('\n')[0] }));
  await page.close().catch(() => {});
  const gpuAfter = await gpuPid(b);
  const shot = shots.find((s) => s.error) ?? shots.at(-1);
  if (shot && 'paints' in paint) {
    const first = paint.paints.find(([name]) => name === 'first-paint')?.[1];
    bump(`${label} ${first === undefined ? 'never-painted' : first <= shot.start ? 'painted-before-capture' : 'painted-after-capture-began'}`);
  }
  bump(`${label} captures`);
  if (gpuBefore !== gpuAfter) {
    bump(`${label} gpu-changed`);
    log(`gpu process changed kind=${label} ${gpuBefore} -> ${gpuAfter} at=${at()}`);
  }
  if (!error) {
    bump(`${label} ok`);
    if (shot) (took.get(label) ?? took.set(label, []).get(label))?.push(shot.end - shot.start);
    if (trace && (counts.get(`${label} ok`) ?? 0) <= 2) {
      const { lines, copies } = copyEvents(trace);
      log(`ok kind=${label} took=${t1 - t0}ms copies=${copies} events=${lines.length}`);
      for (const line of lines.slice(-40)) log(`  trace ${line}`);
    }
    return;
  }
  if (!refused(error)) {
    bump(`${label} errors`);
    log(`error kind=${label} at=${at()} took=${t1 - t0}ms: ${(error as Error).message.split('\n')[0]}`);
    return;
  }
  refusals++;
  bump(`${label} refused`);
  log(
    `REFUSED #${refusals} kind=${label} at=${at()} took=${t1 - t0}ms capture=${shot ? `${shot.end - shot.start}ms, began ${shot.start - t0}ms in` : 'not through page.screenshot'} ` +
      `gpu=${gpuBefore}->${gpuAfter} load=${loadavg()[0].toFixed(1)} free=${Math.round(freemem() / 2 ** 20)}MiB paint=${JSON.stringify(paint)} shotStart=${shot?.start ?? '-'}`,
  );
  log(`  error: ${(error as Error).message.split('\n')[0]}`);
  if (refusals > PRINTED_REFUSALS) return;
  const from = t0 - 1000;
  const to = t1 + 500;
  const lines = browserLines.filter((l) => l.pid === b.pid && l.t >= from && l.t <= to);
  log(`  browser log, ${lines.length} lines from ${from - t0}ms to +${to - t0}ms:`);
  for (const l of lines.slice(-200)) log(`  log +${l.t - t0}ms ${l.text.slice(0, 400)}`);
  if (trace) {
    const { lines: events, copies } = copyEvents(trace);
    log(`  trace: ${copies} copy requests reached viz, ${events.length} events:`);
    for (const line of events) log(`  trace ${line}`);
  }
  log(`  pressure: ${pressure()}`);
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

/** Three hundred bands, 100 px tall, each a colour that encodes its index, as in test/screenshot.test.ts. */
const BAND_ROWS = Array.from({ length: 300 }, (_, n) => `<div${n === 299 ? ' id="end"' : ''} style="height:100px;background:rgb(${n % 256},${Math.floor(n / 256)},200)"></div>`).join('');
const BANDS_HTML = `<!doctype html><body style="margin:0">${BAND_ROWS}</body>`;
const FEED_HTML = `<!doctype html><body style="margin:0"><div style="height:5000px"></div><div id="feed" style="margin-left:100px">${BAND_ROWS}</div></body>`;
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

async function pairLoop(): Promise<void> {
  const b = await launch();
  const site = await serveSite({ 'bands.html': BANDS_HTML, 'feed.html': FEED_HTML, 'card.html': CARD_HTML });
  try {
    for (let i = 0; Date.now() < deadline; i++) {
      const traced = i % 2 === 1;
      const pageOptions = { deviceScaleFactor: 2 };
      await attempt({ kind: 'pair-full', b, traced, pageOptions, body: (page) => captureScreenshot({ page, baseUrl: site.baseUrl, demo: parseDemoScript(script('/bands.html', '#end')), outputPath: path.join(site.dir, 'bands.png'), fullPage: true, log: quiet }).then(() => {}) });
      await attempt({ kind: 'pair-selector', b, traced, pageOptions, body: (page) => captureScreenshot({ page, baseUrl: site.baseUrl, demo: parseDemoScript(script('/feed.html', '#end')), outputPath: path.join(site.dir, 'feed.png'), selector: '#feed', log: quiet }).then(() => {}) });
    }
  } finally {
    await site.close();
    await b.browser.close();
  }
}

async function coverLoop(worker: number): Promise<void> {
  const { dir, cleanup } = scratchDir();
  try {
    for (let i = 0; Date.now() < deadline; i++) {
      const b = await launch();
      try {
        await attempt({
          kind: 'cover',
          b,
          traced: i % 2 === 1,
          pageOptions: { viewport: VIEWPORT },
          body: async (page) => {
            // As the showcase's still draws its cover: set the document, check what it holds, capture.
            await page.setContent(COVER, { waitUntil: 'load' });
            await page.evaluate(() => document.body.scrollHeight <= document.body.clientHeight);
            await page.screenshot({ path: path.join(dir, `cover-${worker}.png`) });
          },
        });
      } finally {
        await b.browser.close();
      }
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
              b,
              traced: false,
              pageOptions: {},
              body: async (page) => {
                await captureScreenshot({ page, baseUrl: site.baseUrl, demo: parseDemoScript(script('/card.html', '.card')), outputPath: path.join(site.dir, `clear-${n}.png`), selector: '.card', transparent: true, log: quiet });
                await captureScreenshot({ page, baseUrl: site.baseUrl, demo: parseDemoScript(script('/card.html', '.card')), outputPath: path.join(site.dir, `opaque-${n}.png`), selector: '.card', log: quiet });
              },
            }),
          ),
        );
      } finally {
        await b.browser.close();
      }
    }
  } finally {
    await site.close();
  }
}

function report(when: string): void {
  const lines = [...counts].sort(([a], [b]) => a.localeCompare(b)).map(([k, n]) => `${k}=${n}`);
  log(`counts (${when}, ${at()}, load ${loadavg()[0].toFixed(1)}, free ${Math.round(freemem() / 2 ** 20)}MiB): ${lines.join(' ')}`);
  const times = [...took].sort(([a], [b]) => a.localeCompare(b)).map(([k, ms]) => {
    const sorted = [...ms].sort((x, y) => x - y);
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
    const loops = [pairLoop(), coverLoop(1), coverLoop(2), roundsLoop()].map((loop, i) =>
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
