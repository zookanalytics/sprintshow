#!/usr/bin/env node
// The `sprintshow` command: run / screenshot / assemble / skill / evidence / showcase /
// lint / surface / provision / samples. Thin — it parses flags and calls the library,
// which is where the behaviour lives.

import { readFileSync } from 'node:fs';
import path from 'node:path';
import { parseArgs, type ParseArgsOptionsConfig } from 'node:util';

import { runDemo, runScreenshot, type CaptureMode, type RunResult } from './run.ts';
import { assembleVideo, type AssembleResult } from './assemble.ts';
import { capturedVideoName } from './capture.ts';
import { lintCli } from './lint.ts';
import { lintRequestCli } from './request-lint.ts';
import { readEvidence } from './evidence.ts';
import { makeShowcase } from './showcase.ts';
import { outputSlug, surfaceOf } from './demo-script.ts';
import { loadDemo } from './script-file.ts';
import { provisionAppium } from './appium.ts';
import { provisionFfmpeg } from './ffmpeg.ts';
import { copySamples } from './samples.ts';
import { skillDir } from './skill.ts';
import { provisionRunnerApp } from './webdriveragent.ts';
import type { ServeOptions } from './server.ts';

const HELP = `sprintshow — show whoever receives work what changed, in a showcase anyone can follow.

Usage:
  sprintshow run <demo.md> [options]           Drive a demo script and produce an mp4, a
                                               PNG of each step, or both
  sprintshow screenshot <demo.md> -o <file.png> [options]
                                               Drive a demo script and save the state its
                                               last step leaves as one PNG
  sprintshow assemble <captures-dir> [options]  Frames + manifest.json → narrated mp4
  sprintshow skill                             Print the directory of the skill that
                                               guides an agent through making a showcase:
                                               read its SKILL.md before writing a request
  sprintshow evidence <location>               Print what a completed Attest run, a
                                               directory of runs, or a capture's
                                               screenshots directory recorded, as JSON
  sprintshow showcase <request.json> -o <dir> [--stills] [--no-narrate]
                                               Make a showcase of a change from the
                                               evidence its request names
  sprintshow lint <demo.md> [--strict]         Check a demo script before capturing
  sprintshow lint <request.json> [--strict]    Check a showcase request against the
                                               evidence it names
  sprintshow surface <demo.md>                 Print the surface a demo script drives,
                                               page, terminal or ios, as JSON
  sprintshow provision appium                  Install Appium and its XCUITest driver, and
                                               build the runner app the driver installs on
                                               an iOS app's device
  sprintshow provision ffmpeg                  Fetch ffmpeg-static's ffmpeg binary, which
                                               npm 12 and later leave out of an install,
                                               into the user's cache, where every copy of
                                               sprintshow finds it
  sprintshow samples                           Copy the sample demo scripts into demos/
                                               and the apps they drive into examples/, in
                                               the working directory, where the README's
                                               commands run on them

run options:
  --mode <walkthrough|proof>  walkthrough (default): one continuous recorded take.
                              proof: one captioned frame per step, each proof-checked.
  --base-url <url>            Drive against a server already running, or, for an iOS
                              app script, an app already running on a booted simulator:
                              ios-simulator://<device UDID>/<bundle id>.
  --serve "<command>"         Spawn a dev-server command, wait for it, then tear it down.
                              For an iOS app script, the command brings the app up on a
                              simulator and prints its ios-simulator:// URL when it is up.
  --serve-dir <dir>           Serve a static directory with the built-in file server.
  --port <n>[,<n>...]         The loopback port of each server the run starts. A page
                              script's run starts one: --serve's (default 5173) or
                              --serve-dir's (default: a free port the system assigns),
                              which refuses a port something already answers on.
                              For an iOS app script, a port for each of Appium's
                              server, WebDriverAgent's and its stream of the screen's
                              frames, in that order (default: free ports the system
                              assigns).
  --cwd <dir>                 Working directory for --serve, and where a terminal
                              script's shell starts.
  -o, --output <file.mp4>     Output path (default demos/<script-name>.mp4).
  --screenshots <dir>         Also save a PNG of the state each step leaves into <dir>, a
                              new or empty directory, named for the step, such as
                              01-the-board-boots-empty.png. It shows the app alone, with
                              no caption, card or pointer. Beside <dir> goes
                              <dir>.steps.json: how each step and its checks came out,
                              and how the run reached its app, with the commit of one
                              it started.
  --no-video                  Make no mp4: the run returns its screenshots alone. Needs
                              --screenshots, and takes none of the video's options.
  --music <file>              Mix a background-music bed under the narration.
  --no-narrate                Force a silent video even with OPENAI_API_KEY set.
  --keep                      Keep the .captures/<run>/ working dir.
  --capture-root <dir>        Make the .captures/<run>/ working dir in <dir> rather than in
                              the directory the command runs in.
  --headed                    Launch the browser headed (walkthrough).

screenshot options:
  --base-url, --serve, --serve-dir, --port, --cwd
                              Where the pages come from, and the ports a run's servers
                              listen on, as for run.
  -o, --output <file.png>     Output path (required).
  --full-page                 Capture the whole scrollable page instead of the viewport,
                              or a terminal script's whole session instead of its screen,
                              up to what Chromium draws in one capture: a page keeps its
                              top, and a session its last lines.
  --selector <css>            Capture one element, its first match, once it is visible,
                              up to what Chromium draws in one capture: an element keeps
                              its top.
  --scale <n>                 Device scale factor (default: the script's device's, or 1).
                              At 2, text stays sharp in a PNG shown at half its size.
                              Without --full-page or --selector, a scale at which one
                              capture cannot hold the whole viewport or terminal window
                              is refused before the steps run.
  --transparent               Leave out the page's default white background.
  Each step's proof is checked as proof mode checks it, with no caption drawn, and
  neither ffmpeg nor OPENAI_API_KEY is needed.

terminal scripts:
  A script that declares **Terminal:** drives a bash session in the engine's own
  terminal instead of a page, and takes no --base-url, --serve, --serve-dir or --port.
  Its shell starts in --cwd. Its steps run commands and press keys, and its proofs read
  the screen, a row, the cursor or the last command's exit status. screenshot saves
  the terminal window, its rounded corners transparent. Beside each output, the PNG,
  the mp4 or the --screenshots directory, a capture writes <output>.text.json: the
  text each PNG or video shows, and the command its shell ran under.

iOS app scripts:
  A script that declares **Platform:** iOS drives an iOS app on a simulator through
  Appium, named by --base-url or brought up by --serve, and takes no --serve-dir. Its
  steps tap, type, scroll and press keys, naming an element by its accessibility
  identifier, or by its label when it has none, and its proofs read the app's elements.
  Each step's PNG, and screenshot's, is the device's own screenshot. Appium, its
  XCUITest driver and its runner app are installed once, with
  \`sprintshow provision appium\`. A run sets a light appearance and a fixed status bar,
  and puts the device back as it was given. Appium's server, WebDriverAgent's and its
  stream of the screen's frames listen on free loopback ports, or on the ports --port
  names, one for each in that order, such as --port 4723,8100,9100. A run given its
  ports reaches no other loopback port, and refuses a port something already answers
  on.

run and screenshot exit codes:
  0                           The outputs are saved and every step's proof held.
  3                           The outputs are saved, but a step's proof failed.
  1                           No output is saved.

assemble options:
  -o, --output <file.mp4>     Output path (default demos/<dir-name>.mp4).
  --music <file>              Mix a background-music bed under the narration.
  --no-narrate                Force a silent video.

skill output:
  One line, the only thing on stdout: the directory of the skill in this copy of the
  package, which holds its SKILL.md and the files SKILL.md links. An agent reads it
  there, or a user links or copies it into the directory their agent loads skills from.
  It exits 1 when this copy holds no skill.

evidence output:
  One JSON object, the only thing on stdout. For a completed Attest run's directory, the
  one that holds its run-report.json: its kind, its maker, its revision facts, the
  checkout Attest ran in, whether a stand-in decided its outcomes, the run's result, and
  each scenario, step, check and picture in the order the run recorded them, each outcome
  as recorded. Each picture carries the file its bytes are in, under the location as
  given, and its size in pixels, or why it has none. Each operation carries the values it
  returned and the body it was called with. The object names the scenarios of the run's
  corpus it did not run, and why, and the files of its full results. For a directory of runs, such
  as an Attest project's .attest/runs: each run's location, id, time, result, maker,
  browser mode, corpus hash and checkout, in the order the runs were created. For a
  capture's screenshots directory, which run --screenshots saved with its record of each
  step beside it: its kind, its maker, its revision facts from how the run reached its app,
  its script and its digest, its result, and each step with its PNG, outcome and checks, as
  the record holds them. It exits 1, with nothing on stdout, when the location holds none
  of these, a run written by an Attest version this sprintshow does not read, or a capture
  whose record or PNG is missing or in a format it does not read.

showcase options:
  -o, --output <dir>          The directory the showcase goes in (required): a still of
                              each scene as scenes/NN-<slug>.png, with each further page
                              of a results table as scenes/NN-<slug>-<page>.png,
                              account.json, and showcase.mp4.
  --stills                    Write the stills and the account, and no video.
  --no-narrate                Force a silent video even with OPENAI_API_KEY set.
  account.json names its stills, its runs and captures, their full results and each
  location the request declared absent by their paths from the directory -o names, and a
  picture by the path its run or capture records for it.
  It exits 0 once the showcase is saved, whatever outcomes it shows. It exits 1, having
  drawn nothing, when the request has an error lint reports, and 1 when a scene holds more
  than its still shows or an output cannot be saved.

surface output:
  One JSON object, the only thing on stdout: {"surface":"page"} for a script that
  drives an app in a browser page, {"surface":"terminal"} for one that declares
  **Terminal:**, or {"surface":"ios"} for one that declares **Platform:** iOS. Every
  surface the engine drives is a value of this one field. It exits 0 when the script
  parses, and 1 when the file is missing or does not parse, with the reason on stderr
  and nothing on stdout.

Narration is optional: set OPENAI_API_KEY to voice the steps (tts-1/nova; override with
DEMO_TTS_MODEL / DEMO_TTS_VOICE). Without it the mp4 is silent and captioned.

An app behind Vercel's sign-in: set VERCEL_AUTOMATION_BYPASS_SECRET to the project's
Protection Bypass for Automation key. When the start path, or a URL it redirects to on the
base URL's origin or on its host over https, answers with Vercel's sign-in, the key is sent
once, to that URL alone, and the browser carries the cookie it earns. Without the key, such
a capture stops and says it reached the sign-in.`;

/** The flags `run` and `screenshot` share: where the pages come from, and the ports a run's servers listen on. */
const SERVE_FLAGS = {
  'base-url': { type: 'string' },
  serve: { type: 'string' },
  'serve-dir': { type: 'string' },
  port: { type: 'string' },
  cwd: { type: 'string' },
} as const;

const OUTPUT_FLAG = { output: { type: 'string', short: 'o' } } as const;

/** The flags of each command that takes any, and the only ones it takes. */
const FLAGS = {
  run: {
    ...SERVE_FLAGS,
    ...OUTPUT_FLAG,
    mode: { type: 'string' },
    screenshots: { type: 'string' },
    'no-video': { type: 'boolean' },
    music: { type: 'string' },
    'no-narrate': { type: 'boolean' },
    keep: { type: 'boolean' },
    'capture-root': { type: 'string' },
    headed: { type: 'boolean' },
  },
  screenshot: {
    ...SERVE_FLAGS,
    ...OUTPUT_FLAG,
    'full-page': { type: 'boolean' },
    selector: { type: 'string' },
    scale: { type: 'string' },
    transparent: { type: 'boolean' },
  },
  assemble: { ...OUTPUT_FLAG, music: { type: 'string' }, 'no-narrate': { type: 'boolean' } },
  lint: { strict: { type: 'boolean' } },
  evidence: {},
  showcase: { ...OUTPUT_FLAG, stills: { type: 'boolean' }, 'no-narrate': { type: 'boolean' } },
} as const satisfies Record<string, ParseArgsOptionsConfig>;

/**
 * A command's one positional, the path it reads, and the values of the flags FLAGS gives
 * it, as util.parseArgs reads them. Its strict mode refuses any other flag, a value flag
 * with no value or with a flag where its value goes, and a switch given a value. parseArgs
 * reads any number of positionals, so a second is refused here, as `unexpected argument:
 * <the argument as typed>`, parseArgs's own term for a positional it refuses. Each refusal
 * names the command. An unknown flag is refused as `unknown flag: <the flag as typed>`,
 * read from a lenient parse's tokens, because parseArgs's own refusal of one goes on to
 * advise how to pass a positional that starts with `-`.
 */
function collect<C extends keyof typeof FLAGS>(command: C, args: string[]) {
  const config = { args, options: FLAGS[command], allowPositionals: true, strict: true } as const;
  let parsed;
  try {
    parsed = parseArgs(config);
  } catch (e) {
    const unknown = parseArgs({ ...config, strict: false, tokens: true }).tokens.find((t) => t.kind === 'option' && !Object.hasOwn(config.options, t.name));
    throw new Error(`${command}: ${unknown?.kind === 'option' ? `unknown flag: ${unknown.rawName}` : (e as Error).message}`);
  }
  const [positional, extra] = parsed.positionals;
  if (extra !== undefined) throw new Error(`${command}: unexpected argument: ${extra}`);
  return { positional, values: parsed.values };
}

/** The server options from the flags `run` and `screenshot` share. The server checks the ports. */
function serveOptions(flags: { [F in keyof typeof SERVE_FLAGS]?: string }): ServeOptions {
  return {
    baseUrl: flags['base-url'] ?? null,
    serve: flags.serve ?? null,
    serveDir: flags['serve-dir'] ?? null,
    port: flags.port === undefined ? undefined : ports(flags.port),
    cwd: flags.cwd,
  };
}

/** The ports a `--port` value names: one, or one for each server a run starts, separated by commas. */
function ports(value: string): number | number[] {
  const named = value.split(',').map(Number);
  return named.length === 1 ? named[0] : named;
}

/**
 * The exit code of a capture command that saved its output: 0 when every step's proof
 * held, 3 when one failed. A capture that saves nothing throws, and main() exits 1.
 */
function savedExit(failures: number): number {
  return failures > 0 ? 3 : 0;
}

function reportRun(res: RunResult): void {
  console.log('');
  if (res.outputPath) {
    const kind = res.narrated ? 'narrated' : 'silent';
    const music = res.music ? ' + music bed' : '';
    console.log(`✅ ${kind}${music} demo → ${path.relative(process.cwd(), res.outputPath)}`);
  }
  if (res.screenshots.length) {
    console.log(`✅ ${res.screenshots.length} screenshot(s) → ${path.relative(process.cwd(), path.dirname(res.screenshots[0])) || '.'}`);
  }
  if (res.failures > 0) {
    const kept = res.outputPath ? `video and frames kept${res.capturesDir ? `: ${path.relative(process.cwd(), res.capturesDir)}` : ''}` : 'the screenshots show the state they left';
    console.log(`   ⚠️  ${res.failures} step(s) failed their proof — ${kept}`);
  } else if (res.capturesDir) {
    console.log(`   working dir kept: ${path.relative(process.cwd(), res.capturesDir)}`);
  }
}

async function runCommand(rest: string[]): Promise<number> {
  const { positional: script, values: flags } = collect('run', rest);
  if (!script) {
    console.error('run: a demo-script path is required.\n');
    console.log(HELP);
    return 1;
  }
  const mode = flags.mode as CaptureMode | undefined;
  if (mode && mode !== 'proof' && mode !== 'walkthrough') {
    console.error(`run: --mode must be "walkthrough" or "proof" (got "${mode}")`);
    return 1;
  }
  const res = await runDemo({
    script,
    mode,
    ...serveOptions(flags),
    outputPath: flags.output,
    musicPath: flags.music ?? null,
    noNarrate: Boolean(flags['no-narrate']),
    keep: Boolean(flags.keep),
    captureRoot: flags['capture-root'] === undefined ? undefined : path.resolve(flags['capture-root']),
    headed: Boolean(flags.headed),
    screenshotDir: flags.screenshots === undefined ? undefined : path.resolve(flags.screenshots),
    noVideo: Boolean(flags['no-video']),
  });
  reportRun(res);
  return savedExit(res.failures);
}

async function screenshotCommand(rest: string[]): Promise<number> {
  const { positional: script, values: flags } = collect('screenshot', rest);
  const output = flags.output;
  if (!script || !output) {
    console.error(`screenshot: ${script ? 'an output path (-o <file.png>)' : 'a demo-script path'} is required.\n`);
    console.log(HELP);
    return 1;
  }
  const res = await runScreenshot({
    script,
    outputPath: path.resolve(output),
    ...serveOptions(flags),
    fullPage: Boolean(flags['full-page']),
    selector: flags.selector ?? null,
    scale: flags.scale === undefined ? undefined : Number(flags.scale),
    transparent: Boolean(flags.transparent),
  });
  console.log('');
  console.log(`✅ screenshot → ${path.relative(process.cwd(), res.outputPath)}`);
  if (res.failures > 0) console.log(`   ⚠️  ${res.failures} step(s) failed their proof — the screenshot shows the state they left`);
  return savedExit(res.failures);
}

async function assembleCommand(rest: string[]): Promise<number> {
  const { positional: dir, values: flags } = collect('assemble', rest);
  if (!dir) {
    console.error('assemble: a captures directory is required.\n');
    console.log(HELP);
    return 1;
  }
  const outputPath = flags.output ?? path.join(process.cwd(), 'demos', `${outputSlug(capturedVideoName(dir))}.mp4`);
  const res: AssembleResult = await assembleVideo({
    capturesDir: path.resolve(dir),
    outputPath,
    noNarrate: Boolean(flags['no-narrate']),
    musicPath: flags.music ?? null,
  });
  console.log('');
  console.log(`✅ ${res.narrated ? 'narrated' : 'silent'}${res.music ? ' + music bed' : ''} demo → ${path.relative(process.cwd(), res.outputPath)}`);
  return 0;
}

/**
 * Print the directory of the skill this copy of the package ships (skillDir). An agent
 * reads the skill by this path, so stdout carries it alone.
 */
function skillCommand(rest: string[]): number {
  if (rest.length) {
    console.error(`skill: takes no argument or option (got "${rest.join(' ')}")`);
    return 1;
  }
  console.log(skillDir());
  return 0;
}

/**
 * Print what the location holds as the evidence domain reads it (readEvidence). Callers
 * parse stdout, so it carries that object alone, and a refusal leaves it empty and exits 1.
 */
function evidenceCommand(rest: string[]): number {
  const { positional: location } = collect('evidence', rest);
  if (!location) {
    console.error('evidence: name a location: a completed Attest run\'s directory, a directory of runs, or a capture\'s screenshots directory');
    return 1;
  }
  console.log(JSON.stringify(readEvidence(location), null, 2));
  return 0;
}

async function showcaseCommand(rest: string[]): Promise<number> {
  const { positional: request, values: flags } = collect('showcase', rest);
  if (!request || !flags.output) {
    console.error(`showcase: ${request ? 'an output directory (-o <dir>)' : 'a showcase request'} is required.\n`);
    console.log(HELP);
    return 1;
  }
  const res = await makeShowcase({ requestPath: request, outDir: flags.output, stills: Boolean(flags.stills), noNarrate: Boolean(flags['no-narrate']) });
  console.log('');
  for (const w of res.warnings) console.log(`⚠ ${w}`);
  if (res.video) console.log(`✅ ${res.narrated ? 'narrated' : 'silent'} showcase → ${path.relative(process.cwd(), res.video)}`);
  console.log(`✅ ${res.stills.length} stills → ${path.relative(process.cwd(), path.dirname(res.stills[0]))}, account → ${path.relative(process.cwd(), res.account)}`);
  return 0;
}

/**
 * Print `{"surface": <surfaceOf>}` for one demo script, so a caller learns what the script
 * drives from the parser and never from the script's lines. Callers parse stdout, so it
 * carries that object alone, and a refusal leaves it empty and exits 1.
 */
function surfaceCommand(rest: string[]): number {
  if (rest.length !== 1 || rest[0].startsWith('-')) {
    console.error(`surface: name one demo script, and no option${rest.length ? ` (got "${rest.join(' ')}")` : ''}`);
    return 1;
  }
  console.log(JSON.stringify({ surface: surfaceOf(loadDemo(rest[0])) }));
  return 0;
}

/** What `provision` can install, and the library calls that install each. */
const PROVISIONED = new Map<string, () => Promise<unknown>>([
  [
    'appium',
    async () => {
      await provisionAppium();
      await provisionRunnerApp();
    },
  ],
  ['ffmpeg', () => provisionFfmpeg()],
]);

async function provisionCommand(rest: string[]): Promise<number> {
  const install = rest.length === 1 ? PROVISIONED.get(rest[0]) : undefined;
  if (!install) {
    console.error(`provision: name what to install (${[...PROVISIONED.keys()].join(', ')}), and no option${rest.length ? ` (got "${rest.join(' ')}")` : ''}\n`);
    console.log(HELP);
    return 1;
  }
  await install();
  return 0;
}

/**
 * Copy the package's samples into the working directory (copySamples), so the README's
 * commands, which name them from there, run as written.
 */
function samplesCommand(rest: string[]): number {
  if (rest.length) {
    console.error(`samples: takes no argument or option (got "${rest.join(' ')}")`);
    return 1;
  }
  const copied = copySamples(process.cwd());
  console.log(`✅ samples → ${copied.map((dir) => `${path.relative(process.cwd(), dir)}/`).join(', ')}`);
  return 0;
}

function version(): string {
  try {
    return JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8')).version ?? '0.0.0';
  } catch {
    return '0.0.0';
  }
}

async function main(): Promise<number> {
  const [cmd, ...rest] = process.argv.slice(2);
  if (!cmd || cmd === 'help' || cmd === '-h' || cmd === '--help') {
    console.log(HELP);
    return 0;
  }
  if (cmd === '--version' || cmd === '-v') {
    console.log(version());
    return 0;
  }
  switch (cmd) {
    case 'run':
      return runCommand(rest);
    case 'screenshot':
      return screenshotCommand(rest);
    case 'assemble':
      return assembleCommand(rest);
    case 'skill':
      return skillCommand(rest);
    case 'evidence':
      return evidenceCommand(rest);
    case 'showcase':
      return showcaseCommand(rest);
    case 'lint': {
      // A showcase request is JSON, and a demo script is Markdown.
      const { positional: file, values: flags } = collect('lint', rest);
      return file?.endsWith('.json') ? lintRequestCli(file, Boolean(flags.strict)) : lintCli(file, Boolean(flags.strict));
    }
    case 'surface':
      return surfaceCommand(rest);
    case 'provision':
      return provisionCommand(rest);
    case 'samples':
      return samplesCommand(rest);
    default:
      console.error(`unknown command: ${cmd}\n`);
      console.log(HELP);
      return 1;
  }
}

main()
  .then((code) => {
    process.exitCode = code;
  })
  .catch((e) => {
    console.error(`\n✖ ${(e as Error).message}`);
    process.exitCode = 1;
  });
