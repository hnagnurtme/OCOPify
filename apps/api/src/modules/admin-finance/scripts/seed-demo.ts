import { Module } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';

import { CoreModule } from '@/core/core.module.js';
import { StorageModule } from '@/integrations/storage/index.js';
import { FinancialLedgerService } from '@/modules/payments/index.js';

import type { DemoPlan } from './demo-seed/demo-seed.plan.js';
import { type DemoSeedReport, DemoSeedService } from './demo-seed/demo-seed.service.js';

/**
 * Simulated orders, reviews and settlements for the demo site (plan/17).
 *
 * Lists by default and writes nothing. A batch keeps the cut-off of its first
 * run, so running it again completes it instead of adding to it.
 *
 *   pnpm --filter @repo/api seed:demo                      # list
 *   pnpm --filter @repo/api seed:demo --apply              # write
 *   pnpm --filter @repo/api seed:demo --as-of=2026-12-29T09:00:00Z --batch=demo-2026-12
 *
 * It does not boot `AppModule`: that would start a second copy of the workers
 * next to the running API.
 */
@Module({
  imports: [CoreModule, StorageModule],
  providers: [DemoSeedService, FinancialLedgerService],
})
// eslint-disable-next-line @typescript-eslint/no-extraneous-class -- a Nest module is an empty class
class DemoSeedModule {}

function tally<T>(items: readonly T[], key: (item: T) => string): string {
  const counts = new Map<string, number>();
  for (const item of items) counts.set(key(item), (counts.get(key(item)) ?? 0) + 1);
  return [...counts].map(([name, count]) => `${name} ${String(count)}`).join(', ');
}

function format(report: DemoSeedReport): string {
  const { plan } = report;
  const packages = plan.orders.flatMap((order) => order.packages);
  const products = new Set(packages.flatMap(({ items }) => items.map((item) => item.productId)));
  const vnd = (value: number): string => `${value.toLocaleString('vi-VN')}đ`;
  return [
    `Batch ${plan.config.batch}, cut-off ${plan.config.asOf.toISOString()}${report.resumed ? ' (resumed)' : ''}`,
    `Buyers: ${String(plan.buyers.length)}`,
    `Orders: ${String(plan.orders.length)}, packages: ${String(packages.length)}, products sold: ${String(products.size)}`,
    `  by month: ${tally(plan.orders, ({ order }) => order.createdAt.toISOString().slice(0, 7))}`,
    `  by status: ${tally(plan.orders, ({ order }) => order.status)}`,
    `  packages: ${tally(packages, ({ subOrder }) => subOrder.status)}`,
    `  by payment: ${tally(plan.orders, ({ order }) => order.selectedPaymentMethod)}`,
    `  value: ${vnd(plan.orders.reduce((sum, { order }) => sum + order.grandTotalMinor, 0))}`,
    `Reviews: ${String(plan.reviews.length)} (${tally(plan.reviews, ({ rating }) => `${String(rating)}*`)}), replies: ${String(plan.reviews.filter(({ vendorReply }) => vendorReply != null).length)}`,
    `COD statements: ${tally(plan.reconciliations, ({ row }) => row.status)}`,
    'Payout batches:',
    ...formatBatches(plan, vnd),
    ...(report.problems.length === 0
      ? ['Checks: all passed']
      : ['Checks FAILED:', ...report.problems.map((problem) => `  ${problem}`)]),
    report.applied ? 'Written.' : 'Nothing written. Run again with --apply to write.',
    '',
  ].join('\n');
}

function formatBatches(plan: DemoPlan, vnd: (value: number) => string): string[] {
  return plan.payoutBatches.map(
    (batch) =>
      `  ${batch.code} ${batch.periodStart}..${batch.periodEnd} ${batch.status} ${String(batch.lines.length)} shops ${vnd(batch.lines.reduce((sum, line) => sum + line.netMinor, 0))}`,
  );
}

async function run(): Promise<void> {
  const option = (name: string): string | undefined =>
    process.argv.find((arg) => arg.startsWith(`--${name}=`))?.slice(name.length + 3);
  const asOf = option('as-of');
  const app = await NestFactory.createApplicationContext(DemoSeedModule, { logger: ['error'] });
  try {
    const report = await app.get(DemoSeedService).run({
      apply: process.argv.includes('--apply'),
      batch: option('batch'),
      asOf: asOf === undefined ? undefined : new Date(asOf),
      onProgress: (message) => process.stdout.write(`${message}\n`),
    });
    process.stdout.write(format(report));
    if (report.problems.length > 0) process.exitCode = 1;
  } finally {
    await app.close();
  }
}

run().catch((error: unknown) => {
  process.stderr.write(
    `Demo seed failed: ${error instanceof Error ? (error.stack ?? error.message) : String(error)}\n`,
  );
  process.exit(1);
});
