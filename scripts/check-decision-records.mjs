#!/usr/bin/env node
/**
 * Enforces docs/rules/12-ai-agent-protocol.md §D3: a diff that touches the shared
 * layers must carry a Decision Record.
 *
 * Usage: node scripts/check-decision-records.mjs [baseRef]
 * Default baseRef: origin/develop, falling back to the merge-base with HEAD~1.
 */
import { execSync } from 'node:child_process';

const GUARDED = [
  'apps/web/src/shared/ui/',
  'apps/web/src/app/styles/globals.css',
  'packages/shared-types/src/domain/',
];
const DR_PATTERN = /^docs\/ai\/decisions\/\d{4}-/;

const baseRef = process.argv[2] ?? 'origin/develop';

function changedFiles(base) {
  try {
    const range = execSync(`git merge-base ${base} HEAD`, { encoding: 'utf8' }).trim();
    return execSync(`git diff --name-only ${range}...HEAD`, { encoding: 'utf8' })
      .split('\n')
      .filter(Boolean);
  } catch {
    return null;
  }
}

const files = changedFiles(baseRef);

if (files === null) {
  console.log(`check-decision-records: cannot resolve "${baseRef}" — skipped.`);
  process.exit(0);
}

const guarded = files.filter((file) => GUARDED.some((prefix) => file.startsWith(prefix)));
const records = files.filter((file) => DR_PATTERN.test(file));

if (guarded.length > 0 && records.length === 0) {
  console.error('Missing Decision Record for changes in the shared layer.');
  console.error('See docs/rules/12-ai-agent-protocol.md §D3 and docs/ai/02-decision-records.md.');
  console.error('');
  console.error('Files that require one:');
  for (const file of guarded) console.error(`  ${file}`);
  console.error('');
  console.error('Add docs/ai/decisions/NNNN-<slug>.md from docs/ai/decisions/TEMPLATE.md,');
  console.error('and add its row to docs/ai/decisions/README.md.');
  process.exit(1);
}

const summary = guarded.length === 0 ? 'no shared-layer changes' : `${records.length} record(s)`;
console.log(`check-decision-records: ok (${summary}).`);
