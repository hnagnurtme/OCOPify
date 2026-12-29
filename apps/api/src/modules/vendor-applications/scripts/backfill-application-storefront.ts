import { NestFactory } from '@nestjs/core';

import {
  ApplicationStorefrontBackfillService,
  type StorefrontBackfillReport,
} from '@/modules/vendor-applications/scripts/application-storefront-backfill.service.js';

// eslint-disable-next-line no-restricted-imports -- `@/` has no alias for `src/app.module`; same root import as `backfill-vendor-branding.ts`
import { AppModule } from '../../../app.module.js';

/**
 * Completes the storefront data of the twelve demo shops (plan/18).
 *
 * Lists by default and writes nothing. `--apply` uploads the images and writes
 * the rows. Safe to run again: a complete shop has nothing left to change.
 *
 *   pnpm --filter @repo/api backfill:application-storefront            # list
 *   pnpm --filter @repo/api backfill:application-storefront --apply    # write
 */
function format(reports: StorefrontBackfillReport[], apply: boolean): string {
  const lines = [`${String(reports.length)} shop(s) checked (${apply ? 'apply' : 'list only'}).`];
  for (const report of reports) {
    lines.push(
      report.error === undefined
        ? `${report.slug}: ${String(report.changes.length)} change(s)`
        : `${report.slug}: ROLLED BACK -- ${report.error}`,
    );
    for (const { field, before, after } of report.changes) {
      lines.push(`  ${field}: ${before ?? '(empty)'} => ${after}`);
    }
    for (const note of report.notes) lines.push(`  note: ${note}`);
  }
  if (!apply) lines.push('Nothing written. Run again with --apply to write.');
  return `${lines.join('\n')}\n`;
}

async function run(): Promise<void> {
  const apply = process.argv.includes('--apply');
  const app = await NestFactory.createApplicationContext(AppModule, { logger: ['error', 'warn'] });
  try {
    const reports = await app.get(ApplicationStorefrontBackfillService).run({ apply });
    process.stdout.write(format(reports, apply));
    if (reports.some((report) => report.error !== undefined)) process.exitCode = 1;
  } finally {
    await app.close();
  }
}

run().catch((error: unknown) => {
  process.stderr.write(
    `Backfill failed: ${error instanceof Error ? (error.stack ?? error.message) : String(error)}\n`,
  );
  process.exit(1);
});
