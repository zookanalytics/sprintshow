// Tests for the text a capture of a terminal script hands back (src/capture-text.ts): the
// record written beside each output, the PNG `sprintshow screenshot` saves, a run's video,
// and a run's directory of screenshots, of the command the shell was started with and the
// text each picture or video shows.
//
// They pin where each record is written and what it holds, that a run's screenshot
// directory still holds its PNGs alone, and that a page script's capture and `assemble`
// each write none and remove the one a terminal script's capture left beside the same
// output. They pin a picture's text against the rows xterm drew in the page when it was
// taken, for the screen and for the whole session, and a run's screenshots against the
// screen each step left. They pin that holding the shell's output keeps the window as it
// was read, that a hold, and a screenshot, draw the update a program has not ended under
// synchronized output, and that a terminal opened to be recorded notes every line xterm
// draws, as the page's rows show them. A video's text holds its cover, captions and
// closing card, and the lines its terminal showed: a proof video's, the window as each
// step left it, a cleared line among them, and a walkthrough's, also lines that scrolled
// away, a clear erased, or a full-screen program drew within a step. A screenshot whose
// record cannot be written saves nothing, and neither does a run with a video whose
// screenshots' record cannot be written, or a page script's capture or an assemble that
// cannot remove an earlier record.
//
// The tests that drive a page need a headless Chromium and skip without one (see
// browser-fixture.ts).

import { test, describe, after } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync } from 'node:fs';
import path from 'node:path';
import type { Page } from 'playwright';

import { parseDemoScript, type Demo } from '../src/demo-script.ts';
import { openSurface, runStep, VIEWPORT, type Surface } from '../src/browser.ts';
import { captureScreenshot } from '../src/screenshot.ts';
import { drawnLines, shownLines } from '../src/terminal.ts';
import { pictureText, textRecordPath, videoText, writeTextRecord, type TextRecord } from '../src/capture-text.ts';
import { launchBrowser, scratchDir, writeFiles, runCli, runDirs, stubFfmpeg, type CliRun } from './browser-fixture.ts';

const { browser, skip } = await launchBrowser();
after(() => browser?.close());

const SHELL = ['bash', '--noprofile', '--norc'];
const quiet = (): void => {};
const sleep = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms));

/** The record beside `output`. */
function recordOf(output: string): TextRecord {
  return JSON.parse(readFileSync(textRecordPath(output), 'utf8')) as TextRecord;
}

/** The text of each row xterm drew in the page, less its trailing blanks, read from the page's own elements. */
function drawnRows(page: Page): Promise<string[]> {
  return page.evaluate(() => [...document.querySelectorAll('.xterm-rows > div')].map((row) => (row.textContent ?? '').trimEnd()));
}

/** The title the terminal window shows, read from the page. */
function windowTitle(page: Page): Promise<string> {
  return page.evaluate(() => document.getElementById('ss-title')?.textContent ?? '');
}

/** Bring `md`'s terminal up in a fresh page, recorded or not, hand it to `use`, then end the session and close the page. */
async function withTerminal(md: string, cwd: string, recorded: boolean, use: (page: Page, demo: Demo, surface: Surface) => Promise<void>): Promise<void> {
  const page = await browser!.newPage({ viewport: VIEWPORT });
  const demo = parseDemoScript(md);
  const surface = await openSurface(page, demo, { cwd, recorded, log: quiet });
  try {
    await use(page, demo, surface);
  } finally {
    await surface.close();
    await page.close();
  }
}

/** Run every step of `demo` through the step runner, and fail unless each proof held. */
async function runSteps(page: Page, demo: Demo): Promise<void> {
  for (const step of demo.steps) assert.equal((await runStep(page, '', step, demo.steps.length, false, quiet)).proved, true, `step ${step.index}`);
}

describe('the text record', () => {
  test("a record's path is its output's, a file's or a directory's, with .text.json added", () => {
    assert.equal(textRecordPath('shots/one.png'), path.resolve('shots/one.png.text.json'));
    assert.equal(textRecordPath('demos/terminal.mp4'), path.resolve('demos/terminal.mp4.text.json'));
    assert.equal(textRecordPath('/tmp/run/shots/'), '/tmp/run/shots.text.json');
  });

  test("a picture's text keeps its blank lines up to the last that holds text, and a video's holds each line with text once, where it first shows", () => {
    assert.equal(pictureText(['Title', '$ ls', '', 'a', '$', '', '']), 'Title\n$ ls\n\na\n$');
    assert.equal(pictureText(['Title']), 'Title');
    assert.equal(videoText(['Title', '$', '', '$ ls', 'a', '$', 'a', 'b']), 'Title\n$\n$ ls\na\nb');
  });

  test('a record names its shell and each capture, by its path from the directory the record is in', () => {
    const { dir, cleanup } = scratchDir();
    try {
      const shots = path.join(dir, 'shots');
      const file = writeTextRecord(shots, SHELL, [
        { path: path.join(shots, '01-one.png'), text: 'T\n$ echo one\none\n$' },
        { path: path.join(shots, '02-two.png'), text: 'T\n$' },
      ]);
      assert.equal(file, path.join(dir, 'shots.text.json'));
      assert.deepEqual(recordOf(shots), {
        shell: SHELL,
        captures: [
          { file: path.join('shots', '01-one.png'), text: 'T\n$ echo one\none\n$' },
          { file: path.join('shots', '02-two.png'), text: 'T\n$' },
        ],
      });
      assert.match(readFileSync(file, 'utf8'), /\n$/, 'the record ends its last line');
    } finally {
      cleanup();
    }
  });
});

describe('the text a terminal window shows', { concurrency: true, skip }, () => {
  test('a recorded terminal notes every line xterm draws: lines that scroll away, that a clear erases, and that a full-screen program draws', async () => {
    const md = [
      '# Demo: Drawn',
      '',
      '**Terminal:** 100x6',
      '',
      '## Steps',
      '',
      '1. **Lines scroll away**',
      '   `run for i in 1 2 3 4 5 6 7 8; do echo line-$i; sleep 0.05; done`',
      '',
      '2. **A line is cleared**',
      "   `run echo erased; sleep 0.3; printf '\\033[H\\033[2J'`",
      '',
      '3. **A full-screen program draws, then quits**',
      "   `run printf '\\033[?1049h\\033[Hdrawn-full'; sleep 0.3; printf '\\033[?1049l'; echo back`",
      '   `waitForScreen /^back$/`',
      '',
    ].join('\n');
    const { dir, cleanup } = scratchDir();
    try {
      await withTerminal(md, dir, true, async (page, demo) => {
        // Every row's text, as the page holds it after each change xterm makes to its rows.
        await page.evaluate(() => {
          const seen = new Set<string>();
          (window as unknown as { __seen: Set<string> }).__seen = seen;
          const rows = document.querySelector('.xterm-rows') as Element;
          const read = (): void => {
            for (const row of rows.children) {
              const text = (row.textContent ?? '').trimEnd();
              if (text) seen.add(text);
            }
          };
          read();
          new MutationObserver(read).observe(rows, { childList: true, subtree: true, characterData: true });
        });
        await runSteps(page, demo);
        const drawn = (await drawnLines(page)).map((d) => d.line);
        const seen = await page.evaluate(() => [...(window as unknown as { __seen: Set<string> }).__seen]);
        assert.equal(drawn[0], 'Drawn', 'the window shows its title first');
        assert.deepEqual(new Set(drawn.slice(1)), new Set(seen));
        const screen = await shownLines(page);
        for (const line of ['line-1', 'erased', 'drawn-full']) {
          assert.ok(drawn.includes(line), `${line} was drawn`);
          assert.ok(!screen.includes(line), `${line} is no longer on the screen`);
        }
        assert.ok(drawn.indexOf('line-1') < drawn.indexOf('erased') && drawn.indexOf('erased') < drawn.indexOf('drawn-full'), 'in the order they showed');
      });
    } finally {
      cleanup();
    }
  });

  test("holding the shell's output keeps the window as it was read, and the output reaches it once the hold ends", async () => {
    const md = '# Demo: Held\n\n**Terminal:** 100x6\n\n## Steps\n\n1. **A counter ticks**\n   `run (for i in $(seq 1 400); do echo tick-$i; sleep 0.02; done) &`\n';
    const { dir, cleanup } = scratchDir();
    try {
      await withTerminal(md, dir, false, async (page, demo, surface) => {
        await runSteps(page, demo);
        await page.waitForFunction(() => document.querySelector('.xterm-rows')?.textContent?.includes('tick-'), null, { timeout: 10_000 });
        const [read, later, rows] = await (surface.holdOutput as NonNullable<Surface['holdOutput']>)(async () => {
          const read = await shownLines(page);
          await sleep(400);
          return [read, await shownLines(page), await drawnRows(page)];
        });
        assert.deepEqual(later, read, 'the window holds while the output is held');
        assert.deepEqual(rows, read.slice(1), 'the page draws what was read');
        await sleep(400);
        assert.notDeepEqual(await shownLines(page), read, 'the output reaches the window once the hold ends');
      });
    } finally {
      cleanup();
    }
  });

  test('a hold draws the update a program has not ended under synchronized output, so the window shows the lines read', async () => {
    const md = [
      '# Demo: Synchronized',
      '',
      '**Terminal:** 100x6',
      '',
      '## Steps',
      '',
      '1. **A line the update clears**',
      '   `run echo private-line`',
      '',
      '2. **An update that does not end**',
      "   `run (sleep 0.3; printf '\\033[?2026h\\033[H\\033[2Jpublic-line\\n') &`",
      '',
    ].join('\n');
    const { dir, cleanup } = scratchDir();
    try {
      await withTerminal(md, dir, false, async (page, demo, surface) => {
        await runSteps(page, demo);
        // The rows the page draws once xterm has parsed the update, which it keeps from the window while the mode is on.
        const kept = await page.waitForFunction(
          () =>
            (window as unknown as { __ss_term: { shown(): string[] } }).__ss_term.shown().includes('public-line') &&
            [...document.querySelectorAll('.xterm-rows > div')].map((row) => (row.textContent ?? '').trimEnd()),
          null,
          { timeout: 10_000 },
        );
        assert.ok(((await kept.jsonValue()) as string[]).includes('private-line'), 'the window still shows the line the update clears');
        const [read, rows] = await (surface.holdOutput as NonNullable<Surface['holdOutput']>)(async () => [await shownLines(page), await drawnRows(page)]);
        assert.equal(read[1], 'public-line');
        assert.deepEqual(rows, read.slice(1), 'the page draws what was read');
      });
    } finally {
      cleanup();
    }
  });
});

// A capture taken in this process is a chain of round trips to the browser under one time
// limit, so the captures here run one at a time (specs/ss-o4n1/capture-under-load.md).
describe("the record beside a terminal script's capture", { skip }, () => {
  test("a screenshot's text is its window's title and the rows xterm drew, for the screen and for the whole session", async () => {
    const md = '# Demo: Twelve lines\n\n**Terminal:** 40x8\n\n## Steps\n\n1. **Twelve lines**\n   `run seq 1 12`\n';
    const { dir, cleanup } = scratchDir();
    const page = await browser!.newPage();
    try {
      for (const fullPage of [false, true]) {
        const out = path.join(dir, fullPage ? 'full.png' : 'screen.png');
        const res = await captureScreenshot({ page, demo: parseDemoScript(md), cwd: dir, outputPath: out, fullPage, log: quiet });
        assert.equal(res.failures, 0);
        const text = pictureText([await windowTitle(page), ...(await drawnRows(page))]);
        assert.deepEqual(recordOf(out), { shell: SHELL, captures: [{ file: path.basename(out), text }] });
        const lines = text.split('\n');
        assert.equal(lines[0], 'Twelve lines');
        // The screen holds the last eight of the session's fourteen lines; the whole session starts with the command.
        assert.deepEqual(lines.slice(1), fullPage ? ['$ seq 1 12', ...Array.from({ length: 12 }, (_, i) => String(i + 1)), '$'] : ['6', '7', '8', '9', '10', '11', '12', '$']);
      }
      // A screen cleared below its scrollback leaves blank rows under the session's last
      // line, and a window grown to the session holds the lines above them.
      const cleared = `# Demo: Cleared\n\n**Terminal:** 40x10\n\n## Steps\n\n1. **Lines, then a cleared screen**\n   \`run seq 1 30\`\n   \`run printf '\\033[H\\033[2J'\`\n`;
      const out = path.join(dir, 'cleared.png');
      await captureScreenshot({ page, demo: parseDemoScript(cleared), cwd: dir, outputPath: out, fullPage: true, log: quiet });
      const text = pictureText([await windowTitle(page), ...(await drawnRows(page))]);
      assert.deepEqual(recordOf(out), { shell: SHELL, captures: [{ file: 'cleared.png', text }] });
      assert.equal(text.split('\n')[1], '$ seq 1 30');
    } finally {
      await page.close();
      cleanup();
    }
  });

  test('a screenshot whose record cannot be written fails, and keeps no PNG', async () => {
    const md = '# Demo: No record\n\n**Terminal:** 40x8\n\n## Steps\n\n1. **One line**\n   `run echo one`\n';
    const { dir, cleanup } = scratchDir();
    const page = await browser!.newPage();
    try {
      const out = path.join(dir, 'shot.png');
      mkdirSync(textRecordPath(out));
      await assert.rejects(captureScreenshot({ page, demo: parseDemoScript(md), cwd: dir, outputPath: out, log: quiet }), /^Error: screenshot: could not write the text shot\.png shows beside it: /);
      assert.equal(existsSync(out), false, 'the PNG is removed');
    } finally {
      await page.close();
      cleanup();
    }
  });

  test("a screenshot taken while a program's update under synchronized output has not ended shows the update, and its text is the rows xterm drew", async () => {
    const md = `# Demo: Unended update\n\n**Terminal:** 40x8\n\n## Steps\n\n1. **A line, then an update that clears it**\n   \`run echo private-line; printf '\\033[?2026h\\033[H\\033[2Jpublic-line\\n'\`\n`;
    const { dir, cleanup } = scratchDir();
    const page = await browser!.newPage();
    try {
      const out = path.join(dir, 'shot.png');
      await captureScreenshot({ page, demo: parseDemoScript(md), cwd: dir, outputPath: out, log: quiet });
      const text = pictureText([await windowTitle(page), ...(await drawnRows(page))]);
      assert.deepEqual(recordOf(out), { shell: SHELL, captures: [{ file: 'shot.png', text }] });
      assert.equal(text, 'Unended update\npublic-line\n$');
    } finally {
      await page.close();
      cleanup();
    }
  });
});

describe('the record beside each output of a run', { concurrency: true, skip }, () => {
  test('a run\'s screenshot directory holds its PNGs alone, and the record beside it holds the text of each, as its step left the screen', async () => {
    const { dir, cleanup } = scratchDir();
    try {
      writeFiles(dir, { 'demo.md': '# Demo: Steps\n\n**Terminal:** 40x8\n\n## Steps\n\n1. **One**\n   `run echo one`\n\n2. **Two**\n   `run echo two`\n' });
      const shots = path.join(dir, 'shots');
      const res = await runCli(['run', path.join(dir, 'demo.md'), '--cwd', dir, '--screenshots', shots, '--no-video'], { cwd: dir });
      assert.equal(res.code, 0, `${res.stdout}${res.stderr}`);
      assert.deepEqual(readdirSync(shots).sort(), ['01-one.png', '02-two.png']);
      assert.deepEqual(recordOf(shots), {
        shell: SHELL,
        captures: [
          { file: path.join('shots', '01-one.png'), text: 'Steps\n$ echo one\none\n$' },
          { file: path.join('shots', '02-two.png'), text: 'Steps\n$ echo one\none\n$ echo two\ntwo\n$' },
        ],
      });
      assert.match(res.stdout, /^screenshots: the text each shows and its shell's command → shots\.text\.json$/m);
    } finally {
      cleanup();
    }
  });

  test("the proof video's text holds its cover, each frame's window and caption, and its closing card, a line a later step cleared among them", async () => {
    const { dir, cleanup } = scratchDir();
    try {
      writeFiles(dir, {
        'demo.md': [
          '# Demo: Proof text',
          '',
          '**Terminal:** 40x6',
          '',
          'A line, then a clear.',
          '',
          '## Steps',
          '',
          '1. **A line**',
          '   `run echo alpha`',
          '',
          '2. **A clear**',
          "   `run printf '\\033[H\\033[2J'`",
          '   _Prove:_ only the prompt shows — `screen ~ /^\\$$/`',
          '',
          '## Scrutiny',
          '- Nothing else shows',
          '',
        ].join('\n'),
      });
      const env = { ...process.env, FFMPEG_BIN: stubFfmpeg(dir), OPENAI_API_KEY: '' };
      const video = path.join(dir, 'proof.mp4');
      const res = await runCli(['run', path.join(dir, 'demo.md'), '--cwd', dir, '--mode', 'proof', '--no-narrate', '-o', video], { cwd: dir, env });
      assert.equal(res.code, 0, `${res.stdout}${res.stderr}`);
      const expected = [
        // The cover card.
        'SPRINTSHOW · PROOF',
        'Proof text',
        'A line, then a clear.',
        '2 proof steps',
        // Step 1's frame: the window, whose title the cover showed, and the caption.
        '$ echo alpha',
        'alpha',
        '$',
        '1 / 2',
        'A line',
        // Step 2's frame: the cleared window shows only the prompt.
        '2 / 2',
        'A clear',
        // The closing card.
        'SCRUTINY — LOOK HERE CRITICALLY',
        '·',
        'Nothing else shows',
      ];
      assert.deepEqual(recordOf(video), { shell: SHELL, captures: [{ file: 'proof.mp4', text: expected.join('\n') }] });
    } finally {
      cleanup();
    }
  });

  for (const mode of ['proof', 'walkthrough']) {
    test(`a ${mode} run whose screenshots' record cannot be written fails before it makes its video, and keeps no screenshot`, async () => {
      const { dir, cleanup } = scratchDir();
      try {
        writeFiles(dir, { 'demo.md': '# Demo: No record\n\n**Terminal:** 40x6\n\n## Steps\n\n1. **One line**\n   `run echo one`\n' });
        const env = { ...process.env, FFMPEG_BIN: stubFfmpeg(dir), OPENAI_API_KEY: '' };
        const video = path.join(dir, 'demo.mp4');
        const shots = path.join(dir, 'shots');
        mkdirSync(textRecordPath(shots));
        const res = await runCli(['run', path.join(dir, 'demo.md'), '--cwd', dir, '--mode', mode, '--no-narrate', '-o', video, '--screenshots', shots], { cwd: dir, env });
        assert.equal(res.code, 1, `${res.stdout}${res.stderr}`);
        assert.match(res.stderr, /screenshots: could not write the text the screenshots show beside /);
        assert.equal(existsSync(video), false, 'no video');
        assert.equal(existsSync(textRecordPath(video)), false, "no video's record");
        assert.equal(existsSync(shots), false, 'no screenshot, and no directory the run made for them');
      } finally {
        cleanup();
      }
    });
  }

  test("the walkthrough's text holds every line its terminal showed: lines that scrolled away, one a clear erased, one a full-screen program drew; each of its screenshots', the screen its step left", async () => {
    const { dir, cleanup } = scratchDir();
    try {
      writeFiles(dir, {
        'demo.md': [
          '# Demo: Walked text',
          '',
          '**Terminal:** 100x6',
          '',
          '## Steps',
          '',
          '1. **Lines scroll away**',
          '   `run for i in 1 2 3 4 5 6 7 8; do echo line-$i; sleep 0.05; done`',
          '',
          '2. **A line is cleared**',
          "   `run echo erased; sleep 0.5; printf '\\033[H\\033[2J'`",
          '',
          '3. **A full-screen program draws, then quits**',
          "   `run printf '\\033[?1049h\\033[Hdrawn-full'; sleep 0.5; printf '\\033[?1049l'; echo back`",
          '   `waitForScreen /^back$/`',
          '',
        ].join('\n'),
      });
      const env = { ...process.env, FFMPEG_BIN: stubFfmpeg(dir), OPENAI_API_KEY: '' };
      const video = path.join(dir, 'walk.mp4');
      const shots = path.join(dir, 'shots');
      const res = await runCli(['run', path.join(dir, 'demo.md'), '--cwd', dir, '--no-narrate', '-o', video, '--screenshots', shots], { cwd: dir, env });
      assert.equal(res.code, 0, `${res.stdout}${res.stderr}`);
      // Each screenshot shows the screen as its step left it, in a terminal six rows tall.
      const pngs = readdirSync(shots).sort();
      assert.equal(pngs.length, 3);
      assert.deepEqual(recordOf(shots), {
        shell: SHELL,
        captures: [
          'Walked text\nline-4\nline-5\nline-6\nline-7\nline-8\n$',
          'Walked text\n$',
          "Walked text\n$ printf '\\033[?1049h\\033[Hdrawn-full'; sleep 0.5; printf '\\033[?1049l'; echo back\nback\n$",
        ].map((text, i) => ({ file: path.join('shots', pngs[i]), text })),
      });
      const record = recordOf(video);
      assert.deepEqual(record.shell, SHELL);
      assert.equal(record.captures.length, 1);
      assert.equal(record.captures[0].file, 'walk.mp4');
      const lines = record.captures[0].text.split('\n');
      assert.equal(new Set(lines).size, lines.length, 'each line once');
      // The window shows its title before the cover is laid over it.
      assert.equal(lines[0], 'Walked text');
      const shown = [
        'SPRINTSHOW · WALKTHROUGH',
        '3 steps',
        '1 / 3',
        'Lines scroll away',
        '$ for i in 1 2 3 4 5 6 7 8; do echo line-$i; sleep 0.05; done',
        ...Array.from({ length: 8 }, (_, i) => `line-${i + 1}`),
        '2 / 3',
        'A line is cleared',
        "$ echo erased; sleep 0.5; printf '\\033[H\\033[2J'",
        'erased',
        '3 / 3',
        'A full-screen program draws, then quits',
        'drawn-full',
        'back',
      ];
      let at = -1;
      for (const line of shown) {
        const i = lines.indexOf(line);
        assert.ok(i > at, `${JSON.stringify(line)} shows after what showed before it: ${JSON.stringify(lines)}`);
        at = i;
      }
      // Typed at a viewer's pace, a command shows as it grows, before it is whole.
      const typed = "$ echo erased; sleep 0.5; printf '\\033[H\\033[2J'";
      assert.ok(lines.some((line) => line.length > 2 && line.length < typed.length && typed.startsWith(line)), 'a state of the line as it was typed');
    } finally {
      cleanup();
    }
  });

  test("a page script's capture writes no record, and removes the one a terminal script's capture left beside the same output", async () => {
    const { dir, cleanup } = scratchDir();
    try {
      const outputs = pageAndTerminalScripts(dir);
      for (const res of await captureEach(dir, outputs, path.join(dir, 'terminal.md'), ['--cwd', dir])) assert.equal(res.code, 0, `${res.stdout}${res.stderr}`);
      for (const output of Object.values(outputs)) assert.deepEqual(recordOf(output).shell, SHELL, `the terminal's record beside ${path.basename(output)}`);
      // A screenshot directory is named again once it is empty, and its record is beside it.
      rmSync(outputs.shots, { recursive: true });
      for (const res of await captureEach(dir, outputs, path.join(dir, 'page.md'), ['--serve-dir', path.join(dir, 'site')])) assert.equal(res.code, 0, `${res.stdout}${res.stderr}`);
      assert.deepEqual(readdirSync(outputs.shots), ['01-one-step.png']);
      for (const output of Object.values(outputs)) {
        assert.ok(existsSync(output), path.basename(output));
        assert.equal(existsSync(textRecordPath(output)), false, `no record beside ${path.basename(output)}`);
      }
    } finally {
      cleanup();
    }
  });

  test("a page script's capture that cannot remove the record an earlier capture left fails before it saves its output", async () => {
    const { dir, cleanup } = scratchDir();
    try {
      const outputs = pageAndTerminalScripts(dir);
      for (const output of Object.values(outputs)) mkdirSync(textRecordPath(output));
      const results = await captureEach(dir, outputs, path.join(dir, 'page.md'), ['--serve-dir', path.join(dir, 'site')]);
      const refusals = [
        /screenshot: could not remove the text record an earlier capture left beside shot\.png: /,
        /screenshots: could not remove the text record an earlier run left beside /,
        /proof: could not remove the text record an earlier capture left beside proof\.mp4: /,
        /walkthrough: could not remove the text record an earlier capture left beside walk\.mp4: /,
      ];
      results.forEach((res, i) => {
        assert.equal(res.code, 1, `${res.stdout}${res.stderr}`);
        assert.match(res.stderr, refusals[i]);
      });
      for (const output of Object.values(outputs)) assert.equal(existsSync(output), false, `no ${path.basename(output)}`);
    } finally {
      cleanup();
    }
  });

  test("assemble writes no record, and removes the one a terminal script's capture left beside the same output", async () => {
    const { dir, cleanup } = scratchDir();
    try {
      const video = path.join(dir, 'demo.mp4');
      const { frames, env } = await keptTerminalCapture(dir, video);
      assert.deepEqual(recordOf(video).shell, SHELL, "the terminal capture's record");
      const res = await runCli(['assemble', frames, '--no-narrate', '-o', video], { cwd: dir, env });
      assert.equal(res.code, 0, `${res.stdout}${res.stderr}`);
      assert.ok(existsSync(video), 'the video');
      assert.equal(existsSync(textRecordPath(video)), false, 'no record beside it');
    } finally {
      cleanup();
    }
  });

  test('an assemble that cannot remove the record an earlier capture left fails before it saves its video', async () => {
    const { dir, cleanup } = scratchDir();
    try {
      const { frames, env } = await keptTerminalCapture(dir, path.join(dir, 'terminal.mp4'));
      const video = path.join(dir, 'demo.mp4');
      mkdirSync(textRecordPath(video));
      const res = await runCli(['assemble', frames, '--no-narrate', '-o', video], { cwd: dir, env });
      assert.equal(res.code, 1, `${res.stdout}${res.stderr}`);
      assert.match(res.stderr, /assemble: could not remove the text record an earlier capture left beside demo\.mp4: /);
      assert.equal(existsSync(video), false, 'no video');
    } finally {
      cleanup();
    }
  });
});

/**
 * Write a page script, the site it shows and a terminal script into `dir`, each script of
 * one step of one caption, and return the outputs captureEach saves there.
 */
function pageAndTerminalScripts(dir: string): { png: string; shots: string; proof: string; walk: string } {
  writeFiles(dir, {
    'site/index.html': '<!doctype html><title>Page</title><h1>A page</h1>',
    'page.md': '# Demo: A page\n\n**Start:** `/`\n\n## Steps\n\n1. **One step**\n   _Prove:_ its heading shows — `visible h1`\n',
    'terminal.md': '# Demo: A terminal\n\n**Terminal:** 40x6\n\n## Steps\n\n1. **One step**\n   `run echo one`\n',
  });
  return { png: path.join(dir, 'shot.png'), shots: path.join(dir, 'shots'), proof: path.join(dir, 'proof.mp4'), walk: path.join(dir, 'walk.mp4') };
}

/**
 * Capture `script` once of each kind, at once, into `outputs`, given `args`: a screenshot,
 * a run's screenshots with no video, a proof video and a walkthrough. Resolves with each
 * run, in that order.
 */
function captureEach(dir: string, outputs: ReturnType<typeof pageAndTerminalScripts>, script: string, args: string[]): Promise<CliRun[]> {
  const env = { ...process.env, FFMPEG_BIN: stubFfmpeg(dir), OPENAI_API_KEY: '' };
  return Promise.all(
    [
      ['screenshot', script, ...args, '-o', outputs.png],
      ['run', script, ...args, '--screenshots', outputs.shots, '--no-video'],
      ['run', script, ...args, '--mode', 'proof', '--no-narrate', '-o', outputs.proof],
      ['run', script, ...args, '--no-narrate', '-o', outputs.walk],
    ].map((argv) => runCli(argv, { cwd: dir, env })),
  );
}

/**
 * Capture a terminal script of one step into the proof video `video`, in `dir`, keeping
 * the run's working directory, its frames and manifest, which `assemble` takes. Resolves
 * with that directory, and the environment the run had, for an assemble to run in.
 */
async function keptTerminalCapture(dir: string, video: string): Promise<{ frames: string; env: NodeJS.ProcessEnv }> {
  writeFiles(dir, { 'terminal.md': '# Demo: A terminal\n\n**Terminal:** 40x6\n\n## Steps\n\n1. **One step**\n   `run echo one`\n' });
  const env = { ...process.env, FFMPEG_BIN: stubFfmpeg(dir), OPENAI_API_KEY: '' };
  const res = await runCli(['run', path.join(dir, 'terminal.md'), '--cwd', dir, '--mode', 'proof', '--no-narrate', '--keep', '-o', video], { cwd: dir, env });
  assert.equal(res.code, 0, `${res.stdout}${res.stderr}`);
  const [frames] = runDirs(dir);
  return { frames, env };
}
