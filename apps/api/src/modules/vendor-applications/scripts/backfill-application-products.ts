import { NestFactory } from '@nestjs/core';

import {
  ApplicationProductsBackfillService,
  type BackfillReport,
} from '@/modules/vendor-applications/scripts/application-products-backfill.service.js';

// eslint-disable-next-line no-restricted-imports -- `@/` has no alias for `src/app.module`; same root import as `purge-browsing-data.ts`
import { AppModule } from '../../../app.module.js';

/**
 * Seeds products and certificates for vendors approved before DR-0055.
 *
 * Lists by default and writes nothing. `--apply` copies the certificate scans
 * and writes the rows. Safe to run again: an application with an
 * `APPLICATION_PRODUCTS_SEEDED` event is never selected a second time.
 *
 *   pnpm --filter @repo/api backfill:application-products            # list
 *   pnpm --filter @repo/api backfill:application-products --apply    # write
 */
function format(report: BackfillReport): string {
  const lines = [
    `${String(report.applications.length)} application(s) without seeded products (${
      report.apply ? 'apply' : 'list only'
    }).`,
  ];
  for (const entry of report.applications) {
    lines.push(
      `  [${entry.status}] ${entry.applicationId} vendor=${entry.vendorId} "${entry.legalName}" ` +
        `seedable=${String(entry.seedableCount)} seeded=${String(entry.seededCount)}` +
        (entry.note === undefined ? '' : ` -- ${entry.note}`),
    );
    for (const row of entry.skippedRows) {
      lines.push(`      row skipped: "${row.productName}" (${row.reason})`);
    }
  }
  if (!report.apply) lines.push('Nothing written. Run again with --apply to seed them.');
  return `${lines.join('\n')}\n`;
}

async function run(): Promise<void> {
  const apply = process.argv.includes('--apply');
  const app = await NestFactory.createApplicationContext(AppModule, { logger: ['error', 'warn'] });
  try {
    const report = await app.get(ApplicationProductsBackfillService).run({ apply });
    process.stdout.write(format(report));
    if (report.applications.some((entry) => entry.status === 'FAILED')) process.exitCode = 1;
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
