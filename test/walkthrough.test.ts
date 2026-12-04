// Tests for the walkthrough (src/walkthrough.ts): its narration timing, and what it closes
// when it throws.
//
// The narration track is laid on the recording's own timeline. The recording starts with
// the first frame the page sends, which can come well after the page opens. A segment
// starts with the frame that first shows it, which can come well after the engine asked
// for it. The browser reports the frame that first shows a caption, and a card starts
// with the first frame drawn after the page added it. The track is silent until the cover
// appears, each clip starts in the frame that first shows its segment, and the last slot
// runs to the end of the recording, so `-shortest` cuts no picture.
//
// narrationSlots is pinned on its own. The recording's frames are pinned against a page
// drawn black at a known time, found in the video, and the recording holds one every
// 40 ms from its start. A narrated walkthrough is pinned end to end. It opens a page that
// draws 1 s after it is asked for and loads 1.5 s after that. The cover and the caption
// bar each keep the page busy for 1 s once the page has added them. So the recording may
// start with the blank page or with the page's first frame, the cover appears at least
// 2.5 s in, and the browser draws the cover and the first step's caption about 1 s after
// the page changed, and later still after the engine asked it to. A tone stands in for
// each clip in place of a real voice. The test reads, from the MP4, when each tone sounds
// and when the cover, the first step's caption and the closing card show. A step that ends
// at once comes before the closing card, so a slot held longer than its step would show
// as a late closing clip.
//
// A page walkthrough's video shows the failed caption of a step whose proof fails, drawn
// in ACCENT_FAIL. The page is white, and nothing else the engine draws on it is red, so
// the test looks for that red at the foot of the video's frames.
//
// A walkthrough that throws once its browser is up closes what it opened, and rejects:
// when its recorded context or that context's page cannot be made, when its pointer cannot
// be installed, and when its start page fails to load. One given no browser closes the one
// it launched, and one given a browser closes the context it opened there and leaves the
// browser open. `sprintshow run` then exits 1 and saves no video.
//
// The browser-backed tests need a headless Chromium, and skip without one. Those that run
// in this process need a real ffmpeg as well, and skip without it, while `sprintshow run`
// is given a stand-in (see browser-fixture.ts and assemble.test.ts).

import { test, describe, after } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { chromium, type Browser } from 'playwright';

import { parseDemoScript } from '../src/demo-script.ts';
import { captureWalkthrough, narrationSlots, watchRecording } from '../src/walkthrough.ts';
import { ffmpegBin, probeDuration } from '../src/ffmpeg.ts';
import { VIEWPORT, chromiumLaunchArgs } from '../src/browser.ts';
import { ACCENT_FAIL } from '../src/overlay.ts';
import { launchBrowser, scratchDir, serveSite, patchLuma, firstFrame, runCli, stubFfmpeg, writeFiles } from './browser-fixture.ts';

const { browser, skip } = await launchBrowser();
after(() => browser?.close());

// An origin whose server drops each connection it takes, so a page asked for there fails
// to load. It starts before any test is declared, as the browser does, since with a name
// pattern and --test-force-exit the runner cancels a test declared after a top-level await.
const dropper = createServer().on('connection', (socket) => socket.destroy());
await new Promise<void>((resolve) => dropper.listen(0, '127.0.0.1', resolve));
after(() => dropper.close());
const DROPPED = `http://127.0.0.1:${(dropper.address() as AddressInfo).port}`;

const needsFfmpeg = ffmpegBin() ? false : "ffmpeg un-provisioned (npm ≥12 blocks ffmpeg-static's install script) — `npm run provision:ffmpeg`";

test('the slots tile the recording: silent until the first mark, each segment from its mark, the last to the end', () => {
  const marks = [
    { narration: 'Cover', at: 1500.4 },
    { narration: 'Step one', at: 5680 },
    { narration: 'A step that ends at once', at: 6900 },
    { narration: 'Closing', at: 6912 },
  ];
  assert.deepEqual(narrationSlots(marks, 13440), [
    { narration: '', start: 0, duration: 1.5 },
    { narration: 'Cover', start: 1.5, duration: 4.18 },
    { narration: 'Step one', start: 5.68, duration: 1.22 },
    { narration: 'A step that ends at once', start: 6.9, duration: 0.012 },
    { narration: 'Closing', start: 6.912, duration: 6.528 },
  ]);
});

test('a slot of no length is dropped, and a mark outside the recording is held to it', () => {
  assert.deepEqual(
    narrationSlots(
      [
        { narration: 'Cover', at: -30 },
        { narration: 'Same ms', at: 2000 },
        { narration: 'Step', at: 2000.2 },
        { narration: 'Closing', at: 9000 },
      ],
      8000,
    ),
    [
      { narration: 'Cover', start: 0, duration: 2 },
      { narration: 'Step', start: 2, duration: 6 },
    ],
  );
});

/** The times the audio of `file` sounds after silence, in seconds, and 0 when it opens on sound. */
function onsets(file: string): number[] {
  const res = spawnSync(ffmpegBin() as string, ['-hide_banner', '-i', file, '-vn', '-af', 'silencedetect=n=-40dB:d=0.05', '-f', 'null', '-'], { encoding: 'utf8' });
  const ends = [...res.stderr.matchAll(/silence_end: ([\d.]+)/g)].map((m) => Number(m[1]));
  const firstSilence = res.stderr.match(/silence_start: (-?[\d.]+)/);
  return firstSilence && Number(firstSilence[1]) < 0.05 ? ends : [0, ...ends];
}

test('the recording starts at its first frame and holds a frame every 40 ms, and a change the page makes shows in the video from the first frame drawn after it', { skip: skip || needsFfmpeg }, async () => {
  const { dir, cleanup } = scratchDir();
  const context = await browser!.newContext({ viewport: VIEWPORT, recordVideo: { dir, size: VIEWPORT } });
  try {
    const page = await context.newPage();
    const recording = await watchRecording(page);
    // A page that has not drawn may send no frame for this long, and then the recording starts with the black.
    await page.waitForTimeout(600);
    const drawnAt = await page.evaluate(() => {
      document.documentElement.style.background = '#000';
      return performance.timeOrigin + performance.now();
    });
    await page.waitForTimeout(1000);
    const video = page.video();
    assert.ok(video, 'the context records the page');
    await context.close();
    const start = recording.start();
    const shown = recording.firstFrom(drawnAt);
    assert.ok(start !== null && shown !== null, 'the recording has a first frame, and a frame drawn after the page turned black');
    const frames = patchLuma(await video.path(), 320, 300);
    // A walkthrough counts the frames it cuts from its recording on this grid.
    assert.deepEqual(
      frames.map((f) => Math.round(f.t * 1000)),
      frames.map((_, i) => i * 40),
      'the recording holds a frame every 40 ms from its start',
    );
    const black = firstFrame(frames, 0, (l) => l < 100, 'the page drawn black');
    // The video is cut in 40 ms frames, and shows a drawn frame from the one that starts at
    // most a little over 40 ms before the frame was drawn.
    const at = (shown - start) / 1000;
    assert.ok(black >= at - 0.06 && black <= at + 0.02, `the frame drawn black is ${at}s into the recording, and the video shows it from ${black}s`);
  } finally {
    await context.close();
    cleanup();
  }
});

// The page answers DRAW_MS after it is asked for, and its image LOAD_MS after that. Once it
// has loaded, the first two things added anywhere in it, the cover and the caption bar,
// each keep it busy for BUSY_MS, so the browser draws each that long after the page added
// it. The engine adds both to its chrome's layer (chromeLayer in src/overlay.ts), so the
// page watches its whole body. The cover's draw adds that layer to the body in the same
// task, so the page's observer hears of the two in one call.
const DRAW_MS = 1000;
const LOAD_MS = 1500;
const BUSY_MS = 1000;
const PAGE =
  '<!doctype html><html><body style="margin:0;background:#fff;font:14px sans-serif">' +
  '<main id="app" style="height:100vh">The page draws, then loads once its image has.</main><img src="/slow.png" alt="">' +
  "<script>addEventListener('load', () => { let busy = 2; new MutationObserver((records, observer) => {" +
  'if (!records.some((r) => r.addedNodes.length)) return; if (--busy === 0) observer.disconnect();' +
  `const end = performance.now() + ${BUSY_MS}; while (performance.now() < end);` +
  '}).observe(document.body, { childList: true, subtree: true }); });</script></body></html>';
const SCRIPT = `# Demo: Narration timing

**Start:** \`/\`

## Steps

1. **The page is up**
   \`wait 800\`
   _Prove:_ the page shows — \`visible #app\`

2. **A step that ends at once**
   _Prove:_ the page still shows — \`visible #app\`

## Scrutiny

- Each clip starts with its segment.
`;

/** How far a clip may sit from the frame its segment first shows in. */
const TOLERANCE_S = 0.3;

test('a narrated walkthrough voices each segment when it shows in the recording, and runs its track to the recording\'s end', { skip: skip || needsFfmpeg, timeout: 300_000 }, async () => {
  const { dir, cleanup } = scratchDir();
  // A recording that holds no frame of the blank page starts when the page draws, and the
  // surface opens once the page has loaded.
  const server = createServer((req, res) => {
    if (req.url === '/slow.png') setTimeout(() => res.writeHead(404).end(), LOAD_MS);
    else setTimeout(() => res.writeHead(200, { 'Content-Type': 'text/html' }).end(PAGE), DRAW_MS);
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const baseUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;

  // Each clip is a 0.4 s tone, served where the engine asks for speech. The step that ends
  // at once is voiced with silence: its slot is too short to hear, and a tone in it would
  // run on into the closing card's clip, which then could not be told apart.
  const clip = (source: string): Uint8Array<ArrayBuffer> => {
    const file = path.join(dir, 'clip.mp3');
    execFileSync(ffmpegBin() as string, ['-y', '-f', 'lavfi', '-i', `${source}:duration=0.4`, '-c:a', 'libmp3lame', file], { stdio: ['ignore', 'pipe', 'pipe'] });
    return new Uint8Array(readFileSync(file));
  };
  const tone = clip('sine=frequency=880:sample_rate=24000');
  const hush = clip('anullsrc=r=24000:cl=mono');
  const realFetch = globalThis.fetch;
  const realKey = process.env.OPENAI_API_KEY;
  const asked: string[] = [];
  globalThis.fetch = (async (input: string | URL | Request, init?: RequestInit) => {
    const url = input instanceof Request ? input.url : String(input);
    if (!url.startsWith('https://api.openai.com/')) return realFetch(input, init);
    const text = JSON.parse(String(init?.body)).input as string;
    asked.push(text);
    return new Response(text === 'A step that ends at once' ? hush : tone, { status: 200, headers: { 'Content-Type': 'audio/mpeg' } });
  }) as typeof fetch;
  process.env.OPENAI_API_KEY = 'stub';

  try {
    const outputPath = path.join(dir, 'walk.mp4');
    const result = await captureWalkthrough({ browser: browser!, baseUrl, demo: parseDemoScript(SCRIPT), outputPath, keep: true, captureRoot: dir, log: () => {} });
    assert.equal(result.failures, 0);
    assert.equal(result.narrated, true, 'the walkthrough is narrated');
    assert.deepEqual(asked, ['Narration timing', 'The page is up', 'A step that ends at once', 'What to check critically'], 'each segment was voiced, and the lead-in was not');

    // The page is white, and the cover and the closing card cover it in the engine's dark
    // background, so each card shows from the first frame whose patch darkens. The caption
    // bar darkens the foot of the page. Each clip starts with what it voices.
    const frames = patchLuma(outputPath, 320, 300);
    const cover = firstFrame(frames, 0, (l) => l < 200, 'the cover');
    const between = firstFrame(frames, cover, (l) => l > 220, 'the page between the cards');
    // Near the end of a card's fade-out, a loaded browser can draw one frame with the card
    // darker than in the frame before. So the caption is the first frame whose foot is dark
    // while the page above it is light, and the closing card is looked for once it shows.
    const foot = patchLuma(outputPath, 640, 880);
    const captionFrame = foot.find((f, i) => f.t >= between && f.luma < 100 && frames[i].luma > 220);
    assert.ok(captionFrame, `no frame from ${between}s shows the first step's caption`);
    const caption = captionFrame.t;
    const closing = firstFrame(frames, caption, (l) => l < 200, 'the closing card');
    // A track laid from the cover's mark, as if the recording started there, would run this far ahead.
    assert.ok(cover > (LOAD_MS + BUSY_MS) / 1000 - TOLERANCE_S, `the cover shows once the page has loaded and is no longer busy with it, at ${cover}s`);
    const heard = onsets(outputPath);
    for (const [name, shown] of [['cover', cover], ["first step's caption", caption], ['closing card', closing]] as const) {
      const nearest = heard.reduce((a, b) => (Math.abs(b - shown) < Math.abs(a - shown) ? b : a), Infinity);
      assert.ok(Math.abs(nearest - shown) <= TOLERANCE_S, `the ${name} shows at ${shown}s, and the nearest clip starts at ${nearest}s (clips start at ${heard.join(', ')})`);
    }

    // -shortest keeps the whole picture: the MP4 runs as long as the recording.
    const kept = result.capturesDir as string;
    const recording = path.join(kept, readdirSync(kept).find((f) => f.endsWith('.webm')) as string);
    const length = probeDuration(recording);
    const mp4 = probeDuration(outputPath);
    assert.ok(mp4 >= length - 0.1, `the MP4 lasts ${mp4}s of the ${length}s recording`);

    // The slots the run used tile the recording, from its first frame to its last.
    const { segments } = JSON.parse(readFileSync(path.join(kept, 'manifest.json'), 'utf8')) as { segments: { narration: string; start: number; duration: number }[] };
    assert.equal(segments[0].narration, '', 'the recording opens on a silent slot');
    assert.equal(segments[0].start, 0);
    segments.forEach((s, i) => i && assert.ok(Math.abs(s.start - (segments[i - 1].start + segments[i - 1].duration)) < 0.0005, `slot ${i} starts where slot ${i - 1} ends`));
    const end = segments.at(-1)!.start + segments.at(-1)!.duration;
    assert.ok(Math.abs(end - length) < 0.05, `the slots end at ${end}s, where the ${length}s recording does`);
  } finally {
    globalThis.fetch = realFetch;
    if (realKey === undefined) delete process.env.OPENAI_API_KEY;
    else process.env.OPENAI_API_KEY = realKey;
    server.closeAllConnections();
    await new Promise<void>((resolve) => server.close(() => resolve()));
    cleanup();
  }
});

const FAILED_PROOF = `# Demo: A failed proof

**Start:** \`/\`

## Steps

1. **The page is up**
   _Fail if:_ the page shows — \`visible body\`
`;

/** The red difference (Cr, full range, BT.601) of a `#rrggbb` colour: 128 for a grey, more for a red. */
function redDifference(hex: string): number {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
  return 128 + 0.5 * r - 0.418688 * g - 0.081312 * b;
}

/** The greatest red difference (Cr) of any pixel in the bottom `rows` rows of each frame of `file`. */
function footRedDifference(file: string, rows: number): { t: number; cr: number }[] {
  const res = spawnSync(ffmpegBin() as string, ['-hide_banner', '-i', file, '-an', '-vf', `crop=iw:${rows}:0:ih-${rows},signalstats,metadata=print:key=lavfi.signalstats.VMAX`, '-f', 'null', '-'], { encoding: 'utf8', maxBuffer: 1 << 26 });
  return [...res.stderr.matchAll(/pts_time:([\d.]+)\s*\n[^\n]*lavfi\.signalstats\.VMAX=(\d+)/g)].map((m) => ({ t: Number(m[1]), cr: Number(m[2]) }));
}

test("a page walkthrough's video shows the failed caption of a step whose proof fails", { skip: skip || needsFfmpeg }, async () => {
  const site = await serveSite({ 'index.html': '<!doctype html><body style="margin:0;background:#fff;font:14px sans-serif">A white page.</body>' });
  const { dir, cleanup } = scratchDir();
  try {
    const outputPath = path.join(dir, 'walk.mp4');
    const result = await captureWalkthrough({ browser: browser!, baseUrl: site.baseUrl, demo: parseDemoScript(FAILED_PROOF), outputPath, noNarrate: true, captureRoot: dir, log: () => {} });
    assert.equal(result.failures, 1, 'the step failed its proof');
    // The caption bar sits in the bottom 100 rows of a frame, which shows the failed caption
    // once a pixel there is nearer the failure's red than grey.
    const foot = footRedDifference(outputPath, 100);
    assert.ok(foot.length > 0, "ffmpeg read the video's frames");
    const red = (128 + redDifference(ACCENT_FAIL)) / 2;
    const peak = Math.max(...foot.map((f) => f.cr));
    assert.ok(peak > red, `no frame shows the failed caption: the foot's greatest red difference is ${peak}, and the failure's red reads above ${red}`);
  } finally {
    await site.close();
    cleanup();
  }
});

const ONE_STEP = `# Demo: Teardown

**Start:** \`/\`

## Steps

1. **The page is up**
   _Prove:_ the page shows — \`visible body\`
`;

/** A call of a walkthrough's setup: making its recorded context, that context's page, or the init script that installs its pointer. */
type SetupCall = 'newContext' | 'newPage' | 'addInitScript';

/** Make `browser` reject `call` when a walkthrough's setup makes it, with an error named for the call. */
function failSetup(browser: Browser, call: SetupCall): void {
  const refused = (): never => {
    throw new Error(`${call} refused by the test`);
  };
  const newContext = browser.newContext.bind(browser);
  browser.newContext = async (options) => {
    if (call === 'newContext') refused();
    const context = await newContext(options);
    const newPage = context.newPage.bind(context);
    context.newPage = async () => {
      if (call === 'newPage') refused();
      const page = await newPage();
      page.addInitScript = async () => refused();
      return page;
    };
    return context;
  };
}

// Each point past its browser's launch at which a walkthrough is made to throw, and the
// message of the error it throws there.
const THROWS: { what: string; call: SetupCall | null; error: RegExp }[] = [
  { what: 'its recorded context cannot be made', call: 'newContext', error: /^newContext refused by the test$/ },
  { what: "that context's page cannot be made", call: 'newPage', error: /^newPage refused by the test$/ },
  { what: 'its pointer cannot be installed', call: 'addInitScript', error: /^addInitScript refused by the test$/ },
  { what: 'its start page fails to load', call: null, error: /page\.goto: net::ERR_/ },
];

describe('a walkthrough that throws once its browser is up closes what it opened', { skip: skip || needsFfmpeg }, () => {
  for (const { what, call, error } of THROWS) {
    test(`given no browser, it closes the one it launched, and rejects, when ${what}`, async () => {
      const { dir, cleanup } = scratchDir();
      const launch = chromium.launch;
      let launched: Browser | undefined;
      chromium.launch = async (options) => {
        launched = await launch.call(chromium, options);
        if (call) failSetup(launched, call);
        return launched;
      };
      try {
        const walk = captureWalkthrough({ baseUrl: DROPPED, demo: parseDemoScript(ONE_STEP), outputPath: path.join(dir, 'walk.mp4'), noNarrate: true, captureRoot: dir, log: () => {} });
        await assert.rejects(walk, { message: error });
        assert.ok(launched, 'the walkthrough launched a browser');
        assert.equal(launched.isConnected(), false, 'the walkthrough closed the browser it launched');
      } finally {
        chromium.launch = launch;
        await launched?.close();
        cleanup();
      }
    });

    test(`given a browser, it closes the context it opened there, leaves the browser open, and rejects, when ${what}`, async () => {
      const { dir, cleanup } = scratchDir();
      const given = await chromium.launch({ headless: true, args: chromiumLaunchArgs() });
      try {
        if (call) failSetup(given, call);
        const walk = captureWalkthrough({ browser: given, baseUrl: DROPPED, demo: parseDemoScript(ONE_STEP), outputPath: path.join(dir, 'walk.mp4'), noNarrate: true, captureRoot: dir, log: () => {} });
        await assert.rejects(walk, { message: error });
        assert.equal(given.isConnected(), true, 'the walkthrough leaves open the browser it was given');
        // A count, since a failing deepEqual would inspect each context Playwright still holds, which takes minutes.
        assert.equal(given.contexts().length, 0, 'the walkthrough closed the context it opened');
      } finally {
        await given.close();
        cleanup();
      }
    });
  }
});

test('`sprintshow run` exits 1, and saves no video, when its walkthrough throws once its browser is up', { skip, timeout: 120_000 }, async () => {
  const { dir, cleanup } = scratchDir();
  try {
    writeFiles(dir, { 'demo.md': ONE_STEP });
    const env = { ...process.env, FFMPEG_BIN: stubFfmpeg(dir), OPENAI_API_KEY: '' };
    const res = await runCli(['run', 'demo.md', '--base-url', DROPPED, '--no-narrate', '-o', 'walk.mp4'], { cwd: dir, env, timeout: 90_000 });
    assert.equal(res.code, 1, res.code === null ? 'the run was still going 90 s after it started' : `${res.stdout}${res.stderr}`);
    assert.match(res.stderr, /page\.goto: net::ERR_/);
    assert.equal(existsSync(path.join(dir, 'walk.mp4')), false, 'the run saved no video');
  } finally {
    cleanup();
  }
});
