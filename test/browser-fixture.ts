// Shared fixtures for the browser-backed tests: a headless Chromium, a scratch site
// served by the engine's own static server, and a way to run the CLI as a user does.
//
// The browser is a provisioned asset (`npm run provision:browser`). On a host without
// it the browser-backed tests skip and name that command. Any other launch failure
// fails them, so a broken browser never passes as a missing one.

import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { Readable } from 'node:stream';
import { createInflate } from 'node:zlib';
import { chromium, type Browser, type Page } from 'playwright';

import { chromiumLaunchArgs } from '../src/browser.ts';
import { ffmpegBin } from '../src/ffmpeg.ts';
import { ensureServer } from '../src/server.ts';

export const REPO = path.join(import.meta.dirname, '..');
const CLI = path.join(REPO, 'src', 'cli.ts');

/**
 * Flags for a browser that draws in 512-pixel tiles, as Chromium does on macOS once it
 * starts on a screen at scale 2 or more. It starts at scale 2, and it is given the tile
 * size as well, because on Linux a browser started at scale 2 still draws in 256-pixel
 * tiles.
 */
export const HIGH_DPI_ARGS = ['--force-device-scale-factor=2', '--default-tile-width=512', '--default-tile-height=512'];

/** A headless Chromium, started with `args` besides the engine's own, or the reason the tests that need one skip. */
export async function launchBrowser(args: string[] = []): Promise<{ browser: Browser | null; skip: string | false }> {
  try {
    return { browser: await chromium.launch({ headless: true, args: [...chromiumLaunchArgs(), ...args] }), skip: false };
  } catch (e) {
    const msg = (e as Error).message;
    if (!/Executable doesn't exist/.test(msg)) throw e;
    return { browser: null, skip: 'no headless Chromium provisioned — `npm run provision:browser`' };
  }
}

/** A scratch directory, removed by `cleanup`. */
export function scratchDir(): { dir: string; cleanup(): void } {
  const dir = mkdtempSync(path.join(tmpdir(), 'sprintshow-test-'));
  return { dir, cleanup: () => rmSync(dir, { recursive: true, force: true }) };
}

/** The working directories in `root`'s `.captures`, one for each video run that has one there, such as a run that kept it. */
export function runDirs(root: string): string[] {
  const captures = path.join(root, '.captures');
  return readdirSync(captures, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => path.join(captures, entry.name));
}

/** Write each `files` entry (relative path to contents) under `dir`. */
export function writeFiles(dir: string, files: Record<string, string>): void {
  for (const [name, body] of Object.entries(files)) {
    const file = path.join(dir, name);
    mkdirSync(path.dirname(file), { recursive: true });
    writeFileSync(file, body);
  }
}

export interface Site {
  dir: string;
  baseUrl: string;
  close(): Promise<void>;
}

/** Serve `files` from a scratch directory. `close` stops the server and removes the directory. */
export async function serveSite(files: Record<string, string>): Promise<Site> {
  const { dir, cleanup } = scratchDir();
  writeFiles(dir, files);
  const server = await ensureServer({ serveDir: dir, log: () => {} });
  return {
    dir,
    baseUrl: server.baseUrl,
    close: async () => {
      await server.stop();
      cleanup();
    },
  };
}

/** Write the README's example showcase request to `dir`, each run named by its path in the committed Attest fixtures, and return the file's path. */
export function readmeRequest(dir: string): string {
  const block = /### The request\n[\s\S]*?```json\n([\s\S]*?)\n```/.exec(readFileSync(path.join(REPO, 'README.md'), 'utf8'));
  assert.ok(block, "the README's request section holds a JSON example");
  const request = JSON.parse(block[1]);
  for (const entry of Object.values<any>(request.evidence)) entry.run = path.join(REPO, 'test', 'fixtures', 'attest', entry.run);
  const file = path.join(dir, 'readme.json');
  writeFileSync(file, JSON.stringify(request));
  return file;
}

/**
 * A stand-in ffmpeg that writes an empty file at its last argument. With narration off
 * and no music bed, every ffmpeg call the still-frame assembly makes names its output
 * last, so proof mode runs to completion on a host with no ffmpeg.
 */
export function stubFfmpeg(dir: string): string {
  const p = path.join(dir, 'ffmpeg-stub.mjs');
  writeFileSync(p, `#!/usr/bin/env node\nimport { writeFileSync } from 'node:fs';\nwriteFileSync(process.argv[process.argv.length - 1], '');\n`, { mode: 0o755 });
  return p;
}

export interface CliRun {
  code: number | null;
  stdout: string;
  stderr: string;
}

/**
 * Run `sprintshow <args>` from the source tree, the way `node src/cli.ts` runs it, or as
 * the last arguments of the command `prefix` names, such as `sandbox-exec -p <profile>`.
 * A run still going `timeout` ms after it started is killed, and resolves with a null code.
 */
export function runCli(args: string[], opts: { cwd?: string; env?: NodeJS.ProcessEnv; prefix?: string[]; timeout?: number } = {}): Promise<CliRun> {
  return new Promise((resolve, reject) => {
    const [command, ...rest] = [...(opts.prefix ?? []), process.execPath, CLI, ...args];
    // SIGKILL, since on SIGTERM Playwright closes the run's browsers, and a run held open by
    // one would then exit with the code it had set, as if it had ended on its own.
    const child = spawn(command, rest, { cwd: opts.cwd ?? REPO, env: opts.env ?? process.env, timeout: opts.timeout, killSignal: 'SIGKILL' });
    let stdout = '';
    let stderr = '';
    child.stdout.on('data', (d) => (stdout += d));
    child.stderr.on('data', (d) => (stderr += d));
    child.on('error', reject);
    child.on('close', (code) => resolve({ code, stdout, stderr }));
  });
}

/** The lines a capture prints for its steps: each step's header and its result. */
export function stepLines(output: string): string[] {
  return output.split('\n').filter((l) => /^step \d+\/\d+: /.test(l) || /^ {2}[✓✗] /.test(l));
}

/** Width and height from a PNG's IHDR chunk. */
export function pngSize(file: string): { width: number; height: number } {
  const b = readFileSync(file);
  assert.equal(b.subarray(1, 4).toString('latin1'), 'PNG', `${file} is not a PNG`);
  return { width: b.readUInt32BE(16), height: b.readUInt32BE(20) };
}

/** A PNG's RGBA pixels, decoded by the browser. */
export async function rgba(page: Page, png: Buffer): Promise<{ width: number; data: Buffer }> {
  const { width, b64 } = await page.evaluate(async (src) => {
    const img = new Image();
    img.src = `data:image/png;base64,${src}`;
    await img.decode();
    const canvas = document.createElement('canvas');
    canvas.width = img.width;
    canvas.height = img.height;
    const g = canvas.getContext('2d') as CanvasRenderingContext2D;
    g.drawImage(img, 0, 0);
    const data = g.getImageData(0, 0, img.width, img.height).data;
    let bin = '';
    for (let i = 0; i < data.length; i += 0x8000) bin += String.fromCharCode(...data.subarray(i, i + 0x8000));
    return { width: img.width, b64: btoa(bin) };
  }, png.toString('base64'));
  return { width, data: Buffer.from(b64, 'base64') };
}

/**
 * How many pixels of two same-size PNGs differ by more than `tolerance` in any channel.
 * Chromium's anti-aliasing of a rounded edge can vary by a level between two captures
 * of one unchanged page, so equal bytes are not the test of an unchanged page.
 */
export async function pixelsApart(page: Page, a: Buffer, b: Buffer, tolerance: number): Promise<number> {
  const [pa, pb] = [(await rgba(page, a)).data, (await rgba(page, b)).data];
  assert.equal(pa.length, pb.length, 'the PNGs differ in size');
  let n = 0;
  for (let i = 0; i < pa.length; i += 4) {
    if (Math.max(Math.abs(pa[i] - pb[i]), Math.abs(pa[i + 1] - pb[i + 1]), Math.abs(pa[i + 2] - pb[i + 2]), Math.abs(pa[i + 3] - pb[i + 3])) > tolerance) n++;
  }
  return n;
}

/** The alpha of the pixel at (x, y) of a PNG file. */
export async function alphaAt(page: Page, file: string, x: number, y: number): Promise<number> {
  const { width, data } = await rgba(page, readFileSync(file));
  return data[(y * width + x) * 4 + 3];
}

/**
 * The RGBA of a PNG file's pixel at each of `points`, or an empty array for a point past
 * its last row. The PNG is decoded a row at a time, so a capture too large for a page to
 * decode is read too. It reads the 8-bit, non-interlaced RGB and RGBA PNGs Chromium writes.
 */
export async function pngPixels(file: string, points: { x: number; y: number }[]): Promise<number[][]> {
  const png = readFileSync(file);
  let width = 0;
  let channels = 0;
  const idat: Buffer[] = [];
  for (let at = 8; at < png.length; ) {
    const length = png.readUInt32BE(at);
    const type = png.toString('latin1', at + 4, at + 8);
    const body = png.subarray(at + 8, at + 8 + length);
    if (type === 'IHDR') {
      assert.ok(body[8] === 8 && (body[9] === 2 || body[9] === 6) && body[12] === 0, `${file} is not an 8-bit, non-interlaced RGB or RGBA PNG`);
      width = body.readUInt32BE(0);
      channels = body[9] === 6 ? 4 : 3;
    } else if (type === 'IDAT') {
      idat.push(body);
    }
    at += 12 + length;
  }
  const stride = width * channels;
  const wanted = new Map<number, number[]>();
  points.forEach(({ y }, i) => wanted.set(y, [...(wanted.get(y) ?? []), i]));
  const found: number[][] = points.map(() => []);
  // Each row is a filter byte and the row's bytes, which the filter gives as a difference
  // from a prediction made of the byte to the left (a), the one above (b), and the one
  // above that one (c). Bytes left of the first pixel, and above the first row, are 0.
  let above = Buffer.alloc(stride);
  let row = Buffer.alloc(stride);
  const line = Buffer.alloc(stride + 1);
  let filled = 0;
  let y = 0;
  for await (const chunk of Readable.from(idat).pipe(createInflate({ chunkSize: 1 << 20 })) as AsyncIterable<Buffer>) {
    for (let at = 0; at < chunk.length; ) {
      const n = chunk.copy(line, filled, at, at + stride + 1 - filled);
      at += n;
      filled += n;
      if (filled < line.length) break;
      filled = 0;
      const filter = line[0];
      const d = line.subarray(1);
      if (filter === 0) {
        d.copy(row);
      } else if (filter === 1) {
        for (let x = 0; x < stride; x++) row[x] = (d[x] + (x >= channels ? row[x - channels] : 0)) & 255;
      } else if (filter === 2) {
        for (let x = 0; x < stride; x++) row[x] = (d[x] + above[x]) & 255;
      } else if (filter === 3) {
        for (let x = 0; x < stride; x++) row[x] = (d[x] + (((x >= channels ? row[x - channels] : 0) + above[x]) >> 1)) & 255;
      } else {
        for (let x = 0; x < stride; x++) {
          const a = x >= channels ? row[x - channels] : 0;
          const b = above[x];
          const c = x >= channels ? above[x - channels] : 0;
          const pa = Math.abs(b - c);
          const pb = Math.abs(a - c);
          const pc = Math.abs(a + b - 2 * c);
          row[x] = (d[x] + (pa <= pb && pa <= pc ? a : pb <= pc ? b : c)) & 255;
        }
      }
      for (const i of wanted.get(y) ?? []) {
        const px = points[i].x * channels;
        found[i] = [row[px], row[px + 1], row[px + 2], channels === 4 ? row[px + 3] : 255];
      }
      [above, row] = [row, above];
      y++;
    }
  }
  return found;
}

/** The time of each frame of `file`, and the mean luma of an 8x8 patch of it centred on (x, y). */
export function patchLuma(file: string, x: number, y: number): { t: number; luma: number }[] {
  const res = spawnSync(ffmpegBin() as string, ['-hide_banner', '-i', file, '-an', '-vf', `crop=8:8:${x - 4}:${y - 4},showinfo`, '-f', 'null', '-'], { encoding: 'utf8', maxBuffer: 1 << 26 });
  return [...res.stderr.matchAll(/pts_time:\s*([\d.]+).*?mean:\[(\d+)/g)].map((m) => ({ t: Number(m[1]), luma: Number(m[2]) }));
}

/** The first frame from `from` on whose patch matches `pred`, or a failure naming `what`. */
export function firstFrame(frames: { t: number; luma: number }[], from: number, pred: (luma: number) => boolean, what: string): number {
  const hit = frames.find((f) => f.t >= from && pred(f.luma));
  assert.ok(hit, `no frame from ${from}s shows ${what}`);
  return hit.t;
}
