// A git for the tests that make repositories of their own. It reads none of the host's or
// the user's configuration, so no ignore rule or default of theirs changes what a test
// sees, and it commits as a test user.

import { execFileSync } from 'node:child_process';

/** The environment of a git that reads no configuration of the host's or the user's, so no ignore rule of theirs hides a run, and whose user ignore file would be in `home`, where there is none. */
export function gitEnv(home: string): NodeJS.ProcessEnv {
  return {
    ...Object.fromEntries(Object.entries(process.env).filter(([name]) => !name.startsWith('GIT_'))),
    GIT_CONFIG_GLOBAL: '/dev/null',
    GIT_CONFIG_NOSYSTEM: '1',
    XDG_CONFIG_HOME: home,
    GIT_AUTHOR_NAME: 'sprintshow test',
    GIT_AUTHOR_EMAIL: 'test@example.com',
    GIT_COMMITTER_NAME: 'sprintshow test',
    GIT_COMMITTER_EMAIL: 'test@example.com',
  };
}

/** What `git <args>` run in `cwd` prints. Throws when git fails. */
export function git(cwd: string, env: NodeJS.ProcessEnv, ...args: string[]): string {
  return execFileSync('git', args, { cwd, env, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
}

/** Make a repository in `dir` holding what is there now, committed as `message`, and return the commit. */
export function commitAll(dir: string, env: NodeJS.ProcessEnv, message: string): string {
  git(dir, env, 'add', '--all');
  git(dir, env, 'commit', '--quiet', '--message', message);
  return git(dir, env, 'rev-parse', 'HEAD').trim();
}
