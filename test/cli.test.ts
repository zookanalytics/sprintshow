// Tests for what the two capture commands share in the CLI (src/cli.ts): `run` and
// `screenshot` read their server flags through one mapping, `--port` among them as one
// port or a comma-separated list, and both exit 0 when the output is saved and every
// step's proof held, 3 when it is saved but a proof failed, and 1 when nothing is saved.
// Also, what `surface` prints and how it exits, that the help and the README name every
// value it prints, and what `provision` takes. With no Chromium build where Playwright
// looks, both commands name the fetch of the build they need, at the version of the
// Playwright they run. `samples` copies the package's demo scripts and the apps they
// drive into the working directory, where the README's commands run on them as written,
// and refuses a directory that holds either already.
//
// Each command takes the flags the help lists for it and refuses any other, by the name
// typed. A value flag refuses a missing value or a flag in its place, and a command that
// reads one path refuses a second argument, naming it as typed. Each refusal comes before
// the command does anything.
//
// The tests that save an output need a headless Chromium and skip without one (see
// browser-fixture.ts). `run` captures in proof mode over a stand-in ffmpeg, so no host
// ffmpeg is needed.

import { test, describe, after } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';

import { SURFACE_VOCABULARY } from '../src/demo-script.ts';
import { launchBrowser, runCli, scratchDir, stubFfmpeg, writeFiles, REPO, type CliRun } from './browser-fixture.ts';

const { browser, skip } = await launchBrowser();
after(() => browser?.close());

const SAMPLE = path.join(REPO, 'demos', 'sample.md');
const SAMPLE_APP = path.join(REPO, 'examples', 'sample-app');

const CARD_HTML = '<!doctype html><div class="card">card</div>';

/** A one-step script on the card page, whose proof holds or fails at once as asked. */
function cardScript(proof: 'holds' | 'fails'): string {
  const assertion = proof === 'holds' ? '_Prove:_ the card shows — `visible .card`' : '_Fail if:_ the card shows — `visible .card`';
  return `# Demo: Card\n\n**Start:** \`/card.html\`\n\n## Steps\n\n1. **The card shows**\n   \`waitFor .card\`\n   ${assertion}\n`;
}

/** Run `run --mode proof` and `screenshot` on one script, side by side, each with its own output. */
async function bothCommands(dir: string, script: string, serve: string[]): Promise<{ run: CliRun; shot: CliRun }> {
  const env = { ...process.env, FFMPEG_BIN: stubFfmpeg(dir), OPENAI_API_KEY: '' };
  const [run, shot] = await Promise.all([
    runCli(['run', script, ...serve, '--mode', 'proof', '--no-narrate', '-o', path.join(dir, 'out.mp4')], { cwd: dir, env }),
    runCli(['screenshot', script, ...serve, '-o', path.join(dir, 'out.png')], { cwd: dir, env }),
  ]);
  return { run, shot };
}

describe('the capture commands exit alike when they save their output', { concurrency: true, skip }, () => {
  for (const [proof, code] of [['holds', 0], ['fails', 3]] as const) {
    test(`run and screenshot exit ${code} when the step's proof ${proof === 'holds' ? 'held' : 'failed'}`, async () => {
      const { dir, cleanup } = scratchDir();
      try {
        writeFiles(dir, { 'site/card.html': CARD_HTML, 'demo.md': cardScript(proof) });
        const { run, shot } = await bothCommands(dir, path.join(dir, 'demo.md'), ['--serve-dir', path.join(dir, 'site')]);
        assert.equal(run.code, code, `${run.stdout}${run.stderr}`);
        assert.equal(shot.code, code, `${shot.stdout}${shot.stderr}`);
        assert.ok(existsSync(path.join(dir, 'out.mp4')), 'run saved its video');
        assert.ok(existsSync(path.join(dir, 'out.png')), 'screenshot saved its PNG');
      } finally {
        cleanup();
      }
    });
  }
});

test('run and screenshot exit 1 when nothing is saved', async () => {
  const { dir, cleanup } = scratchDir();
  try {
    const { run, shot } = await bothCommands(dir, SAMPLE, []);
    for (const res of [run, shot]) {
      assert.equal(res.code, 1, `${res.stdout}${res.stderr}`);
      assert.match(res.stderr, /no server/);
    }
    assert.equal(existsSync(path.join(dir, 'out.mp4')), false);
    assert.equal(existsSync(path.join(dir, 'out.png')), false);
  } finally {
    cleanup();
  }
});

test('run and screenshot name the fetch of the Chromium build they find missing, at the version of the Playwright they run', async () => {
  const { dir, cleanup } = scratchDir();
  try {
    // An empty directory where Playwright looks for its builds, so the launch meets Playwright's own error.
    const env = { ...process.env, FFMPEG_BIN: stubFfmpeg(dir), OPENAI_API_KEY: '', PLAYWRIGHT_BROWSERS_PATH: path.join(dir, 'no-builds') };
    const { version } = createRequire(import.meta.url)('playwright/package.json') as { version: string };
    const serve = ['--serve-dir', SAMPLE_APP];
    const [shot, headed] = await Promise.all([
      runCli(['screenshot', SAMPLE, ...serve, '-o', path.join(dir, 'out.png')], { cwd: dir, env }),
      runCli(['run', SAMPLE, ...serve, '--headed', '--no-narrate', '-o', path.join(dir, 'out.mp4')], { cwd: dir, env }),
    ]);
    for (const [res, build] of [[shot, 'chromium-headless-shell'], [headed, 'chromium']] as const) {
      assert.equal(res.code, 1, `${res.stdout}${res.stderr}`);
      const fetch = `fetch it once with \`npx playwright@${version} install ${build}\`, adding --with-deps on a bare host.`;
      assert.ok(res.stderr.startsWith(`\n✖ no Chromium build at ${path.join(dir, 'no-builds')}${path.sep}`), res.stderr);
      assert.ok(res.stderr.endsWith(`, where Playwright ${version} looks for one — ${fetch}\n`), res.stderr);
    }
    assert.equal(existsSync(path.join(dir, 'out.png')), false);
    assert.equal(existsSync(path.join(dir, 'out.mp4')), false);
  } finally {
    cleanup();
  }
});

test('run and screenshot both refuse a --port that is not a whole number, before anything is served', async () => {
  const { dir, cleanup } = scratchDir();
  try {
    const { run, shot } = await bothCommands(dir, SAMPLE, ['--serve-dir', SAMPLE_APP, '--port', 'abc']);
    for (const res of [run, shot]) {
      assert.equal(res.code, 1, `${res.stdout}${res.stderr}`);
      assert.match(res.stderr, /server: the port must be a whole number from 1 to 65535 \(got NaN\)/);
      assert.doesNotMatch(res.stdout, /server: serving/);
    }
    assert.equal(existsSync(path.join(dir, 'out.mp4')), false);
    assert.equal(existsSync(path.join(dir, 'out.png')), false);
  } finally {
    cleanup();
  }
});

test('run and screenshot both read --port as one port, or as one for each server a run starts, separated by commas', async () => {
  const { dir, cleanup } = scratchDir();
  try {
    const app = ['--base-url', 'ios-simulator://00000000-0000-0000-0000-000000000000/com.example.Board'];
    const ios = await bothCommands(dir, path.join(REPO, 'demos', 'ios.md'), [...app, '--port', '4723,8100']);
    const page = await bothCommands(dir, SAMPLE, ['--serve-dir', SAMPLE_APP, '--port', '5173,5174']);
    for (const res of [ios.run, ios.shot]) {
      assert.equal(res.code, 1, `${res.stdout}${res.stderr}`);
      assert.match(res.stderr, /ios: --port names a port for each server an iOS app run starts, .* in that order, or none \(got 4723,8100\)/);
    }
    for (const res of [page.run, page.shot]) {
      assert.equal(res.code, 1, `${res.stdout}${res.stderr}`);
      assert.match(res.stderr, /server: a page script's server listens on one port, so --port names one \(got 5173,5174\)/);
      assert.doesNotMatch(res.stdout, /server: serving/);
    }
    assert.equal(existsSync(path.join(dir, 'out.mp4')), false);
    assert.equal(existsSync(path.join(dir, 'out.png')), false);
  } finally {
    cleanup();
  }
});

/** A one-step script whose lines between its title and `## Steps` are `head`. */
function scriptWith(head: string): string {
  return `# Demo: Surface\n\n${head}\n\n## Steps\n\n1. **A step**\n   \`wait 10\`\n`;
}

describe('surface prints the surface a script drives, and nothing else, on stdout', { concurrency: true }, () => {
  const cases = [
    ['a page script', '**Start:** `/`', 'page'],
    ['a terminal script with no size', '**Terminal:**', 'terminal'],
    ['a terminal script with a size', '**Terminal:** 80x24', 'terminal'],
    ['a script with **Terminal:** below a ## heading', '**Start:** `/`\n\n## About\n\n**Terminal:** 80x24', 'page'],
    ['an iOS app script', '**Platform:** iOS', 'ios'],
  ] as const;
  for (const [name, head, surface] of cases) {
    test(`${name} prints ${JSON.stringify({ surface })}`, async () => {
      const { dir, cleanup } = scratchDir();
      try {
        writeFiles(dir, { 'demo.md': scriptWith(head) });
        const res = await runCli(['surface', 'demo.md'], { cwd: dir });
        assert.equal(res.code, 0, res.stderr);
        assert.equal(res.stdout, `${JSON.stringify({ surface })}\n`);
        assert.equal(res.stderr, '');
      } finally {
        cleanup();
      }
    });
  }
});

test('the help and the README name every value surface prints', async () => {
  const help = (await runCli(['--help'])).stdout;
  const usage = help.slice(help.indexOf('  sprintshow surface '), help.indexOf('  sprintshow provision '));
  const output = help.slice(help.indexOf('surface output:')).split('\n\n')[0];
  const readme = readFileSync(path.join(REPO, 'README.md'), 'utf8');
  const section = readme.slice(readme.indexOf('### Ask which surface a script drives')).split(/\n##+ /)[0];
  // SURFACE_VOCABULARY's type gives it an entry for each kind surfaceOf returns.
  for (const surface of Object.keys(SURFACE_VOCABULARY)) {
    assert.match(usage, new RegExp(`\\b${surface}\\b`), `the help's usage line for surface names ${surface}`);
    assert.ok(output.includes(JSON.stringify({ surface })), `the help's surface output names ${JSON.stringify({ surface })}`);
    assert.ok(section.includes(`\`"${surface}"\``), `the README's surface section names "${surface}"`);
  }
});

test('surface exits 1, with the reason on stderr and nothing on stdout, for a script that is missing or does not parse', async () => {
  const { dir, cleanup } = scratchDir();
  try {
    writeFiles(dir, { 'no-steps.md': '# Demo: No steps\n\n**Start:** `/`\n' });
    const cases = [
      ['missing.md', /demo script not found: .*missing\.md/],
      ['no-steps.md', /no steps found under "## Steps"/],
    ] as const;
    for (const [file, reason] of cases) {
      const res = await runCli(['surface', file], { cwd: dir });
      assert.equal(res.code, 1, `${file}: ${res.stdout}${res.stderr}`);
      assert.match(res.stderr, reason);
      assert.equal(res.stdout, '', file);
    }
  } finally {
    cleanup();
  }
});

test('surface refuses anything but one script path', async () => {
  for (const args of [[], ['a.md', 'b.md'], [SAMPLE, '--json']]) {
    const res = await runCli(['surface', ...args]);
    assert.equal(res.code, 1, args.join(' '));
    assert.match(res.stderr, /^surface: name one demo script, and no option/, args.join(' '));
    assert.equal(res.stdout, '', args.join(' '));
  }
});

test('provision refuses anything but appium or ffmpeg, and any option, before it installs', async () => {
  for (const args of [[], ['webdriveragent'], ['appium', 'ffmpeg'], ['appium', '--headed'], ['ffmpeg', '--headed']]) {
    const res = await runCli(['provision', ...args]);
    assert.equal(res.code, 1, `${res.stdout}${res.stderr}`);
    assert.match(res.stderr, /^provision: name what to install \(appium, ffmpeg\), and no option/, args.join(' '));
    assert.doesNotMatch(res.stdout, /(appium|webdriveragent|ffmpeg): /, 'nothing was installed, built, fetched or looked up');
  }
});

test('provision ffmpeg finds the binary the engine uses in place, and fetches nothing', async () => {
  const { dir, cleanup } = scratchDir();
  try {
    const bin = stubFfmpeg(dir);
    const res = await runCli(['provision', 'ffmpeg'], { env: { ...process.env, FFMPEG_BIN: bin } });
    assert.equal(res.code, 0, `${res.stdout}${res.stderr}`);
    assert.equal(res.stdout, `ffmpeg: a binary is in place: ${bin}\n`);
  } finally {
    cleanup();
  }
});

/** Every file under `dir`, by its path from `dir`, sorted. */
function filesUnder(dir: string): string[] {
  return (readdirSync(dir, { recursive: true }) as string[]).filter((f) => statSync(path.join(dir, f)).isFile()).sort();
}

test("samples copies the package's demo scripts into demos/ and examples/ whole into the working directory", async () => {
  const { dir, cleanup } = scratchDir();
  try {
    const res = await runCli(['samples'], { cwd: dir });
    assert.equal(res.code, 0, `${res.stdout}${res.stderr}`);
    assert.equal(res.stdout, '✅ samples → demos/, examples/\n');
    // The package ships demos/*.md, and a checkout's demos/ holds the sample video besides.
    assert.deepEqual(filesUnder(path.join(dir, 'demos')), filesUnder(path.join(REPO, 'demos')).filter((f) => f.endsWith('.md')));
    assert.deepEqual(filesUnder(path.join(dir, 'examples')), filesUnder(path.join(REPO, 'examples')));
    for (const file of ['demos/sample.md', 'examples/sample-app/index.html']) {
      assert.equal(readFileSync(path.join(dir, file), 'utf8'), readFileSync(path.join(REPO, file), 'utf8'), file);
    }
  } finally {
    cleanup();
  }
});

test("the README's page and terminal commands run as written on the samples that samples copies", { skip }, async () => {
  const { dir, cleanup } = scratchDir();
  try {
    assert.equal((await runCli(['samples'], { cwd: dir })).code, 0);
    const [page, terminal] = await Promise.all([
      runCli(['screenshot', 'demos/sample.md', '--serve-dir', 'examples/sample-app', '-o', 'board.png'], { cwd: dir }),
      runCli(['screenshot', 'demos/terminal.md', '--cwd', 'examples/sample-cli', '-o', 'terminal.png'], { cwd: dir }),
    ]);
    for (const [res, png] of [[page, 'board.png'], [terminal, 'terminal.png']] as const) {
      assert.equal(res.code, 0, `${res.stdout}${res.stderr}`);
      assert.ok(statSync(path.join(dir, png)).size > 0, png);
    }
  } finally {
    cleanup();
  }
});

test('samples refuses a directory that holds demos or examples, and copies nothing', async () => {
  const { dir, cleanup } = scratchDir();
  try {
    mkdirSync(path.join(dir, 'demos'));
    writeFileSync(path.join(dir, 'demos', 'mine.md'), '# mine\n');
    const res = await runCli(['samples'], { cwd: dir });
    assert.equal(res.code, 1, `${res.stdout}${res.stderr}`);
    assert.match(res.stderr, /^\n✖ samples: \S+demos exists already; copy the samples into a directory that holds neither demos nor examples\n$/);
    assert.equal(res.stdout, '');
    assert.deepEqual(readdirSync(dir).sort(), ['demos']);
    assert.deepEqual(readdirSync(path.join(dir, 'demos')), ['mine.md']);
  } finally {
    cleanup();
  }
});

test('samples refuses an argument or an option, before it copies', async () => {
  const { dir, cleanup } = scratchDir();
  try {
    for (const args of [['here'], ['--force']]) {
      const res = await runCli(['samples', ...args], { cwd: dir });
      assert.equal(res.code, 1, `${res.stdout}${res.stderr}`);
      assert.equal(res.stderr, `samples: takes no argument or option (got "${args.join(' ')}")\n`);
      assert.deepEqual(readdirSync(dir), [], args.join(' '));
    }
  } finally {
    cleanup();
  }
});

describe('a command refuses a flag it does not take, by the name typed, before it does anything', { concurrency: true }, () => {
  const cases = [
    ['a typo that would take -o as its value', ['run', SAMPLE, '--no-narate', '-o', 'out.mp4'], '--no-narate'],
    ['a typo that would take -o as its value', ['screenshot', SAMPLE, '--fullpage', '-o', 'out.png'], '--fullpage'],
    ['a typo that would take the script path as its value', ['lint', '--strcit', SAMPLE], '--strcit'],
    ["screenshot's flag", ['run', SAMPLE, '--full-page'], '--full-page'],
    ["lint's flag", ['run', SAMPLE, '--strict'], '--strict'],
    ["run's flag", ['screenshot', SAMPLE, '--no-narrate', '-o', 'out.png'], '--no-narrate'],
    ["run's flag", ['assemble', 'captures', '--headed'], '--headed'],
    ["run's flag", ['lint', SAMPLE, '--mode', 'proof'], '--mode'],
    ["the capture commands' output flag", ['lint', SAMPLE, '-o', 'out.txt'], '-o'],
  ] as const;
  for (const [name, args, flag] of cases) {
    test(`${args[0]} refuses ${name}, ${flag}`, async () => {
      const res = await runCli([...args]);
      assert.equal(res.code, 1, `${res.stdout}${res.stderr}`);
      assert.equal(res.stderr, `\n✖ ${args[0]}: unknown flag: ${flag}\n`);
      assert.equal(res.stdout, '', 'the command did nothing');
    });
  }
});

describe('a command that reads one path refuses a second argument, naming it as typed, before it does anything', { concurrency: true }, () => {
  const cases = [
    ['an output path given without -o', ['run', SAMPLE, 'out.mp4'], 'out.mp4'],
    ['a second script', ['screenshot', SAMPLE, 'demos/terminal.md', '-o', 'out.png'], 'demos/terminal.md'],
    ['an output path given without -o', ['assemble', 'captures', 'out.mp4'], 'out.mp4'],
    ['a second script', ['lint', SAMPLE, 'demos/terminal.md'], 'demos/terminal.md'],
  ] as const;
  for (const [name, args, extra] of cases) {
    test(`${args[0]} refuses ${name}, ${extra}`, async () => {
      const res = await runCli([...args]);
      assert.equal(res.code, 1, `${res.stdout}${res.stderr}`);
      assert.equal(res.stderr, `\n✖ ${args[0]}: unexpected argument: ${extra}\n`);
      assert.equal(res.stdout, '', 'the command did nothing');
    });
  }
});

test('a value flag refuses a missing value or a flag in its place, and a switch refuses a value', async () => {
  const cases = [
    [['run', SAMPLE, '--music', '-o', 'out.mp4'], '--music'],
    [['run', SAMPLE, '--music'], '--music'],
    [['screenshot', SAMPLE, '-o'], '-o'],
    [['run', SAMPLE, '--keep=yes'], '--keep'],
  ] as const;
  const results = await Promise.all(cases.map(([args]) => runCli([...args])));
  for (const [i, res] of results.entries()) {
    const [args, flag] = cases[i];
    assert.equal(res.code, 1, `${args.join(' ')}: ${res.stdout}${res.stderr}`);
    // util.parseArgs words these refusals, after the command's name.
    assert.ok(res.stderr.startsWith(`\n✖ ${args[0]}: `) && res.stderr.includes(`'${flag}`), `${args.join(' ')}: ${res.stderr}`);
    assert.equal(res.stdout, '', args.join(' '));
  }
});

test('each command takes every flag the help lists for it, so the missing script or captures directory is what stops it', async () => {
  const { dir, cleanup } = scratchDir();
  try {
    const env = { ...process.env, FFMPEG_BIN: stubFfmpeg(dir) };
    const serve = ['--base-url', 'http://127.0.0.1:9', '--serve', 'true', '--serve-dir', '.', '--port', '9', '--cwd', '.'];
    const cases = [
      [['run', 'missing.md', ...serve, '--mode', 'proof', '-o', 'out.mp4', '--screenshots', 'shots', '--music', 'bed.mp3', '--no-narrate', '--keep', '--capture-root', '.', '--headed'], /demo script not found: .*missing\.md/],
      [['run', 'missing.md', '--no-video', '--screenshots', 'shots'], /demo script not found: .*missing\.md/],
      [['screenshot', 'missing.md', ...serve, '--output', 'out.png', '--full-page', '--scale', '2', '--transparent'], /demo script not found: .*missing\.md/],
      [['screenshot', 'missing.md', '-o', 'out.png', '--selector', '.card'], /demo script not found: .*missing\.md/],
      [['assemble', 'missing', '-o', 'out.mp4', '--music', 'bed.mp3', '--no-narrate'], /missing\/manifest\.json/],
      [['assemble', 'missing', '--output', 'out.mp4'], /missing\/manifest\.json/],
      [['lint', 'missing.md', '--strict'], /demo script not found: .*missing\.md/],
      [['lint', 'missing.json', '--strict'], /showcase request not found: .*missing\.json/],
      [['showcase', 'missing.json', '-o', 'out', '--stills', '--no-narrate'], /showcase request not found: .*missing\.json/],
      [['showcase', 'missing.json', '--output', 'out'], /showcase request not found: .*missing\.json/],
      [['evidence', 'missing'], /evidence: missing does not exist/],
    ] as const;
    const results = await Promise.all(cases.map(([args]) => runCli([...args], { cwd: dir, env })));
    for (const [i, res] of results.entries()) {
      const [args, reason] = cases[i];
      assert.equal(res.code, 1, `${args.join(' ')}: ${res.stdout}${res.stderr}`);
      assert.match(res.stderr, reason, args.join(' '));
    }
  } finally {
    cleanup();
  }
});
