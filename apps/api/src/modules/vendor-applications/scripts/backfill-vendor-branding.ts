import { NestFactory } from '@nestjs/core';

import {
  type VendorBrandingBackfillReport,
  VendorBrandingBackfillService,
} from '@/modules/vendor-applications/scripts/vendor-branding-backfill.service.js';

// eslint-disable-next-line no-restricted-imports -- `@/` has no alias for `src/app.module`; same root import as `backfill-application-products.ts`
import { AppModule } from '../../../app.module.js';

/**
 * Fills logo, cover and province of shops accepted before acceptance carried
 * them over from the application.
 *
 * Lists by default and writes nothing. `--apply` publishes the images and
 * writes the vendor rows. Safe to run again: only empty fields are written.
 *
 *   pnpm --filter @repo/api backfill:vendor-branding            # list
 *   pnpm --filter @repo/api backfill:vendor-branding --apply    # write
 */
function format(report: VendorBrandingBackfillReport): string {
  const lines = [
    `${String(report.vendors.length)} vendor(s) missing logo, cover or province (${
      report.apply ? 'apply' : 'list only'
    }).`,
  ];
  for (const entry of report.vendors) {
    lines.push(
      `  ${entry.vendorId} "${entry.displayName ?? ''}" missing=[${entry.missing.join(',')}] fixed=[${entry.fixed.join(',')}]` +
        (entry.note === undefined ? '' : ` -- ${entry.note}`),
    );
  }
  if (!report.apply) lines.push('Nothing written. Run again with --apply to fill them.');
  return `${lines.join('\n')}\n`;
}

async function run(): Promise<void> {
  const apply = process.argv.includes('--apply');
  const app = await NestFactory.createApplicationContext(AppModule, { logger: ['error', 'warn'] });
  try {
    const report = await app.get(VendorBrandingBackfillService).run({ apply });
    process.stdout.write(format(report));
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
