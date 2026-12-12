// Tests for provisionFfmpeg and requireFfmpeg (src/ffmpeg.ts) in projects laid out as npm
// lays out one that installed sprintshow: ffmpeg-static is hoisted into the project's own
// node_modules, beside sprintshow and not inside it, and the provision runs from a
// subdirectory of the project, which has no node_modules of its own. The module under test
// is a copy of src/ffmpeg.ts put in each project, which works because it imports none of
// the engine's own modules. Each project's ffmpeg-static is the real package's index.js
// and package.json, so the place its install script writes is the one the real package
// resolves. Its install script is a stand-in, which records each run and writes a
// stand-in binary at that place instead of downloading one.
//
// The user's cache is a scratch HOME's, so no other run sees what a test fetches. Two
// projects stand for two copies of the package, such as the two npx installs for the
// package named with a version and without: what one copy fetches, the other uses.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const REPO = path.join(import.meta.dirname, '..');
const FFMPEG_STATIC = path.dirname(createRequire(import.meta.url).resolve('ffmpeg-static/package.json'));
const { name: NAME, version: VERSION } = JSON.parse(readFileSync(path.join(REPO, 'package.json'), 'utf8'));

type FfmpegModule = typeof import('../src/ffmpeg.ts');

/**
 * The fetch the engine names, by the package's published name and the version that runs,
 * which npx takes, as for a user who runs sprintshow through npx with no install.
 */
const FETCH = `npx ${NAME}@${VERSION} provision ffmpeg`;

/** Whether `err` is the engine's diagnosis of a missing binary, naming FETCH. */
function noBinary(err: unknown): boolean {
  return (
    err instanceof Error &&
    err.message.startsWith('no ffmpeg binary available. ') &&
    err.message.endsWith(` fetch it once with \`${FETCH}\`, or with \`npm run provision:ffmpeg\` in a checkout of sprintshow, or set FFMPEG_BIN to a system ffmpeg.`)
  );
}

/** A project that installed sprintshow, and the install script runs it records. */
interface Project {
  root: string;
  ffmpeg: FfmpegModule;
  /** Each run of the project's install script, in order. */
  runs(): string[];
}

/**
 * Make, in `dir`, a project that installed sprintshow. Its stand-in install script
 * records each run, then writes the binary at the place `ffmpeg-static` resolves, or,
 * given `fail`, exits 1 and writes none. Its ffmpeg module is imported once made.
 */
async function installedProject(dir: string, fail = false): Promise<Project> {
  const root = path.join(dir, 'project');
  const ffmpegStatic = path.join(root, 'node_modules', 'ffmpeg-static');
  const sprintshow = path.join(root, 'sprintshow');
  const runs = path.join(dir, 'install-runs');
  mkdirSync(ffmpegStatic, { recursive: true });
  for (const file of ['package.json', 'index.js']) copyFileSync(path.join(FFMPEG_STATIC, file), path.join(ffmpegStatic, file));
  writeFileSync(
    path.join(ffmpegStatic, 'install.js'),
    "'use strict';\nconst fs = require('fs');\n" +
      `fs.appendFileSync(${JSON.stringify(runs)}, 'ran\\n');\n` +
      (fail ? 'process.exit(1);\n' : "fs.writeFileSync(require('.'), '#!/bin/sh\\n', { mode: 0o755 });\n"),
  );
  mkdirSync(path.join(sprintshow, 'src'), { recursive: true });
  writeFileSync(path.join(sprintshow, 'package.json'), JSON.stringify({ name: NAME, version: VERSION, type: 'module' }));
  copyFileSync(path.join(REPO, 'src', 'ffmpeg.ts'), path.join(sprintshow, 'src', 'ffmpeg.ts'));
  mkdirSync(path.join(root, 'app'));
  const ffmpeg: FfmpegModule = await import(pathToFileURL(path.join(sprintshow, 'src', 'ffmpeg.ts')).href);
  return { root, ffmpeg, runs: () => (existsSync(runs) ? readFileSync(runs, 'utf8').trim().split('\n') : []) };
}

/**
 * Run `body` with a scratch HOME, whose cache is the user's cache, and no FFMPEG_BIN, from
 * the `app` directory of the first project `body` makes with `project`.
 */
async function withScratchHome(body: (home: string, project: (fail?: boolean) => Promise<Project>) => Promise<void>): Promise<void> {
  const dir = realpathSync(mkdtempSync(path.join(tmpdir(), 'sprintshow-ffmpeg-')));
  const home = path.join(dir, 'home');
  mkdirSync(home);
  const saved = { cwd: process.cwd(), HOME: process.env.HOME, XDG_CACHE_HOME: process.env.XDG_CACHE_HOME, FFMPEG_BIN: process.env.FFMPEG_BIN };
  process.env.HOME = home;
  delete process.env.XDG_CACHE_HOME;
  delete process.env.FFMPEG_BIN;
  let made = 0;
  const project = async (fail = false): Promise<Project> => {
    const p = await installedProject(path.join(dir, `copy-${++made}`), fail);
    if (made === 1) process.chdir(path.join(p.root, 'app'));
    return p;
  };
  try {
    await body(home, project);
  } finally {
    process.chdir(saved.cwd);
    for (const key of ['HOME', 'XDG_CACHE_HOME', 'FFMPEG_BIN'] as const) {
      if (saved[key] === undefined) delete process.env[key];
      else process.env[key] = saved[key];
    }
    rmSync(dir, { recursive: true, force: true });
  }
}

/** What the user's cache holds beside the binary's directory: nothing a fetch leaves behind. */
function cacheEntries(ffmpeg: FfmpegModule): string[] {
  const parent = path.dirname(ffmpeg.ffmpegCacheDir());
  return existsSync(parent) ? readdirSync(parent) : [];
}

test("provision fetches the binary with ffmpeg-static's own install script into the user's cache, once, and writes nothing into the copy that ran it", async () => {
  await withScratchHome(async (home, project) => {
    const { root, ffmpeg, runs } = await project();
    const bin = path.join(ffmpeg.ffmpegCacheDir(), 'ffmpeg');
    assert.ok(bin.startsWith(`${home}${path.sep}`), `${bin} is in the user's cache`);
    assert.throws(() => ffmpeg.requireFfmpeg(), noBinary);
    const logs: string[] = [];
    assert.equal(await ffmpeg.provisionFfmpeg((m) => logs.push(m)), bin);
    assert.equal(ffmpeg.requireFfmpeg(), bin);
    assert.equal(await ffmpeg.provisionFfmpeg((m) => logs.push(m)), bin);
    assert.deepEqual(logs, ["ffmpeg: fetching ffmpeg-static's binary…", `ffmpeg: fetched ${bin}`, `ffmpeg: a binary is in place: ${bin}`]);
    assert.deepEqual(runs(), ['ran'], 'the install script ran once');
    assert.equal(existsSync(path.join(root, 'node_modules', 'ffmpeg-static', 'ffmpeg')), false, "no binary in ffmpeg-static's own directory");
    assert.deepEqual(cacheEntries(ffmpeg), [path.basename(ffmpeg.ffmpegCacheDir())]);
  });
});

test('the binary one copy of the package fetched is the one another copy uses, and that copy fetches nothing', async () => {
  await withScratchHome(async (_home, project) => {
    const first = await project();
    const second = await project();
    assert.throws(() => second.ffmpeg.requireFfmpeg(), noBinary);
    const bin = await first.ffmpeg.provisionFfmpeg(() => {});
    assert.equal(second.ffmpeg.requireFfmpeg(), bin);
    const logs: string[] = [];
    assert.equal(await second.ffmpeg.provisionFfmpeg((m) => logs.push(m)), bin);
    assert.deepEqual(logs, [`ffmpeg: a binary is in place: ${bin}`]);
    assert.deepEqual(second.runs(), [], "the second copy's install script never ran");
  });
});

test('a fetch the install script fails leaves nothing in the cache, and the engine still names the command that fetches it', async () => {
  await withScratchHome(async (_home, project) => {
    const { ffmpeg, runs } = await project(true);
    await assert.rejects(ffmpeg.provisionFfmpeg(() => {}), /^Error: ffmpeg: ffmpeg-static's install script exited 1$/);
    assert.throws(() => ffmpeg.requireFfmpeg(), noBinary);
    assert.deepEqual(runs(), ['ran']);
    assert.deepEqual(cacheEntries(ffmpeg), [], 'no binary and no part of a fetch');
  });
});

test("with FFMPEG_BIN naming no binary, the engine uses no other, the cache's included, and says what FFMPEG_BIN names, and provision refuses and runs no install script", async () => {
  await withScratchHome(async (home, project) => {
    const first = await project();
    assert.ok(existsSync(await first.ffmpeg.provisionFfmpeg(() => {})), 'the cache holds a binary');
    const named = path.join(home, 'missing', 'ffmpeg');
    process.env.FFMPEG_BIN = named;
    // A copy loaded with FFMPEG_BIN set, as a run started with it is, so ffmpeg-static exports the path it names.
    const { ffmpeg, runs } = await project();
    assert.throws(() => ffmpeg.requireFfmpeg(), {
      message:
        `no ffmpeg binary available. FFMPEG_BIN names ${named}, which is not a file, and the engine uses no other binary while it is set — ` +
        `point it at an ffmpeg, or unset it and fetch one with \`${FETCH}\`, or with \`npm run provision:ffmpeg\` in a checkout of sprintshow.`,
    });
    await assert.rejects(ffmpeg.provisionFfmpeg(() => {}), { message: `ffmpeg: FFMPEG_BIN names ${named}, which is not a file; point it at an ffmpeg, or unset it to fetch one` });
    assert.deepEqual(runs(), []);
  });
});
