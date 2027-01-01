// Tests for the skill the package ships (skills/sprintshow-showcase) and `sprintshow skill`,
// which prints its directory (src/skill.ts). The command prints that directory alone, refuses
// an argument or an option, and refuses a copy of the package that holds no skill.
//
// The skill names only what the engine it ships with does. Each command line it names, a
// line of a fenced block or a code span that starts with the package's bin, runs through
// this checkout's CLI with each placeholder, such as <request.json>, standing for a path that
// does not exist. A line with a placeholder must stop at that missing path, which shows the
// command and every flag on the line were taken, and a line with none must exit 0. Lines
// are split on spaces, so the skill quotes no argument.
//
// The skill reaches nothing outside its directory but the README two directories above it,
// which it says how to find, so a copy of the directory still works. Each file it links
// sits inside its directory, and each section of the README it names is a heading there.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, readdirSync, readFileSync, realpathSync, copyFileSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

import { runCli, scratchDir, REPO } from './browser-fixture.ts';
import { skillDir } from '../src/skill.ts';

const SKILL = path.join(REPO, 'skills', 'sprintshow-showcase');

/** Each Markdown file of the skill, by its path from the skill's directory. */
function skillFiles(): string[] {
  return (readdirSync(SKILL, { recursive: true }) as string[]).filter((f) => f.endsWith('.md')).sort();
}

function read(file: string): string {
  return readFileSync(path.join(SKILL, file), 'utf8');
}

/** The package's bin at the head of a command line, with npx and the package's name before it or not. */
const BIN = /^(?:npx\s+)?(?:@zookanalytics\/)?sprintshow(?:\s+(.*))?$/;

/** Each command line `markdown` names, as the arguments after the bin: from its fenced blocks' lines, and from its code spans outside them. */
function commandLines(markdown: string): string[][] {
  const fenced: string[] = [];
  const prose = markdown.replace(/^\s*```[^\n]*\n([\s\S]*?)^\s*```\s*$/gm, (_, body: string) => {
    fenced.push(...body.split('\n'));
    return '';
  });
  const spans = [...prose.matchAll(/`([^`]+)`/g)].map((m) => m[1].replace(/\s+/g, ' '));
  const lines: string[][] = [];
  for (const line of [...fenced, ...spans]) {
    const bin = BIN.exec(line.trim());
    if (bin) lines.push(bin[1] ? bin[1].split(' ') : []);
  }
  return lines;
}

/** A placeholder argument, such as <request.json>, as a path that does not exist and keeps its extension. */
function missing(arg: string): string {
  const placeholder = /^<(.+)>$/.exec(arg);
  return placeholder ? `missing-${placeholder[1]}` : arg;
}

/** Whether `stderr` refuses `file` because it does not exist, as each command that reads a path words it. */
function refusedAsMissing(stderr: string, file: string): boolean {
  const name = file.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return new RegExp(`not found: \\S*${name}\\n|: ${name} does not exist\\n`).test(stderr);
}

test('skill prints the directory of the skill the package ships, and nothing else, on stdout', async () => {
  const res = await runCli(['skill']);
  assert.equal(res.code, 0, res.stderr);
  assert.equal(res.stderr, '');
  assert.equal(realpathSync(res.stdout.replace(/\n$/, '')), realpathSync(SKILL));
  assert.ok(existsSync(path.join(res.stdout.trim(), 'SKILL.md')));
});

test('skill refuses an argument or an option', async () => {
  for (const args of [['here'], ['--json']]) {
    const res = await runCli(['skill', ...args]);
    assert.equal(res.code, 1, `${res.stdout}${res.stderr}`);
    assert.equal(res.stderr, `skill: takes no argument or option (got "${args.join(' ')}")\n`);
    assert.equal(res.stdout, '');
  }
});

test('skillDir refuses a copy of the package that holds no skill, naming the file it looked for', async () => {
  const { dir, cleanup } = scratchDir();
  try {
    // A copy of the module, in a package root with no skills/ beside its src/.
    mkdirSync(path.join(dir, 'src'));
    copyFileSync(path.join(REPO, 'src', 'skill.ts'), path.join(dir, 'src', 'skill.ts'));
    const copy = (await import(pathToFileURL(path.join(dir, 'src', 'skill.ts')).href)) as { skillDir: () => string };
    // The module loader resolves a module's path through symbolic links, such as macOS's /var.
    const expected = path.join(realpathSync.native(dir), 'skills', 'sprintshow-showcase', 'SKILL.md');
    assert.throws(() => copy.skillDir(), { message: `skill: this copy of the package holds no skill: ${expected} does not exist` });
    assert.equal(skillDir(), SKILL);
  } finally {
    cleanup();
  }
});

test('each command line the skill names parses against the CLI it ships with', async () => {
  const lines = skillFiles().flatMap((file) => commandLines(read(file)).map((args) => ({ file, args })));
  // The steps name each command a showcase takes, so finding fewer means the lines were missed.
  const commands = new Set(lines.map(({ args }) => args[0]));
  for (const command of ['skill', 'evidence', 'lint', 'showcase']) assert.ok(commands.has(command), `the skill names sprintshow ${command}`);
  const { dir, cleanup } = scratchDir();
  try {
    const results = await Promise.all(lines.map(({ args }) => runCli(args.map(missing), { cwd: dir, env: { ...process.env, OPENAI_API_KEY: '' } })));
    for (const [i, res] of results.entries()) {
      const { file, args } = lines[i];
      const line = `${file}: sprintshow ${args.join(' ')}`;
      const placeholders = args.filter((arg) => arg !== missing(arg)).map(missing);
      if (placeholders.length === 0) {
        assert.equal(res.code, 0, `${line}: ${res.stdout}${res.stderr}`);
      } else {
        assert.equal(res.code, 1, `${line}: ${res.stdout}${res.stderr}`);
        assert.ok(placeholders.some((p) => refusedAsMissing(res.stderr, p)), `${line} stops at a missing path it names: ${res.stderr}`);
      }
    }
    assert.deepEqual(readdirSync(dir), [], 'no line wrote anything');
  } finally {
    cleanup();
  }
});

test('each file the skill links sits inside its directory', () => {
  for (const file of skillFiles()) {
    for (const [, target] of read(file).matchAll(/\]\(([^)\s]+)\)/g)) {
      if (/^(?:[a-z]+:|#)/.test(target)) continue;
      const linked = path.join(SKILL, path.dirname(file), target.replace(/#.*$/, ''));
      assert.ok(!path.relative(SKILL, linked).startsWith('..'), `${file} links ${target}, outside the skill's directory`);
      assert.ok(existsSync(linked), `${file} links ${target}, which does not exist`);
    }
  }
});

test('the README is two directories above the skill, and holds each section the skill names', () => {
  const readme = readFileSync(path.join(skillDir(), '..', '..', 'README.md'), 'utf8');
  const headings = new Set([...readme.matchAll(/^#{1,6} (.+)$/gm)].map((m) => m[1].trim()));
  const named = skillFiles().flatMap((file) => [...read(file).matchAll(/\bsection "([^"]+)"/g)].map((m) => ({ file, section: m[1] })));
  assert.ok(named.some(({ section }) => section === 'The request'), "the skill names the README's section on the request's fields");
  for (const { file, section } of named) assert.ok(headings.has(section), `${file} names the README's section "${section}", which the README does not hold`);
});
