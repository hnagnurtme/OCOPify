import { existsSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const groups = new Map();

// Run from the nearest ESLint config directory so package-relative globs and
// TypeScript project paths behave exactly as they do in workspace lint tasks.
for (const input of process.argv.slice(2)) {
  const file = resolve(input);
  let cwd = dirname(file);
  while (
    !['eslint.config.js', 'eslint.config.mjs', 'eslint.config.cjs'].some((name) =>
      existsSync(join(cwd, name)),
    )
  ) {
    if (cwd === root || dirname(cwd) === cwd) {
      throw new Error(`No ESLint configuration found for ${file}`);
    }
    cwd = dirname(cwd);
  }
  const files = groups.get(cwd) ?? [];
  files.push(file);
  groups.set(cwd, files);
}

for (const [cwd, files] of groups) {
  const result = spawnSync(
    'pnpm',
    ['exec', 'eslint', '--fix', '--no-warn-ignored', '--max-warnings=0', ...files],
    { cwd, stdio: 'inherit' },
  );
  if (result.error) throw result.error;
  if (result.status !== 0) process.exit(result.status ?? 1);
}
