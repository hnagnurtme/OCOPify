import { NestFactory } from '@nestjs/core';
import { and, eq, inArray } from 'drizzle-orm';

import * as schema from '@/core/database/schema/index.js';
import { TransactionManager } from '@/core/database/transaction.manager.js';
import { FinancialLedgerService } from '@/modules/payments/ledger/financial-ledger.service.js';

// eslint-disable-next-line no-restricted-imports -- `@/` has no alias for `src/app.module`; same root import as the other backfill scripts
import { AppModule } from '../../../../app.module.js';

/**
 * Settles refunds of cancelled paid orders that were left `PENDING` before
 * cancellation refunded at once (`settleCancelRefund`): marks the refund
 * `SUCCEEDED`, writes `REFUND_OUT` and moves the escrow to `REFUNDED`.
 *
 * Lists by default and writes nothing. Safe to run again: the ledger entries
 * carry a dedupe key per refund and only `PENDING` rows are touched.
 *
 *   pnpm --filter @repo/api exec tsx src/modules/payments/refunds/scripts/backfill-cancel-refunds.ts
 *   ... --apply
 */
async function run(): Promise<void> {
  const apply = process.argv.includes('--apply');
  const app = await NestFactory.createApplicationContext(AppModule, { logger: ['error', 'warn'] });
  try {
    const ledger = app.get(FinancialLedgerService);
    const lines = await app
      .get(TransactionManager)
      .runAsAdmin('backfill-cancel-refunds', async (tx) => {
        const rows = await tx
          .select()
          .from(schema.refunds)
          .where(
            and(
              eq(schema.refunds.status, 'PENDING'),
              inArray(schema.refunds.reason, ['USER_CANCEL', 'VENDOR_REJECT']),
              eq(schema.refunds.refundDestinationType, 'ORIGINAL_PAYMENT'),
            ),
          );
        const out: string[] = [];
        for (const refund of rows) {
          out.push(
            `  ${refund.refundCode} ${String(refund.amountMinor)} (${apply ? 'apply' : 'list'})`,
          );
          if (!apply) continue;
          const [order] = await tx
            .select()
            .from(schema.orders)
            .where(eq(schema.orders.id, refund.orderId))
            .limit(1);
          if (!order) continue;
          const [subOrder] = refund.subOrderId
            ? await tx
                .select()
                .from(schema.subOrders)
                .where(eq(schema.subOrders.id, refund.subOrderId))
                .limit(1)
            : [];
          const [payment] = await tx
            .select()
            .from(schema.payments)
            .where(
              and(eq(schema.payments.orderId, order.id), eq(schema.payments.status, 'SUCCEEDED')),
            )
            .limit(1);
          const now = new Date();
          const [updated] = await tx
            .update(schema.refunds)
            .set({
              status: 'SUCCEEDED',
              paymentId: payment?.id ?? null,
              provider: payment?.provider ?? null,
              processedAt: now,
              updatedAt: now,
            })
            .where(eq(schema.refunds.id, refund.id))
            .returning();
          if (!updated) continue;
          await ledger.recordCustomerRefundOut(tx, {
            order,
            subOrder: subOrder ?? null,
            refund: updated,
          });
          await tx
            .update(schema.subOrders)
            .set({ escrowStatus: 'REFUNDED', updatedAt: now })
            .where(
              subOrder
                ? eq(schema.subOrders.id, subOrder.id)
                : eq(schema.subOrders.orderId, order.id),
            );
        }
        return out;
      });
    process.stdout.write(
      `${String(lines.length)} pending cancel refund(s).\n${lines.join('\n')}\n${
        apply ? '' : 'Nothing written. Run again with --apply.\n'
      }`,
    );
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
