import { existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

// Both the TS entry point and compiled server/dist tree live inside the workspace.
let root = dirname(fileURLToPath(import.meta.url));
while (!existsSync(join(root, 'skills/ken-compiler/SKILL.md'))) {
  const parent = dirname(root);
  if (parent === root) throw new Error('无法定位 Ken 编译规范');
  root = parent;
}
export const projectRoot = root;
