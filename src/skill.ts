// The skill the package ships for an outside agent that makes a showcase, in skills/. An
// agent reads it by the path skillDir gives, or a user links it into the directory their
// agent loads skills from. A copy npx installs sits at a path nobody can guess, so the path
// comes from the package's own copy.

import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

/** skills/sprintshow-showcase under the package's root, the directory above src/ in a checkout and above dist/ in the package. */
const SKILL_DIR = fileURLToPath(new URL('../skills/sprintshow-showcase', import.meta.url));

/** The directory of the skill this copy of the package ships, which holds its SKILL.md. Throws when it holds none. */
export function skillDir(): string {
  if (!existsSync(path.join(SKILL_DIR, 'SKILL.md'))) throw new Error(`skill: this copy of the package holds no skill: ${path.join(SKILL_DIR, 'SKILL.md')} does not exist`);
  return SKILL_DIR;
}
