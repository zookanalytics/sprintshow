// A diagnostic for ss-xoaqh, run on CI from a draft PR that is never merged.
//
// test/screenshot.test.ts's transparent-corners test takes a transparent capture of a
// rounded card and then an opaque one on the same page. On CI the opaque one sometimes
// reads alpha 0 at its corner. This file repeats that sequence beside two controls, and
// reads every PNG both outside the browser and through the page:
//
// - test: a transparent capture, then an opaque one on the same page, as the test takes them.
// - opaque-twice: two opaque captures on one page.
// - fresh-page: a transparent capture on one page, then an opaque one on a fresh page.
//
// It runs in rounds. Each round launches a browser as the test file does and starts a mix
// of the three sequences at once, as the test file's describe block starts its tests. Every
// other three rounds also start a full-page capture of a tall page at scale 2 on the same
// browser, like the captures the test runs beside. A capture whose reading is not what it
// should be prints both readings and its PNG as base64, and the counts print each minute
// and at the end. Every line starts with DIAG.

import { test } from 'node:test';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { cpus, loadavg } from 'node:os';
import path from 'node:path';
import type { Browser, Page } from 'playwright';

import { parseDemoScript } from '../src/demo-script.ts';
import { captureScreenshot } from '../src/screenshot.ts';
import { launchBrowser, serveSite, pngPixels, alphaAt } from './browser-fixture.ts';

/** How long the file starts rounds for. Node 22 ends a test file at the test script's --test-timeout of 10 minutes. */
const BUDGET_MS = Number(process.env.DIAG_BUDGET_MS ?? 7 * 60_000);
/** How many sequences each round starts at once, in turn. */
const SIZES = [3, 9, 18];
/** The longest one sequence may take before it counts as an error. */
const SEQUENCE_LIMIT_MS = 90_000;

const { browser: probe, skip } = await launchBrowser();
await probe?.close();

/** The card page and script of test/screenshot.test.ts's transparent-corners test. */
const CARD_HTML = '<!doctype html><style>html,body{margin:0;background:transparent}.card{margin:24px;width:160px;height:80px;border-radius:24px;background:#1f6feb}</style><div class="card"></div>';
const CARD = `# Demo: Rounded card

**Start:** \`/card.html\`

## Steps

1. **A rounded card on a page that paints no background**
   \`waitFor .card\`
   _Prove:_ the card shows — \`visible .card\`
`;
const quiet = (): void => {};

/** A page 16000 CSS pixels tall, for the capture some rounds run beside the sequences. */
const TALL_HTML = `<!doctype html><style>body{margin:0}div{height:400px}div:nth-child(odd){background:#1f6feb}div:nth-child(even){background:#f0a020}</style>${'<div></div>'.repeat(40)}`;
const TALL = `# Demo: Tall page

**Start:** \`/tall.html\`

## Steps

1. **A tall page**
   \`waitFor div\`
   _Prove:_ the page shows — \`visible div\`
`;

type Kind = 'test' | 'opaque-twice' | 'fresh-page';
const KINDS: Kind[] = ['test', 'opaque-twice', 'fresh-page'];
type Which = 'first' | 'second';
type Point = 'corner' | 'centre';
const POINTS: Record<Point, { x: number; y: number }> = { corner: { x: 0, y: 0 }, centre: { x: 80, y: 40 } };

/** The alpha each capture of a sequence should hold at each point. */
const EXPECTED: Record<Kind, Record<Which, Record<Point, number>>> = {
  test: { first: { corner: 0, centre: 255 }, second: { corner: 255, centre: 255 } },
  'opaque-twice': { first: { corner: 255, centre: 255 }, second: { corner: 255, centre: 255 } },
  'fresh-page': { first: { corner: 0, centre: 255 }, second: { corner: 255, centre: 255 } },
};

/** One capture read outside the browser (its PNG's color type, and the RGBA pngPixels decodes) and through the page (alphaAt). */
interface Reading {
  colorType: number;
  outside: Record<Point, number[]>;
  page: Record<Point, number>;
}

/** What a sequence found that is not what it should be, and what was read again to tell why. */
interface Wrong {
  which: Which;
  reads: string[];
  reading: Reading;
  png: Buffer;
  followUp?: Record<string, unknown>;
}

const started = performance.now();
const at = (): string => `${((performance.now() - started) / 1000).toFixed(1)}s`;
const log = (line: string): void => console.log(`DIAG ${line}`);

/** Counts by key, such as `test second page corner`. */
const counts = new Map<string, number>();
const bump = (key: string): void => void counts.set(key, (counts.get(key) ?? 0) + 1);
const printed = new Set<string>();

function colorType(png: Buffer): number {
  return png[25];
}

/** The sequences each kind ran, and the readings of each capture, point and read that were not what they should be. */
function report(when: string): void {
  const lines = [...counts].sort(([a], [b]) => a.localeCompare(b)).map(([k, n]) => `${k}=${n}`);
  log(`counts (${when}, ${at()}, load ${loadavg()[0].toFixed(1)}): ${lines.join(' ')}`);
}

function wrongReads(kind: Kind, which: Which, reading: Reading): string[] {
  const wrong: string[] = [];
  for (const point of ['corner', 'centre'] as Point[]) {
    const want = EXPECTED[kind][which][point];
    if (reading.outside[point][3] !== want) wrong.push(`outside ${point}`);
    if (reading.page[point] !== want) wrong.push(`page ${point}`);
  }
  return wrong;
}

async function readOutside(file: string): Promise<Pick<Reading, 'colorType' | 'outside'>> {
  const png = readFileSync(file);
  const [corner, centre] = await pngPixels(file, [POINTS.corner, POINTS.centre]);
  return { colorType: colorType(png), outside: { corner, centre } };
}

/** A full-page capture of the tall page at scale 2 on `browser`. */
async function tallCapture(browser: Browser): Promise<void> {
  const site = await serveSite({ 'tall.html': TALL_HTML });
  const page = await browser.newPage({ deviceScaleFactor: 2 });
  try {
    await captureScreenshot({ page, baseUrl: site.baseUrl, demo: parseDemoScript(TALL), outputPath: path.join(site.dir, 'tall.png'), fullPage: true, log: quiet });
  } finally {
    await page.close();
    await site.close();
  }
}

/** Run one sequence of `kind` on `browser` and count what it read. */
async function sequence(browser: Browser, kind: Kind, round: number, size: number, beside: boolean): Promise<void> {
  const site = await serveSite({ 'card.html': CARD_HTML });
  const page = await browser.newPage();
  let fresh: Page | null = null;
  try {
    const first = path.join(site.dir, 'first.png');
    const second = path.join(site.dir, 'second.png');
    const t0 = performance.now();
    await captureScreenshot({ page, baseUrl: site.baseUrl, demo: parseDemoScript(CARD), outputPath: first, selector: '.card', transparent: kind !== 'opaque-twice', log: quiet });
    const t1 = performance.now();
    if (kind === 'fresh-page') fresh = await browser.newPage();
    const reader = fresh ?? page;
    await captureScreenshot({ page: reader, baseUrl: site.baseUrl, demo: parseDemoScript(CARD), outputPath: second, selector: '.card', log: quiet });
    const t2 = performance.now();
    // Through the page that took the second capture, in the order the test reads.
    const firstCorner = await alphaAt(reader, first, 0, 0);
    const firstCentre = await alphaAt(reader, first, 80, 40);
    const secondCorner = await alphaAt(reader, second, 0, 0);
    const secondCentre = await alphaAt(reader, second, 80, 40);
    const readings: Record<Which, Reading> = {
      first: { ...(await readOutside(first)), page: { corner: firstCorner, centre: firstCentre } },
      second: { ...(await readOutside(second)), page: { corner: secondCorner, centre: secondCentre } },
    };
    bump(`${kind} sequences`);
    if (beside) bump(`${kind} sequences beside a tall capture`);
    const wrongs: Wrong[] = [];
    for (const which of ['first', 'second'] as Which[]) {
      bump(`${kind} ${which} colortype${readings[which].colorType}`);
      const reads = wrongReads(kind, which, readings[which]);
      for (const r of reads) bump(`${kind} ${which} ${r}`);
      if (reads.length) wrongs.push({ which, reads, reading: readings[which], png: readFileSync(which === 'first' ? first : second) });
    }
    if (!wrongs.length) return;
    // What the page shows now, and whether a read or a capture again comes out the same.
    for (const w of wrongs) {
      if (w.which !== 'second') continue;
      const followUp: Record<string, unknown> = {};
      followUp.pageCornerAgain = await alphaAt(reader, second, 0, 0);
      const other = await browser.newPage();
      try {
        followUp.freshPageCorner = await alphaAt(other, second, 0, 0);
      } finally {
        await other.close();
      }
      const still = path.join(site.dir, 'still.png');
      await reader.locator('.card').screenshot({ path: still, type: 'png' });
      followUp.stillWithoutNavigating = (await pngPixels(still, [POINTS.corner]))[0];
      const again = path.join(site.dir, 'again.png');
      await captureScreenshot({ page: reader, baseUrl: site.baseUrl, demo: parseDemoScript(CARD), outputPath: again, selector: '.card', log: quiet });
      followUp.captureAgain = (await pngPixels(again, [POINTS.corner]))[0];
      w.followUp = followUp;
    }
    for (const w of wrongs) {
      const hash = createHash('sha1').update(w.png).digest('hex').slice(0, 12);
      log(
        `wrong kind=${kind} capture=${w.which} reads=[${w.reads.join(', ')}] round=${round} size=${size} beside=${beside} at=${at()} load=${loadavg()[0].toFixed(1)} ` +
          `ms=[${Math.round(t1 - t0)}, ${Math.round(t2 - t1)}] reading=${JSON.stringify(w.reading)} png=${hash} bytes=${w.png.length}` +
          (w.followUp ? ` followUp=${JSON.stringify(w.followUp)}` : ''),
      );
      if (!printed.has(hash)) {
        printed.add(hash);
        log(`png ${hash} ${w.png.toString('base64')}`);
      }
    }
  } finally {
    await fresh?.close();
    await page.close();
    await site.close();
  }
}

test('diagnostic: an opaque capture after a transparent one on the same page, beside two controls', { skip, timeout: 9.5 * 60_000 }, async () => {
  const head = await launchBrowser();
  log(`node ${process.version}, chromium ${head.browser?.version()}, ${cpus().length} cpus, budget ${BUDGET_MS / 1000}s`);
  await head.browser?.close();
  let round = 0;
  let nextReport = started + 60_000;
  while (performance.now() - started < BUDGET_MS) {
    const size = SIZES[round % SIZES.length];
    const beside = Math.floor(round / SIZES.length) % 2 === 1;
    const { browser } = await launchBrowser();
    try {
      const tall = beside ? tallCapture(browser as Browser).catch((e: Error) => log(`error tall capture round=${round} at=${at()}: ${e.message.split('\n')[0]}`)) : null;
      await Promise.all(
        Array.from({ length: size }, async (_, i) => {
          const kind = KINDS[(round + i) % KINDS.length];
          let timer: NodeJS.Timeout | undefined;
          // A sequence that runs past its limit fails once the round closes its browser, unseen.
          const run = sequence(browser as Browser, kind, round, size, beside);
          run.catch(() => {});
          try {
            await Promise.race([run, new Promise((_, reject) => (timer = setTimeout(() => reject(new Error(`took over ${SEQUENCE_LIMIT_MS} ms`)), SEQUENCE_LIMIT_MS)))]);
          } catch (e) {
            bump(`${kind} errors`);
            log(`error kind=${kind} round=${round} size=${size} at=${at()}: ${(e as Error).message.split('\n')[0]}`);
          } finally {
            clearTimeout(timer);
          }
        }),
      );
      await tall;
    } finally {
      await browser?.close();
    }
    round++;
    if (performance.now() >= nextReport) {
      report(`after round ${round}`);
      nextReport += 60_000;
    }
  }
  report(`final, ${round} rounds`);
});
