// Tests for the demo-script linter (src/lint.ts).
//
// The rules make the gap between a generated draft and a proving demo explicit before a
// capture run, so they are pinned against two fixtures: a raw draft (should light up) and
// an adapted script (should be quiet). The environment is passed in explicitly. One test
// runs `sprintshow lint` itself, in a directory that is in no git repository, because the
// command judges the script and nothing about where a caller keeps the video.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';

import { parseDemoScript } from '../src/demo-script.ts';
import { lintDemo, looksLikeDirective, looksLikeAssertion, overlongCaption, MAX_CAPTION, type LintEnv } from '../src/lint.ts';
import { runCli, scratchDir, writeFiles } from './browser-fixture.ts';

/** A well-adapted script: five steps, all driving the page, machine assertions everywhere. */
const ADAPTED_SCRIPT = `# Demo: Adapted

**Start:** \`/?seed=board\`

## Steps

${[1, 2, 3, 4, 5]
  .map(
    (i) => `${i}. **Step ${i} does something observable**
   \`waitFor #board\`
   _Prove:_ the board shows — \`visible #board\`
`,
  )
  .join('\n')}`;

/** A raw draft: generic route, prose proofs, no actions, 2 steps. */
const DRAFT = `# Demo: Draft

**Start:** /
**Auth:** yes

## Steps

1. **A first thing happens**
   Navigate to the app.
   _Prove:_ The dashboard is visible
   _Fail if:_ The page is blank

2. **A second thing happens**
   Wait a bit.
   _Prove:_ A row appears
`;

const ENV: LintEnv = { narration: false, devices: ['iPhone 15', 'Pixel 7', 'iPad Mini'] };

const messagesFor = (md: string, env: Partial<LintEnv> = {}) => lintDemo(parseDemoScript(md), { ...ENV, ...env });

test('an adapted script produces no errors and no warnings', () => {
  const findings = messagesFor(ADAPTED_SCRIPT);
  assert.deepEqual(
    findings.filter((f) => f.severity !== 'info'),
    [],
  );
  assert.equal(findings.filter((f) => f.severity === 'info').length, 1);
});

test('a raw draft is flagged: no interaction, thin step count, prose-only proofs', () => {
  const findings = messagesFor(DRAFT);
  assert.equal(findings.filter((f) => f.severity === 'error').length, 0); // nothing fatal — it WOULD run
  const warns = findings.filter((f) => f.severity === 'warn');
  assert.match(warns[0].message, /no query and no step performs an action/);
  assert.ok(warns.some((f) => /2 steps — under 5/.test(f.message)));
  assert.equal(warns.filter((f) => /`_Prove:_` is prose only/.test(f.message)).length, 2);
  assert.equal(warns.filter((f) => /`_Fail if:_` is prose only/.test(f.message)).length, 1);
});

test('a start URL with a query is not flagged as idle, even with no actions', () => {
  const md = `# Demo: X\n\n**Start:** \`/?seed=board\`\n\n## Steps\n\n1. **A seeded view renders**\n   _Prove:_ the board shows — \`visible #board\`\n`;
  assert.equal(messagesFor(md).filter((f) => /no query and no step performs an action/.test(f.message)).length, 0);
});

test('a step that clicks is not flagged as idle, even with no start query', () => {
  const md = `# Demo: X\n\n**Start:** /\n\n## Steps\n\n1. **A control is clicked**\n   \`click #add\`\n   _Prove:_ a task renders — \`count .task >= 1\`\n`;
  assert.equal(messagesFor(md).filter((f) => /no query and no step performs an action/.test(f.message)).length, 0);
});

test('a page script that drives the page with keys and proves where focus is is quiet, and so is the keyboard sample', () => {
  const steps = [1, 2, 3, 4, 5].map((i) => `${i}. **Key ${i} moves focus**\n   \`press Tab\`\n   _Prove:_ a button has focus — \`focused button\`\n`);
  assert.deepEqual(
    messagesFor(`# Demo: X\n\n**Start:** /\n\n## Steps\n\n${steps.join('\n')}`).filter((f) => f.severity !== 'info'),
    [],
  );
  const sample = readFileSync(path.join(import.meta.dirname, '..', 'demos', 'keyboard.md'), 'utf8');
  assert.deepEqual(
    messagesFor(sample).filter((f) => f.severity !== 'info'),
    [],
  );
});

test('a press whose keys do not parse is reported in a page script as in a terminal script', () => {
  const findings = (head: string): string[] =>
    messagesFor(`# Demo: X\n\n${head}\n\n## Steps\n\n1. **Keys that do not parse**\n   \`press "open\`\n`)
      .filter((f) => f.step === 1 && f.message.startsWith('`press "open`'))
      .map((f) => f.message);
  assert.deepEqual(findings('**Start:** /'), ['`press "open` has malformed arguments: a quote is left open or sits inside a word, a string is empty, or there are no keys — it is IGNORED at capture time.']);
  assert.deepEqual(findings('**Start:** /'), findings('**Terminal:**'));
});

test("a typo'd directive is reported, prose code spans are not", () => {
  const md = `# Demo: X

**Start:** \`/?seed=board\`

## Steps

1. **A step whose wait never happens**
   \`waitfor #board\`
   Driven by the \`?seed=\` entrypoint against \`#board\`, run with \`npm run dev\`.
   _Prove:_ the board shows — \`visible #board\`
`;
  const warns = messagesFor(md).filter((f) => f.severity === 'warn');
  const dropped = warns.filter((f) => /is not a known directive/.test(f.message));
  assert.equal(dropped.length, 1);
  assert.match(dropped[0].message, /waitfor #board/);
});

test('a _Prove:_ whose assertion did not parse reads differently from honest prose', () => {
  const md = `# Demo: X

**Start:** \`/?seed=board\`

## Steps

1. **A step with a broken check**
   _Prove:_ three tasks land — \`count .task\`
`;
  const warns = messagesFor(md).filter((f) => f.severity === 'warn' && f.step === 1);
  assert.ok(warns.some((f) => /not a recognised assertion — the step is NOT checked/.test(f.message)));
});

test('an over-long caption is flagged (it clips on screen)', () => {
  const long = 'x'.repeat(81);
  const md = `# Demo: X\n\n**Start:** \`/?seed=board\`\n\n## Steps\n\n1. **${long}**\n   _Prove:_ shows — \`visible #a\`\n`;
  assert.ok(messagesFor(md).some((f) => /caption is 81 chars/.test(f.message)));
});

test('a caption is measured in characters as drawn, by the rule a showcase request\'s caption is held to', () => {
  // Each of these 41 characters is two UTF-16 code units, so the caption fits in characters.
  const caption = '\u{1F4CB}'.repeat(41);
  assert.equal(caption.length, 82);
  assert.equal(overlongCaption(caption), null);
  assert.equal(overlongCaption('x'.repeat(MAX_CAPTION)), null);
  assert.equal(overlongCaption('x'.repeat(MAX_CAPTION + 1)), MAX_CAPTION + 1);
  const md = `# Demo: X\n\n**Start:** \`/?seed=board\`\n\n## Steps\n\n1. **${caption}**\n   _Prove:_ shows — \`visible #a\`\n`;
  assert.ok(!messagesFor(md).some((f) => /caption is/.test(f.message)));
});

test('sprintshow lint passes an adapted script under --strict in a directory that is in no git repository', async () => {
  const { dir, cleanup } = scratchDir();
  try {
    writeFiles(dir, { 'demo.md': ADAPTED_SCRIPT });
    const r = await runCli(['lint', 'demo.md', '--strict'], { cwd: dir });
    assert.equal(r.code, 0, `${r.stdout}${r.stderr}`);
    assert.match(r.stdout, /✅ clean/);
  } finally {
    cleanup();
  }
});

test('the info line reports whether the capture will narrate', () => {
  assert.match(messagesFor(ADAPTED_SCRIPT, { narration: true }).at(-1)?.message ?? '', /narrate/);
  assert.match(messagesFor(ADAPTED_SCRIPT, { narration: false }).at(-1)?.message ?? '', /SILENT MP4/);
});

test('looksLikeDirective: case slips and Playwright habits yes, prose no', () => {
  assert.equal(looksLikeDirective('waitfor #x'), true);
  assert.equal(looksLikeDirective('Click #add'), true);
  assert.equal(looksLikeDirective('fill #input hello'), true);
  assert.equal(looksLikeDirective('#board'), false);
  assert.equal(looksLikeDirective('?seed=board'), false);
  assert.equal(looksLikeDirective('npm run dev'), false);
});

// ── Terminal scripts ──
//
// A terminal script is read with the terminal's verbs and assertions, so a page directive
// or assertion in one is dropped as prose. The linter names the surface it belongs to.

/** A five-step terminal script that drives the shell and proves every step. */
const TERMINAL_SCRIPT = `# Demo: Shell

**Terminal:** 80x24

## Steps

${[1, 2, 3, 4, 5]
  .map(
    (i) => `${i}. **Step ${i} runs a command**
   \`run echo ${i}\`
   _Prove:_ it printed — \`screen ~ "${i}"\`
`,
  )
  .join('\n')}`;

test('a terminal script that drives the shell and proves each step is quiet, and so is the sample', () => {
  assert.deepEqual(
    messagesFor(TERMINAL_SCRIPT).filter((f) => f.severity !== 'info'),
    [],
  );
  const sample = readFileSync(path.join(import.meta.dirname, '..', 'demos', 'terminal.md'), 'utf8');
  assert.deepEqual(
    messagesFor(sample).filter((f) => f.severity !== 'info'),
    [],
  );
});

test('a terminal script with no action is flagged, and so is a **Start:** it ignores', () => {
  const idle = messagesFor(`# Demo: X\n\n**Terminal:**\n**Start:** \`/\`\n\n## Steps\n\n1. **The prompt shows**\n   _Prove:_ a prompt — \`row 1 ~ /^\\$/\`\n`);
  assert.ok(idle.some((f) => /no step runs a command or presses a key/.test(f.message)));
  assert.ok(idle.some((f) => /\*\*Start:\*\* `\/` is ignored — a terminal script's shell starts in --cwd/.test(f.message)));
  assert.equal(idle.filter((f) => /no query and no step performs an action/.test(f.message)).length, 0);
});

test("a directive or an assertion of the other surface is named as that surface's", () => {
  const inTerminal = messagesFor(`# Demo: X

**Terminal:**

## Steps

1. **A page directive in a terminal script**
   \`run ls\`
   \`click #add\`
   _Prove:_ the board shows — \`visible #board\`
`).filter((f) => f.step === 1);
  assert.ok(inTerminal.some((f) => /`click #add` is a page directive in a terminal script — it is IGNORED at capture time \(verbs: run, press, waitForScreen, wait\)/.test(f.message)));
  assert.ok(inTerminal.some((f) => /carries `visible #board`, a page assertion in a terminal script — the step is NOT checked. Assertions are screen\/row\/cursor\/exit/.test(f.message)));
  const focusInTerminal = messagesFor(`# Demo: X\n\n**Terminal:**\n\n## Steps\n\n1. **Focus is a page's**\n   \`run ls\`\n   _Prove:_ focus — \`focused #a\`\n`);
  assert.ok(focusInTerminal.some((f) => /carries `focused #a`, a page assertion in a terminal script/.test(f.message)));

  const inPage = messagesFor(`# Demo: X

**Start:** \`/?seed=board\`

## Steps

1. **A terminal directive in a page script**
   \`run npm test\`
   _Prove:_ the tests passed — \`exit == 0\`
`).filter((f) => f.step === 1);
  assert.ok(inPage.some((f) => /`run npm test` is a terminal directive in a page script — it is IGNORED/.test(f.message)));
  assert.ok(inPage.some((f) => /carries `exit == 0`, a terminal assertion in a page script/.test(f.message)));
});

test("a directive of the script's own surface is reported for the arguments that kept it from parsing", () => {
  const warns = messagesFor(`# Demo: X

**Terminal:**

## Steps

1. **Directives whose arguments do not parse**
   \`press "hello\`
   \`press ""\`
   \`press "a"b\`
   \`run\`
   \`waitForScreen\`
   \`Run ls\`
   _Prove:_ a prompt — \`screen ~ "$"\`
`)
    .filter((f) => f.step === 1)
    .map((f) => f.message);
  const malformed = (code: string, why: string): string => `\`${code}\` has malformed arguments: ${why} — it is IGNORED at capture time.`;
  const keys = 'a quote is left open or sits inside a word, a string is empty, or there are no keys';
  for (const message of [
    malformed('press "hello', keys),
    malformed('press ""', keys),
    malformed('press "a"b', keys),
    malformed('run', 'it needs a command line'),
    malformed('waitForScreen', 'it needs a matcher'),
  ]) {
    assert.ok(warns.includes(message), `${message}\nis not among:\n${warns.join('\n')}`);
  }
  // A verb in the wrong case is no verb of the surface, so that span is still unknown.
  assert.deepEqual(
    warns.filter((m) => /is not a known directive/.test(m)),
    ['`Run ls` is not a known directive — it is IGNORED at capture time (verbs: run, press, waitForScreen, wait).'],
  );
});

test('a terminal proof of a row or column past the screen is flagged', () => {
  const md = `# Demo: X\n\n**Terminal:** 40x10\n\n## Steps\n\n1. **Off the edge**\n   \`run true\`\n   _Prove:_ the row — \`row 12 ~ x\`\n   _Fail if:_ the cursor — \`cursor -3 41\`\n`;
  const warns = messagesFor(md).filter((f) => f.step === 1);
  assert.ok(warns.some((f) => /`row 12 ~ x` names row 12, past the terminal's 10 rows/.test(f.message)));
  assert.ok(warns.some((f) => /`cursor -3 41` names column 41, past the terminal's 40 columns/.test(f.message)));
  assert.equal(warns.filter((f) => /names row -3/.test(f.message)).length, 0);
});

test('a matcher that opens with / is flagged when it does not read as a regex, or its regex does not compile, in a proof, a guard or a wait', () => {
  const notRegex = (code: string, value: string): string =>
    `\`${code}\` has a matcher that opens with \`/\` but is not a \`/regex/\` followed by flags among \`dgimsuvy\` — it is matched as the substring "${value}". Quote a substring that opens with \`/\`.`;
  // The reason in the parentheses is the SyntaxError's, which is the JavaScript engine's
  // wording. What follows it is what a capture does there: a proof or a guard fails its
  // step, and a wait never matches.
  const notCompiled = (message: string, code: string, outcome: string): void =>
    assert.ok(message.startsWith(`\`${code}\` has a regex that does not compile (`) && message.endsWith(`) — ${outcome}`), message);
  const failsStep = 'the capture fails the step.';

  const page = messagesFor(`# Demo: X

**Start:** \`/?seed=board\`

## Steps

1. **A regex with a flag, and a quoted substring that opens with a slash**
   \`click #add\`
   _Prove:_ the summary counts it — \`text #summary ~ /\\d+ DONE/i\`
   _Fail if:_ the path shows — \`text #path ~ "/done/I"\`

2. **A letter that is no flag, and a regex that does not compile**
   \`click #add\`
   _Prove:_ the summary counts it — \`text #summary ~ /done/I\`
   _Fail if:_ an error shows — \`text #error ~ /(/\`

3. **A flag written twice**
   \`click #add\`
   _Prove:_ the summary counts it — \`text #summary ~ /done/ii\`
`);
  const warns = (step: number): string[] => page.filter((f) => f.step === step && f.severity === 'warn').map((f) => f.message);
  assert.deepEqual(warns(1), []);
  assert.equal(warns(2).length, 2, warns(2).join('\n'));
  assert.equal(warns(2)[0], notRegex('text #summary ~ /done/I', '/done/I'));
  notCompiled(warns(2)[1], 'text #error ~ /(/', failsStep);
  assert.equal(warns(3).length, 1, warns(3).join('\n'));
  notCompiled(warns(3)[0], 'text #summary ~ /done/ii', failsStep);

  const terminal = messagesFor(`# Demo: X\n\n**Terminal:**\n\n## Steps\n\n1. **A wait and a row**\n   \`run ls\`\n   \`waitForScreen /^ready$/mm\`\n   _Prove:_ the path shows — \`row 1 ~ /usr/bin\`\n   _Fail if:_ an error shows — \`screen ~ /^error/im\`\n`)
    .filter((f) => f.step === 1)
    .map((f) => f.message);
  assert.equal(terminal.length, 2, terminal.join('\n'));
  notCompiled(terminal[0], 'waitForScreen /^ready$/mm', 'it never matches.');
  assert.equal(terminal[1], notRegex('row 1 ~ /usr/bin', '/usr/bin'));
});

test('looksLikeAssertion knows both surfaces', () => {
  assert.equal(looksLikeAssertion('screen x'), true);
  assert.equal(looksLikeAssertion('exit 0'), true);
  assert.equal(looksLikeAssertion('Visible #x'), true);
  assert.equal(looksLikeAssertion('Focused #x'), true);
  assert.equal(looksLikeAssertion('#board'), false);
});

// ── A page script's device ──
//
// A device must be one the registry describes, and a size must be one, wherever it is
// written: on the `**Device:**` line, where the parser refuses a malformed size, or in a
// `resize` step, which the parser drops for the linter to report.

/** ADAPTED_SCRIPT with a `**Device:**` line under its start. */
const onDevice = (device: string): string => ADAPTED_SCRIPT.replace('**Start:** `/?seed=board`', `**Start:** \`/?seed=board\`\n**Device:** ${device}`);

test('a device the registry describes, in any letter case, or a size, lints clean', () => {
  for (const device of ['iPhone 15', 'ipad   mini', '375x812']) {
    assert.deepEqual(
      messagesFor(onDevice(device)).filter((f) => f.severity !== 'info'),
      [],
      device,
    );
  }
});

test('a device the registry does not describe is an ERROR naming the nearest it does', () => {
  const errors = messagesFor(onDevice('Pixel 8')).filter((f) => f.severity === 'error');
  assert.deepEqual(errors, [
    { severity: 'error', step: null, message: '**Device:** "Pixel 8" is not a device Playwright describes; the nearest it describes are "Pixel 7", "iPhone 15", "iPad Mini" — the capture would refuse the script.' },
  ]);
});

test('a malformed size on the **Device:** line is refused as the parser refuses it', () => {
  assert.throws(() => parseDemoScript(onDevice('375x')), /\*\*Device:\*\* takes a device Playwright names/);
});

test('a resize whose size does not parse is an ERROR; a bare resize and a well-formed one are not', () => {
  const md = `# Demo: X

**Start:** \`/?seed=board\`

## Steps

1. **A resize with a typo**
   \`resize 1280x80O\`
   \`resize 99999x800\`
   _Prove:_ the board shows — \`visible #board\`

2. **A resize that names a size, and prose that cites the verb**
   \`resize 1280x800\`
   The \`resize\` handler re-lays the board out.
   _Prove:_ the board shows — \`visible #board\`
`;
  const findings = messagesFor(md).filter((f) => f.step !== null);
  const form = '<width>x<height>, each side from 200 to 3840 CSS pixels';
  assert.deepEqual(
    findings.filter((f) => f.severity === 'error'),
    ['resize 1280x80O', 'resize 99999x800'].map((code, i) => ({ severity: 'error', step: 1, line: 8 + i, message: `\`${code}\` does not name a size, ${form} — it is IGNORED at capture time, and the steps after it run at the size before it.` })),
  );
  assert.deepEqual(findings.filter((f) => f.step === 2), [{ severity: 'warn', step: 2, line: 14, message: `\`resize\` has malformed arguments: it needs a size, ${form} — it is IGNORED at capture time.` }]);
});

test('a terminal script that names a device is warned that its captures ignore it', () => {
  const warns = messagesFor(TERMINAL_SCRIPT.replace('**Terminal:** 80x24', '**Terminal:** 80x24\n**Device:** Nokia 3310')).filter((f) => f.severity !== 'info');
  assert.deepEqual(warns, [
    { severity: 'warn', step: null, message: "**Device:** is ignored — a terminal script is filmed in the engine's own frame, and its size is its **Terminal:** columns and rows." },
  ]);
});

test("an iOS app script: a page directive or assertion it does not read is named as a page's, a terminal's as a terminal's, and its **Start:** and **Device:** are ignored", () => {
  const findings = messagesFor(`# Demo: X

**Platform:** iOS
**Start:** \`/\`
**Device:** iPhone 15

## Steps

1. **Page directives an app does not take**
   \`click add\`
   \`goto /board\`
   _Prove:_ the title reads — \`eval document.title\`

2. **A terminal's**
   \`run ls\`
   _Prove:_ the shell exited — \`exit == 0\`
`);
  const step = (n: number): string[] => findings.filter((f) => f.step === n).map((f) => f.message);
  assert.ok(step(1).some((m) => /`goto \/board` is a page directive in an iOS app script — it is IGNORED at capture time \(verbs: wait, waitFor, waitForText, click, type, scroll, press\)/.test(m)));
  assert.ok(step(1).some((m) => /carries `eval document.title`, a page assertion in an iOS app script — the step is NOT checked. Assertions are visible\/hidden\/count\/text/.test(m)));
  assert.ok(!step(1).some((m) => /`click add`/.test(m)), 'click is an action of an iOS app script');
  assert.ok(step(2).some((m) => /`run ls` is a terminal directive in an iOS app script/.test(m)));
  assert.ok(step(2).some((m) => /carries `exit == 0`, a terminal assertion in an iOS app script/.test(m)));
  const script = findings.filter((f) => f.step === null).map((f) => f.message);
  assert.ok(script.some((m) => /\*\*Start:\*\* `\/` is ignored — an iOS app script drives the app its caller names/.test(m)));
  assert.ok(script.some((m) => /\*\*Device:\*\* is ignored — an iOS app script runs on the simulator its caller names/.test(m)));
  assert.ok(!script.some((m) => /not a device Playwright describes/.test(m)), "an iOS app script's device is not looked up");
});

test('an iOS app script whose steps perform no action is warned that it shows the app as it was given', () => {
  const findings = messagesFor(`# Demo: X\n\n**Platform:** iOS\n\n## Steps\n\n1. **The board shows**\n   _Prove:_ the board — \`visible board\`\n`);
  assert.ok(findings.some((f) => f.step === null && /no step performs an action — the capture shows the app as it was given/.test(f.message)));
  assert.ok(!findings.some((f) => /prose only/.test(f.message)));
});

test("a press in an iOS app script is warned of each key the app has none of, which a capture skips the press for, and a page script's is not", () => {
  const steps = (platform: string) => `# Demo: X\n\n${platform}\n\n## Steps\n\n1. **Keys**\n   \`press Enter Tab Backspace Space "hello"\`\n   _Prove:_ the board — \`visible board\`\n\n2. **More keys**\n   \`press "a" Escape Shift+Tab\`\n   _Prove:_ the board — \`visible board\`\n`;
  const ios = messagesFor(steps('**Platform:** iOS')).filter((f) => /presses/.test(f.message));
  assert.deepEqual(
    ios.map((f) => [f.severity, f.step, f.message]),
    [['warn', 2, '`press "a" Escape Shift+Tab` presses Escape, Shift+Tab, which an iOS app has no key for — the capture SKIPS the whole press. An iOS app takes Enter, Tab, Backspace, Space or a "quoted string".']],
  );
  assert.deepEqual(messagesFor(steps('**Start:** `/`')).filter((f) => /presses/.test(f.message)), []);
});

test('a directive or assertion in a code block is warned of at its line, a block of other code is not, and an unclosed block is an ERROR', () => {
  const md = [
    '# Demo: X', // 1
    '**Start:** `/?seed=board`', // 2
    '## Steps', // 3
    '1. **Add a task**', // 4
    '   `click #add`', // 5
    '   ```md', // 6
    '   Then `goto /admin`.', // 7
    '   `type #x hello`', // 8
    '   ```', // 9
    '   ```bash', // 10
    '   npm run dev', // 11
    '   ```', // 12
    '   _Prove:_ it shows — `visible #board`', // 13
    '2. **Show the list**', // 14
    '   ~~~', // 15
    '   count .task >= 1', // 16
    '   ~~~', // 17
    '   ```', // 18
    '   `click #b`', // 19
  ].join('\n');
  const findings = messagesFor(md).filter((f) => f.step !== null && /code block/.test(f.message));
  assert.deepEqual(findings, [
    { severity: 'warn', step: 1, line: 7, message: '`goto /admin` is in the code block that opens on line 6, and nothing in a code block runs — it is NOT run at capture time. To run it, write it as a code span on a line of the step, outside the block.' },
    { severity: 'warn', step: 2, line: 16, message: '`count .task >= 1` is in the code block that opens on line 15, and nothing in a code block runs — it is NOT run at capture time. To run it, write it as a code span on a line of the step, outside the block.' },
    { severity: 'warn', step: 2, line: 19, message: '`click #b` is in the code block that opens on line 18, and nothing in a code block runs — it is NOT run at capture time. To run it, write it as a code span on a line of the step, outside the block.' },
    { severity: 'error', step: 2, line: 18, message: 'the code block that opens on this line is never closed — every line after it is code, so no directive, assertion or step after it runs. Close it with a line of the fence that opened it.' },
  ]);
  const inScrutiny = messagesFor(`${ADAPTED_SCRIPT}\n## Scrutiny\n\n\`\`\`\n- a bullet\n`).filter((f) => f.severity === 'error');
  assert.deepEqual(inScrutiny.map((f) => [f.step, f.line]), [[null, ADAPTED_SCRIPT.split('\n').length + 3]]);
});

test('a code block is warned of for a directive its line writes bare, with code spans in it, or inside the quote the block sits in', () => {
  const page = ['# Demo: X', '**Start:** `/`', '## Steps', '1. **Quoted**', '   > ```', '   > click #example', '   > ```'].join('\n');
  assert.deepEqual(
    messagesFor(page).filter((f) => /code block/.test(f.message)).map((f) => [f.step, f.line, f.message.split(' is in ')[0]]),
    [[1, 6, '`click #example`']],
  );
  const terminal = ['# Demo: X', '**Terminal:**', '## Steps', '1. **Shell**', '   ```bash', '   run echo `pwd`', '   ```'].join('\n');
  assert.deepEqual(
    messagesFor(terminal).filter((f) => /code block/.test(f.message)).map((f) => [f.step, f.line, f.message.split(' is in ')[0]]),
    [[1, 6, '`run echo `pwd``']],
  );
});

test('a directive that lacks what its verb acts on is warned of at its line', () => {
  const md = `# Demo: X\n\n**Start:** \`/?seed=board\`\n\n## Steps\n\n1. **Add a task**\n   \`click #add\`\n   The word \`click\` alone is prose, and \`wait\` is a pause.\n   _Prove:_ it shows — \`visible #board\`\n`;
  assert.deepEqual(
    messagesFor(md).filter((f) => f.step === 1),
    [
      { severity: 'warn', step: 1, line: 9, message: '`click` has malformed arguments: it needs the element it clicks — it is IGNORED at capture time.' },
      { severity: 'warn', step: 1, line: 9, message: '`wait` has malformed arguments: it needs a number of milliseconds — it is IGNORED at capture time.' },
    ],
  );
});

test('sprintshow lint names the step and the line of a finding about one', async () => {
  const { dir, cleanup } = scratchDir();
  try {
    writeFiles(dir, { 'demo.md': ADAPTED_SCRIPT.replace('   `waitFor #board`\n', '   `waitFor #board`\n   ```\n   `goto /admin`\n   ```\n') });
    const r = await runCli(['lint', 'demo.md'], { cwd: dir });
    assert.equal(r.code, 0, `${r.stdout}${r.stderr}`);
    assert.match(r.stdout, /^⚠ step 1, line 10: `goto \/admin` is in the code block that opens on line 9/m);
  } finally {
    cleanup();
  }
});
