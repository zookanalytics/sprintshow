// The samples the package ships, the demo scripts in demos/ and the apps they drive in
// examples/, copied out of the package into a directory of the user's. A user with no
// checkout has them only inside the package's own copy, in npx's cache or a project's
// node_modules, where the README's commands, which name them from the working directory,
// do not reach.

import { cpSync, existsSync, mkdirSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

/** The package's root: the directory above src/ in a checkout, and above dist/ in the package. */
const ROOT = fileURLToPath(new URL('..', import.meta.url));

/**
 * Copy the package's samples into `dir`: each demo script in demos/ into `dir`/demos, and
 * examples/ whole into `dir`/examples, so a command that names them from `dir`, as the
 * README's do, runs there as written. Refuses, copying nothing, when `dir` holds either
 * directory already. Returns the two directories it wrote.
 */
export function copySamples(dir: string): string[] {
  const [demos, examples] = ['demos', 'examples'].map((name) => path.join(dir, name));
  const taken = [demos, examples].filter((target) => existsSync(target));
  if (taken.length) {
    throw new Error(`samples: ${taken.join(' and ')} ${taken.length === 1 ? 'exists' : 'exist'} already; copy the samples into a directory that holds neither demos nor examples`);
  }
  mkdirSync(demos, { recursive: true });
  for (const file of readdirSync(path.join(ROOT, 'demos')).filter((name) => name.endsWith('.md'))) {
    cpSync(path.join(ROOT, 'demos', file), path.join(demos, file));
  }
  cpSync(path.join(ROOT, 'examples'), examples, { recursive: true });
  return [demos, examples];
}
