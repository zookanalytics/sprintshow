// Tests for the layout of the publish workflow (.github/workflows/publish.yml). The job
// that runs the installed-package check (.github/actions/installed-package) installs the
// package's dependencies afresh from the registry and runs them, so it holds no write
// permission of its own or from the workflow, and the job that publishes waits for it.
// Every job has a time limit, and the check's is the one CI's job for the same check has
// (.github/workflows/ci.yml).
//
// A workflow is read as text, with no YAML parser. A key's value is the rest of its line
// and the lines indented beneath it, with comments dropped. A job is a key indented two
// spaces beneath `jobs:`, and its own keys are indented four.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';

interface Entry {
  /** The value's text: the rest of the key's line, then the lines beneath it. */
  value: string;
  /** The lines beneath the key. */
  body: string[];
}

/** The keys at `depth` spaces among `lines`, each with its value. */
function keys(lines: string[], depth: number): Map<string, Entry> {
  const found = new Map<string, Entry>();
  let current: Entry | undefined;
  for (const line of lines) {
    const at = line.search(/\S/);
    const key = at === depth ? /^\s*([\w-]+):(.*)$/.exec(line) : null;
    if (key) {
      current = { value: key[2].trim(), body: [] };
      found.set(key[1], current);
    } else if (at > depth && current) {
      current.body.push(line);
      current.value += `\n${line.trim()}`;
    } else {
      current = undefined;
    }
  }
  return found;
}

/** The top-level keys of the workflow `file` in .github/workflows, each with its value. */
function readWorkflow(file: string): Map<string, Entry> {
  const lines = readFileSync(path.join(import.meta.dirname, '..', '.github', 'workflows', file), 'utf8')
    .split('\n')
    .map((line) => line.replace(/(^|\s)#.*$/, '').trimEnd())
    .filter((line) => line !== '');
  return keys(lines, 0);
}

/** The jobs of `workflow`, each with its value. */
function jobsOf(workflow: Map<string, Entry>): Map<string, Entry> {
  return keys(workflow.get('jobs')?.body ?? [], 2);
}

const workflow = readWorkflow('publish.yml');
const jobs = jobsOf(workflow);
const ciJobs = jobsOf(readWorkflow('ci.yml'));

/** The ids of the jobs among `among` with a line that matches `pattern`. */
function jobsWith(pattern: RegExp, among = jobs): string[] {
  return [...among].filter(([, job]) => job.body.some((line) => pattern.test(line))).map(([id]) => id);
}

const CHECK = /^\s*(- )?uses:\s*\.\/\.github\/actions\/installed-package$/;
const checkJobs = jobsWith(CHECK);
const ciCheckJobs = jobsWith(CHECK, ciJobs);
const publishJobs = jobsWith(/^\s*(- )?run:\s*npm publish\b/);

/** The job's timeout-minutes as written, or undefined when it sets none. */
function limit(job: Entry): string | undefined {
  return keys(job.body, 4).get('timeout-minutes')?.value;
}

test('the job that runs the installed-package check holds no write permission', () => {
  assert.notDeepEqual(checkJobs, [], 'no job runs the installed-package check');
  for (const id of checkJobs) {
    // A job with no permissions of its own takes the workflow's, and with neither takes the
    // repository's default, which can write.
    const permissions = keys(jobs.get(id)!.body, 4).get('permissions') ?? workflow.get('permissions');
    assert.ok(permissions, `${id} takes the repository's default permissions`);
    assert.doesNotMatch(permissions.value, /write/, `${id} holds: ${permissions.value}`);
  }
});

test('the job that publishes waits for the installed-package check', () => {
  assert.notDeepEqual(publishJobs, [], 'no job runs npm publish');
  for (const id of publishJobs) {
    const needs: string[] = keys(jobs.get(id)!.body, 4).get('needs')?.value.match(/[\w-]+/g) ?? [];
    for (const check of checkJobs) {
      assert.ok(needs.includes(check), `${id} needs ${needs.join(', ') || 'no job'}, not ${check}`);
    }
  }
});

test('every job has a time limit, and the installed-package check has the one CI gives it', () => {
  for (const [id, job] of jobs) {
    const minutes = limit(job);
    assert.match(minutes ?? '', /^[1-9][0-9]*$/, `${id} sets timeout-minutes: ${minutes ?? '(none)'}`);
  }
  assert.notDeepEqual(ciCheckJobs, [], 'no CI job runs the installed-package check');
  for (const id of checkJobs) {
    for (const ci of ciCheckJobs) {
      assert.equal(limit(jobs.get(id)!), limit(ciJobs.get(ci)!), `${id}'s limit differs from that of CI's ${ci}`);
    }
  }
});
