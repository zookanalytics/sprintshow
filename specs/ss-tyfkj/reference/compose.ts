// A one-off prototype for the showcase design in ../design.md: it turns a showcase request
// into the files sprintshow's existing proof capture renders, so the reference showcase is
// made with today's engine. It is not part of the package and not a reusable reader of any
// tool's results. It reads Attest's run-report.json only as far as the reference needs.
//
// It writes, into the output directory:
//   site/        one page per scene, and a copy of each picture a scene shows
//   showcase.md  a page script that visits each scene, for `sprintshow run --mode proof`
//   account.json what each scene shows, and where each item came from
//
// Outcomes, check sentences and recorded values come from each run's own report. The
// request names what to show, and a request that names a scenario, step, check or picture
// the run does not hold is refused, as is a compare whose two sides name different
// scenarios or steps.
//
// Past the reference's request, it checks less than a reader of runs would:
//   - The whole run's table lists only its first run's scenarios, so a scenario that only
//     a later run holds has no row, though that run's count in the table's heading
//     includes it.
//   - A run's recorded commit is held against the revision the request states only when a
//     compare or an evidence scene shows that run.
//   - A compare side is checked only by the revision the request states for it, so a
//     broken copy that the request states at that side's revision is not refused.
//
// A proof capture shows each frame for 3.5 s, or as long as its narration. With --hold, it
// sets the seconds each frame of a kept capture's manifest.json shows from the request's
// `hold` values, so that `sprintshow assemble` gives a dense scene time to be read.
//
// Usage: node compose.ts <request.json> <output-dir>
//        node compose.ts --hold <request.json> <captures-dir>
// README.md beside this file gives the commands that render the output.

import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';

type Box = [number, number, number, number];
type Side = 'base' | 'proposed';
type Role = 'deliberately-broken-copy' | 'repeat' | 'superseded-attempt';

interface Revision { revision: string; label: string }
interface RunEvidence { kind: 'validation-run'; tool: 'attest'; run: string; revision: Side | null; role?: Role; note?: string }
interface Absent { kind: string; note: string }
interface Pick { from: string; scenario: string; steps: string[]; picture?: string; crop?: Box; zoom?: number; callout?: Box; recorded?: string[]; note?: string }
type Scene = { caption: string; hold?: number } & (
  | { change: true }
  | { compare: { base: Pick; proposed: Pick } }
  | { evidence: Pick[] }
  | { results: { runs: string[]; repeats?: string[]; excluded?: string[] } }
);
interface Request {
  showcase: 1;
  label: string;
  change: { title: string; summary: string[]; why: string; base: Revision; proposed: Revision };
  evidence: Record<string, RunEvidence>;
  absent?: Absent[];
  story: Scene[];
  limits: string[];
  hold?: { cover?: number; limits?: number };
}

interface Check { check: string; outcome: string; actual: unknown }
interface Operation { checks?: Check[]; body?: Record<string, unknown> | null; envelope?: { data?: Record<string, unknown> }; evidence?: { path: string; label: string }[] }
interface Step { stepText: string; phase: string; status: string; operations?: Operation[] }
interface Scenario { scenarioInstanceId: string; report: { scenario: string; rule: string; outcome: string; sessions: { persona: string }[]; steps: Step[] } }
interface Run { id: string; dir: string; tool: string; outcome: string; createdAt: string; recordedCommit: string | null; corpus: string; scenarios: Scenario[] }

const fail = (message: string): never => {
  throw new Error(message);
};

function readRun(dir: string): Run {
  const report = JSON.parse(readFileSync(path.join(dir, 'run-report.json'), 'utf8'));
  const admission = JSON.parse(readFileSync(path.join(dir, 'run-admission.json'), 'utf8'));
  return {
    id: report.runId,
    dir,
    tool: `Attest ${report.engine.version}`,
    outcome: report.finalizeStatus,
    createdAt: report.createdAt,
    recordedCommit: admission.git?.commitSha ?? null,
    corpus: report.engine.corpusHash,
    scenarios: report.scenarios,
  };
}

const counts = (run: Run): Record<string, number> =>
  run.scenarios.reduce<Record<string, number>>((n, s) => ({ ...n, [s.report.outcome]: (n[s.report.outcome] ?? 0) + 1 }), {});

const outcomeLine = (run: Run): string => `${run.outcome}, ${counts(run).passed ?? 0} of ${run.scenarios.length} scenarios passed`;
const runSummary = (run: Run): string => `run ${outcomeLine(run)}`;

function scenarioOf(run: Run, name: string): Scenario {
  return run.scenarios.find((s) => s.report.scenario === name) ?? fail(`run ${run.id} has no scenario "${name}"`);
}

function stepOf(run: Run, scenario: Scenario, text: string): Step {
  return scenario.report.steps.find((s) => s.stepText === text) ?? fail(`run ${run.id}, scenario "${scenario.report.scenario}", has no step "${text}"`);
}

function recordedValue(run: Run, step: Step, key: string): unknown {
  for (const op of step.operations ?? []) {
    if (op.body && key in op.body) return op.body[key];
    if (op.envelope?.data && key in op.envelope.data) return op.envelope.data[key];
  }
  return fail(`run ${run.id}, step "${step.stepText}", recorded no value "${key}"`);
}

const esc = (s: string): string => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const short = (sha: string): string => sha.slice(0, 7);

const CSS = `
* { box-sizing: border-box; margin: 0; padding: 0; }
html, body { width: 1280px; height: 900px; background: #0f1115; color: #e7e9ee; font: 17px/1.45 ui-sans-serif, system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif; overflow: hidden; }
main { position: absolute; inset: 0 0 76px 0; padding: 26px 40px 0; display: flex; flex-direction: column; gap: 14px; }
header { display: flex; justify-content: space-between; align-items: center; color: #9aa3b2; font-size: 13px; letter-spacing: .08em; text-transform: uppercase; }
header .revs { letter-spacing: normal; text-transform: none; font-size: 14px; }
code, .mono { font-family: ui-monospace, 'SF Mono', Menlo, monospace; font-size: .92em; }
h1 { font-size: 34px; line-height: 1.2; font-weight: 700; }
ul.summary { list-style: none; display: flex; flex-direction: column; gap: 8px; font-size: 21px; }
ul.summary li::before { content: '•'; color: #6ad08a; margin-right: 10px; }
.why { font-size: 18px; color: #c9ced8; max-width: 1120px; }
.sides { display: grid; grid-template-columns: 1fr 1fr; gap: 16px; }
.side { border: 1px solid #2a2f3a; border-radius: 10px; padding: 12px 16px; background: #151821; }
.side b { display: block; font-size: 13px; letter-spacing: .08em; color: #9aa3b2; }
.sources { display: flex; flex-direction: column; gap: 6px; font-size: 16px; color: #c9ced8; }
.sources .row { display: flex; gap: 10px; align-items: baseline; }
.tag { display: inline-block; border-radius: 6px; padding: 1px 8px; font-size: 12px; font-weight: 700; letter-spacing: .05em; text-transform: uppercase; white-space: nowrap; }
.tag.base { background: #2b3550; color: #b9c8f5; }
.tag.proposed { background: #24453a; color: #a9e9c5; }
.tag.broken { background: repeating-linear-gradient(45deg, #5a2320, #5a2320 6px, #3d1a18 6px, #3d1a18 12px); color: #ffd2cc; }
.tag.passed { background: #1f4d33; color: #8ff0b4; }
.tag.failed { background: #5a2320; color: #ffb4aa; }
.tag.skipped { background: #333845; color: #c3c9d4; }
.tag.absent { background: transparent; color: #c3c9d4; border: 1px dashed #6b7384; }
.panel { border: 1px solid #2a2f3a; border-radius: 10px; background: #151821; overflow: hidden; }
.panel.broken { border: 2px solid #b8473f; }
.panel .bar { display: flex; gap: 10px; align-items: center; padding: 8px 14px; font-size: 14px; border-bottom: 1px solid #2a2f3a; }
.panel .bar .what { color: #9aa3b2; }
.panel .bar .run { margin-left: auto; color: #9aa3b2; font-size: 13px; }
.shot { position: relative; overflow: hidden; background: #fff; }
.shot img { display: block; object-fit: none; }
.callout { position: absolute; border: 4px solid #f5b83d; border-radius: 8px; }
.origin { color: #8b93a3; font-size: 13px; padding: 6px 14px 8px; }
.checks { list-style: none; display: flex; flex-direction: column; gap: 6px; padding: 10px 14px; font-size: 16px; }
.checks li { display: flex; gap: 10px; align-items: baseline; }
.checks .stepline { color: #9aa3b2; font-size: 13px; margin-top: 4px; }
.recorded { padding: 0 14px 10px; font-size: 15px; color: #c9ced8; }
.recorded code { color: #e7e9ee; }
.grid2 { display: grid; grid-template-columns: 1fr 1fr; gap: 16px; }
.evi1 { display: grid; grid-template-columns: auto 1fr; gap: 16px; align-items: start; }
table { border-collapse: collapse; width: 100%; font-size: 16px; }
th, td { text-align: left; padding: 8px 10px; border-bottom: 1px solid #2a2f3a; vertical-align: top; }
th { color: #9aa3b2; font-weight: 600; font-size: 13px; letter-spacing: .04em; }
td .why-failed { display: block; color: #ffb4aa; font-size: 13px; margin-top: 3px; }
.notes { display: flex; flex-direction: column; gap: 6px; color: #c9ced8; font-size: 15.5px; }
`;

function page(label: string, revs: string, body: string): string {
  return `<!doctype html><html><head><meta charset="utf-8"><title>${esc(label)}</title><style>${CSS}</style></head><body><main><header><span>${esc(label)}</span><span class="revs">${revs}</span></header>${body}</main></body></html>\n`;
}

function sideTag(req: Request, ev: RunEvidence): string {
  if (ev.role === 'deliberately-broken-copy') return `<span class="tag broken">Deliberately broken copy</span>`;
  if (!ev.revision) return `<span class="tag absent">No revision</span>`;
  const rev = req.change[ev.revision];
  return `<span class="tag ${ev.revision}">${ev.revision === 'base' ? 'Before' : 'After'} · ${ev.revision} <span class="mono">${esc(short(rev.revision))}</span></span>`;
}

// On screen, a result the run's results do not hold reads "no result", since "absent"
// beside a claim reads as the claim's content.
function statusTag(status: string): string {
  return `<span class="tag ${esc(status)}">${status === 'absent' ? 'no result' : esc(status)}</span>`;
}

interface Resolved { pick: Pick; ev: RunEvidence; run: Run; scenario: Scenario; steps: Step[]; picture: string | null }

function resolve(req: Request, runs: Map<string, Run>, pick: Pick, site: string): Resolved {
  const ev = req.evidence[pick.from] ?? fail(`no evidence "${pick.from}" in the request`);
  const run = runs.get(pick.from) as Run;
  const scenario = scenarioOf(run, pick.scenario);
  const steps = pick.steps.map((t) => stepOf(run, scenario, t));
  let picture: string | null = null;
  if (pick.picture) {
    const persona = scenario.report.sessions[0]?.persona ?? fail(`scenario "${pick.scenario}" names no persona`);
    const src = path.join(run.dir, 'scenarios', scenario.scenarioInstanceId, persona, pick.picture);
    if (!existsSync(src)) fail(`run ${run.id} kept no picture ${pick.picture} for "${pick.scenario}"`);
    const recordedFor = steps.some((s) => (s.operations ?? []).some((o) => (o.evidence ?? []).some((e) => e.path === pick.picture)));
    if (!recordedFor) fail(`picture ${pick.picture} is not the evidence of the named steps in run ${run.id}`);
    picture = `img/${pick.from}-${scenario.scenarioInstanceId.slice(-12)}-${path.basename(pick.picture)}`;
    mkdirSync(path.join(site, 'img'), { recursive: true });
    copyFileSync(src, path.join(site, picture));
  }
  return { pick, ev, run, scenario, steps, picture };
}

function shot(r: Resolved, fallbackWidth: number): string {
  if (!r.picture) return '';
  const [x, y, w, h] = r.pick.crop ?? [0, 0, fallbackWidth, 700];
  const zoom = r.pick.zoom ?? 1;
  const callout = r.pick.callout ? `<div class="callout" style="left:${r.pick.callout[0] - x}px;top:${r.pick.callout[1] - y}px;width:${r.pick.callout[2]}px;height:${r.pick.callout[3]}px"></div>` : '';
  return `<div class="shot" style="width:${w}px;height:${h}px;zoom:${zoom}"><img src="${r.picture}" style="width:${w}px;height:${h}px;object-position:-${x}px -${y}px" alt="">${callout}</div>`;
}

function origin(r: Resolved): string {
  return `<div class="origin">Recorded by ${esc(r.run.tool)}, run <span class="mono">${esc(r.run.id)}</span> · scenario “${esc(r.scenario.report.scenario)}” · ${r.pick.picture ? `picture <span class="mono">${esc(r.pick.picture)}</span>` : 'no picture'}</div>`;
}

function checks(r: Resolved): string {
  const items = r.steps.map((s) => {
    const cs = (s.operations ?? []).flatMap((o) => o.checks ?? []);
    const lines = cs.map((c) => `<li>${statusTag(c.outcome)}<span>${esc(c.check)}</span></li>`).join('');
    const failedBefore = r.scenario.report.steps.slice(0, r.scenario.report.steps.indexOf(s)).find((x) => x.status === 'failed');
    const none = s.status === 'skipped' ? `<li>${statusTag('skipped')}<span>not run${failedBefore ? `: “${esc(failedBefore.stepText)}” failed before it` : ''}</span></li>` : '';
    return `<li class="stepline">${esc(s.phase)} · ${esc(s.stepText)} — step ${esc(s.status)}</li>${lines}${none}`;
  });
  return `<ul class="checks">${items.join('')}</ul>`;
}

function recorded(r: Resolved): string {
  if (!r.pick.recorded?.length) return '';
  const values = r.pick.recorded.map((k) => {
    const step = r.steps.find((s) => (s.operations ?? []).some((o) => (o.body && k in o.body) || (o.envelope?.data && k in o.envelope.data))) ?? r.steps[0];
    return `<code>${esc(k)}</code> = <code>${esc(String(recordedValue(r.run, step, k)))}</code>`;
  });
  return `<div class="recorded">What the check read: ${values.join(' · ')}</div>`;
}

function pickNote(r: Resolved): string {
  return r.pick.note ? `<div class="recorded" style="color:#f5c97a">${esc(r.pick.note)}</div>` : '';
}

function panel(req: Request, r: Resolved, what: string, body: string): string {
  const broken = r.ev.role === 'deliberately-broken-copy';
  const sub = broken && r.ev.note ? `<div class="recorded" style="padding-top:8px;color:#ffd2cc">${esc(r.ev.note)}</div>` : '';
  return `<div class="panel${broken ? ' broken' : ''}"><div class="bar">${sideTag(req, r.ev)}<span class="what">${esc(what)}</span><span class="run">${esc(runSummary(r.run))}</span></div>${sub}${body}${origin(r)}</div>`;
}

function revisionsHeader(req: Request): string {
  return `base <span class="mono">${esc(short(req.change.base.revision))}</span> → proposed <span class="mono">${esc(short(req.change.proposed.revision))}</span>`;
}

function revisionNote(req: Request, ev: RunEvidence, run: Run): string {
  if (run.recordedCommit) {
    const stated = ev.revision ? req.change[ev.revision].revision : null;
    if (stated && !run.recordedCommit.startsWith(stated) && !stated.startsWith(run.recordedCommit)) fail(`run ${run.id} recorded commit ${run.recordedCommit}, not the ${ev.revision} revision ${stated}`);
    return 'revision recorded by the run';
  }
  return 'the run recorded no commit; the request states its revision';
}

function hold(requestPath: string, capturesDir: string): void {
  const req = JSON.parse(readFileSync(requestPath, 'utf8')) as Request;
  const manifestPath = path.join(capturesDir, 'manifest.json');
  const manifest = JSON.parse(readFileSync(manifestPath, 'utf8')) as { frames: { file: string; duration: number }[] };
  for (const frame of manifest.frames) {
    const n = Number(frame.file.slice(0, 2));
    const seconds = frame.file.startsWith('00-') ? req.hold?.cover : frame.file.startsWith('99-') ? req.hold?.limits : req.story[n - 1]?.hold;
    if (seconds) frame.duration = seconds;
  }
  writeFileSync(manifestPath, JSON.stringify(manifest, null, 2) + '\n');
  console.log(`set ${manifest.frames.map((f) => `${f.file.slice(0, 2)}=${f.duration}s`).join(' ')} in ${manifestPath}`);
}

function main(): void {
  if (process.argv[2] === '--hold') return hold(process.argv[3] ?? fail('usage: node compose.ts --hold <request.json> <captures-dir>'), process.argv[4] ?? fail('usage: node compose.ts --hold <request.json> <captures-dir>'));
  const [requestPath, outDir] = process.argv.slice(2);
  if (!requestPath || !outDir) fail('usage: node compose.ts <request.json> <output-dir>');
  const req = JSON.parse(readFileSync(requestPath, 'utf8')) as Request;
  if (req.showcase !== 1) fail('the request is not a showcase request of version 1');
  const base = path.dirname(path.resolve(requestPath));
  const site = path.join(outDir, 'site');
  mkdirSync(site, { recursive: true });

  const runs = new Map<string, Run>();
  for (const [id, ev] of Object.entries(req.evidence)) {
    if (ev.kind !== 'validation-run' || ev.tool !== 'attest') fail(`evidence "${id}": this prototype reads only completed Attest runs`);
    runs.set(id, readRun(path.resolve(base, ev.run)));
  }

  const account: Record<string, unknown>[] = [];
  const files: string[] = [];
  req.story.forEach((scene, i) => {
    const n = String(i + 1).padStart(2, '0');
    const file = `${n}.html`;
    let html = '';
    const items: Record<string, unknown>[] = [];
    const note = (r: Resolved): void => {
      items.push({
        evidence: r.pick.from,
        role: r.ev.role ?? (r.ev.revision ? `${r.ev.revision} revision` : null),
        revision: r.ev.revision ? req.change[r.ev.revision].revision : null,
        revisionKnownFrom: revisionNote(req, r.ev, r.run),
        tool: r.run.tool,
        run: r.run.id,
        runOutcome: r.run.outcome,
        runCounts: counts(r.run),
        scenario: r.scenario.report.scenario,
        scenarioOutcome: r.scenario.report.outcome,
        steps: r.steps.map((s) => ({ text: s.stepText, status: s.status, checks: (s.operations ?? []).flatMap((o) => o.checks ?? []).map((c) => ({ check: c.check, outcome: c.outcome })) })),
        picture: r.pick.picture ?? null,
        pictureLabel: r.pick.picture ? r.steps.flatMap((s) => (s.operations ?? []).flatMap((o) => o.evidence ?? [])).find((e) => e.path === r.pick.picture)?.label ?? null : null,
        fullResults: path.join(r.run.dir, 'report', 'index.html'),
      });
    };

    if ('change' in scene) {
      const shown = Object.entries(req.evidence).filter(([, ev]) => ev.role !== 'repeat' && ev.role !== 'superseded-attempt');
      const sources = shown.map(([id, ev]) => {
        const run = runs.get(id) as Run;
        return `<div class="row">${sideTag(req, ev)}<span>${esc(run.tool)} run that ${esc(outcomeLine(run))}${ev.note ? `, ${esc(ev.note)}` : ''}</span></div>`;
      });
      const absent = (req.absent ?? []).map((a) => `<div class="row"><span class="tag absent">Absent</span><span>${esc(a.note)}</span></div>`);
      html = page('What changed', revisionsHeader(req), `<h1>${esc(req.change.title)}</h1><ul class="summary">${req.change.summary.map((s) => `<li>${esc(s)}</li>`).join('')}</ul><p class="why"><b>Why it matters.</b> ${esc(req.change.why)}</p><div class="sides"><div class="side"><b>BEFORE · BASE <span class="mono">${esc(short(req.change.base.revision))}</span></b>${esc(req.change.base.label)}</div><div class="side"><b>AFTER · PROPOSED <span class="mono">${esc(short(req.change.proposed.revision))}</span></b>${esc(req.change.proposed.label)}</div></div><div class="sources"><b style="color:#9aa3b2;font-size:13px;letter-spacing:.08em">SHOWN FROM</b>${sources.join('')}${absent.join('')}</div>`);
    } else if ('compare' in scene) {
      const { base: before, proposed: after } = scene.compare;
      if (before.scenario !== after.scenario || JSON.stringify(before.steps) !== JSON.stringify(after.steps)) fail(`scene ${n}: the two sides name different scenarios or steps, so they do not show the same check`);
      const resolved = (['base', 'proposed'] as const).map((side) => {
        const r = resolve(req, runs, scene.compare[side], site);
        if (r.ev.revision !== side) fail(`scene ${n}: the ${side} side shows evidence of ${r.ev.revision ?? 'no revision'}`);
        note(r);
        return r;
      });
      if (resolved[0].run.corpus !== resolved[1].run.corpus) fail(`scene ${n}: the two sides ran different scenario definitions (${resolved[0].run.corpus}, ${resolved[1].run.corpus})`);
      const sides = resolved.map((r) => panel(req, r, r.steps.map((s) => `“${s.stepText}”`).join(', '), `<div style="padding:6px 14px;font-size:14px">step ${r.steps.map((s) => statusTag(s.status)).join(' ')} <span style="color:#9aa3b2">as the run recorded it</span></div>${shot(r, 1288)}`));
      const checkNames = [...new Set(resolved.flatMap((r) => r.steps.flatMap((s) => (s.operations ?? []).flatMap((o) => o.checks ?? []).map((c) => c.check))))];
      const rows = checkNames.map((name) => {
        const cells = resolved.map((r) => {
          const c = r.steps.flatMap((s) => (s.operations ?? []).flatMap((o) => o.checks ?? [])).find((ch) => ch.check === name);
          return `${r.ev.revision}: ${statusTag(c?.outcome ?? 'absent')}`;
        });
        return `<div class="row"><span>“${esc(name)}”</span> ${cells.join(' ')}</div>`;
      });
      html = page('Before and after: the same scenario and step, one run at each revision', revisionsHeader(req), `${sides.join('')}<div class="sources"><b style="color:#9aa3b2;font-size:13px;letter-spacing:.08em">WHAT THE RUN CHECKED AT THIS STEP</b>${rows.join('')}</div>`);
    } else if ('evidence' in scene) {
      const rs = scene.evidence.map((p) => resolve(req, runs, p, site));
      rs.forEach(note);
      const blocks = rs.map((r) => panel(req, r, r.ev.role === 'deliberately-broken-copy' ? 'made to test this check, not the proposed change' : `“${r.scenario.report.scenario}”`, rs.length === 1 ? `<div class="evi1"><div>${shot(r, 1288)}</div><div>${checks(r)}${recorded(r)}${pickNote(r)}</div></div>` : `${shot(r, 1288)}${checks(r)}${recorded(r)}${pickNote(r)}`));
      html = page(rs.length === 1 ? 'What the run recorded' : 'What the check read', revisionsHeader(req), rs.length === 1 ? blocks[0] : `<div class="grid2">${blocks.join('')}</div>`);
    } else {
      const ids = scene.results.runs;
      const cols = ids.map((id) => ({ id, ev: req.evidence[id] ?? fail(`no evidence "${id}"`), run: runs.get(id) as Run }));
      const names = cols[0].run.scenarios.map((s) => s.report.scenario);
      const head = `<tr><th>Scenario</th>${cols.map((c) => `<th>${sideTag(req, c.ev)}<br><span class="mono">${esc(c.run.id)}</span> · ${esc(runSummary(c.run))}</th>`).join('')}</tr>`;
      const rows = names.map((name) => {
        const cells = cols.map((c) => {
          const s = scenarioOf(c.run, name);
          const firstFailed = s.report.steps.find((st) => st.status === 'failed');
          const check = firstFailed ? (firstFailed.operations ?? []).flatMap((o) => o.checks ?? []).find((ch) => ch.outcome === 'failed') : undefined;
          return `<td>${statusTag(s.report.outcome)}${firstFailed ? `<span class="why-failed">at “${esc(firstFailed.stepText)}”: ${esc(check?.check ?? 'a step failed')}</span>` : ''}</td>`;
        });
        return `<tr><td>${esc(name)}</td>${cells.join('')}</tr>`;
      });
      const repeats = (scene.results.repeats ?? []).map((id) => ({ id, ev: req.evidence[id] ?? fail(`no evidence "${id}"`), run: runs.get(id) as Run }));
      const notes: string[] = [];
      for (const revision of new Set(repeats.map((r) => r.ev.revision))) {
        const at = repeats.filter((r) => r.ev.revision === revision);
        const tallies = [...new Set(at.map((r) => outcomeLine(r.run)))];
        const each = tallies.length > 1 ? tallies.join('; ') : at.length > 1 ? `each ${tallies[0]}` : tallies[0];
        notes.push(`Repeated ${revision ? `at the ${revision} revision` : 'with no stated revision'}: ${at.length} more run${at.length > 1 ? 's' : ''}, ${each}.`);
      }
      for (const id of scene.results.excluded ?? []) {
        const ev = req.evidence[id] ?? fail(`no evidence "${id}"`);
        const run = runs.get(id) as Run;
        notes.push(`Not shown as a before: run ${run.id}, at the ${ev.revision ?? 'no'} revision, ${runSummary(run)}. ${ev.note ?? ''}`);
      }
      html = page('The whole run, so the highlights keep their meaning', revisionsHeader(req), `<table>${head}${rows.join('')}</table><div class="notes">${notes.map((t) => `<div>${esc(t)}</div>`).join('')}</div>`);
      for (const c of cols) items.push({ evidence: c.id, run: c.run.id, runOutcome: c.run.outcome, runCounts: counts(c.run), scenarios: c.run.scenarios.map((s) => ({ scenario: s.report.scenario, outcome: s.report.outcome })), fullResults: path.join(c.run.dir, 'report', 'index.html') });
      for (const r of repeats) items.push({ evidence: r.id, run: r.run.id, runOutcome: r.run.outcome, runCounts: counts(r.run), fullResults: path.join(r.run.dir, 'report', 'index.html') });
    }
    writeFileSync(path.join(site, file), html);
    files.push(file);
    account.push({ scene: i + 1, caption: scene.caption, page: `site/${file}`, items });
  });

  const steps = req.story.map((scene, i) => `${i + 1}. **${scene.caption}**\n   \`goto /${files[i]}\`\n   _Prove:_ every picture on the scene loaded — \`eval [...document.images].every((img) => img.complete && img.naturalWidth > 0)\`\n`);
  const script = `# Demo: ${req.change.title}\n\n**Start:** \`/${files[0]}\`\n\n${req.label}\n\n## Steps\n\n${steps.join('\n')}\n## Scrutiny\n\n${req.limits.map((l) => `- ${l}`).join('\n')}\n`;
  writeFileSync(path.join(outDir, 'showcase.md'), script);

  const excluded = Object.entries(req.evidence).filter(([, ev]) => ev.role === 'superseded-attempt').map(([id, ev]) => ({ evidence: id, run: (runs.get(id) as Run).id, reason: ev.note ?? null }));
  writeFileSync(path.join(outDir, 'account.json'), JSON.stringify({ label: req.label, change: req.change, absent: req.absent ?? [], scenes: account, excluded, limits: req.limits }, null, 2) + '\n');
  console.log(`composed ${files.length} scenes into ${outDir}`);
}

main();
