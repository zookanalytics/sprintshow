// A diagnostic for ss-xoaqh, run on CI from a draft PR that is never merged.
//
// test/screenshot.test.ts's transparent-corners test takes a transparent capture of a
// rounded card and then an opaque one on the same page, and on CI the opaque one sometimes
// comes out with a transparent background. This file's earlier runs found the cause: the
// page had not drawn its background again before the next capture loaded it, and a wait
// for one drawn frame between the captures prevented it.
//
// This run measures how often the test the fix adds fails without the fix. Its body runs
// again and again: four rounds, each of which launches a browser and takes a transparent
// capture and then an opaque one on each of three pages at once. In turn with it, the same
// body runs with the wait the fix adds, a capture of one pixel after each transparent
// capture. The counts print each minute and at the end, and each wrong corner prints as it
// is found. Every line starts with DIAG.

import { test } from 'node:test';
import { cpus, loadavg } from 'node:os';
import path from 'node:path';

import { parseDemoScript } from '../src/demo-script.ts';
import { captureScreenshot } from '../src/screenshot.ts';
import { launchBrowser, serveSite, pngPixels } from './browser-fixture.ts';

/** How long the file starts runs for. Node 22 ends a test file at the test script's --test-timeout of 10 minutes. */
const BUDGET_MS = Number(process.env.DIAG_BUDGET_MS ?? 7 * 60_000);

const { browser: probe, skip } = await launchBrowser();
await probe?.close();

/** The card page and script of test/screenshot.test.ts. */
const CARD_HTML = '<!doctype html><style>html,body{margin:0;background:transparent}.card{margin:24px;width:160px;height:80px;border-radius:24px;background:#1f6feb}</style><div class="card"></div>';
const CARD = `# Demo: Rounded card

**Start:** \`/card.html\`

## Steps

1. **A rounded card on a page that paints no background**
   \`waitFor .card\`
   _Prove:_ the card shows — \`visible .card\`
`;
const quiet = (): void => {};

type Kind = 'body' | 'body+wait';

const started = performance.now();
const at = (): string => `${((performance.now() - started) / 1000).toFixed(1)}s`;
const log = (line: string): void => console.log(`DIAG ${line}`);
const counts = new Map<string, number>();
const bump = (key: string): void => void counts.set(key, (counts.get(key) ?? 0) + 1);

function report(when: string): void {
  const lines = [...counts].sort(([a], [b]) => a.localeCompare(b)).map(([k, n]) => `${k}=${n}`);
  log(`counts (${when}, ${at()}, load ${loadavg()[0].toFixed(1)}): ${lines.join(' ')}`);
}

/** One run of the test's body, as test/screenshot.test.ts has it, with the fix's wait when `kind` asks for it. Returns how many opaque captures came out wrong. */
async function body(kind: Kind, run: number): Promise<number> {
  const site = await serveSite({ 'card.html': CARD_HTML });
  let wrong = 0;
  try {
    for (let round = 1; round <= 4; round++) {
      const { browser: own } = await launchBrowser();
      try {
        const corners = await Promise.all(
          [1, 2, 3].map(async (n) => {
            const page = await own!.newPage();
            const opaque = path.join(site.dir, `opaque-${round}-${n}.png`);
            await captureScreenshot({ page, baseUrl: site.baseUrl, demo: parseDemoScript(CARD), outputPath: path.join(site.dir, `clear-${round}-${n}.png`), selector: '.card', transparent: true, log: quiet });
            if (kind === 'body+wait') await page.screenshot({ clip: { x: 0, y: 0, width: 1, height: 1 }, caret: 'initial' });
            await captureScreenshot({ page, baseUrl: site.baseUrl, demo: parseDemoScript(CARD), outputPath: opaque, selector: '.card', log: quiet });
            return (await pngPixels(opaque, [{ x: 0, y: 0 }]))[0][3];
          }),
        );
        for (const [i, alpha] of corners.entries()) {
          bump(`${kind} pairs`);
          if (alpha !== 255) {
            wrong++;
            bump(`${kind} pairs wrong`);
            log(`wrong kind=${kind} run=${run} round=${round} page=${i + 1} alpha=${alpha} at=${at()}`);
          }
        }
      } finally {
        await own?.close();
      }
    }
  } finally {
    await site.close();
  }
  return wrong;
}

test("diagnostic: how often the fix's test fails without the fix", { skip, timeout: 9.5 * 60_000 }, async () => {
  log(`node ${process.version}, ${cpus().length} cpus, budget ${BUDGET_MS / 1000}s`);
  let run = 0;
  let nextReport = started + 60_000;
  while (performance.now() - started < BUDGET_MS) {
    const kind: Kind = run % 2 === 0 ? 'body' : 'body+wait';
    try {
      const wrong = await body(kind, run);
      bump(`${kind} runs`);
      if (wrong > 0) bump(`${kind} runs failed`);
    } catch (e) {
      bump(`${kind} errors`);
      log(`error kind=${kind} run=${run} at=${at()}: ${(e as Error).message.split('\n')[0]}`);
    }
    run++;
    if (performance.now() >= nextReport) {
      report(`after run ${run}`);
      nextReport += 60_000;
    }
  }
  report(`final, ${run} runs`);
});
