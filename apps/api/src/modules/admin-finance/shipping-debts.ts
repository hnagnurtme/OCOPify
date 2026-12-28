import { and, eq, inArray, notLike, sql } from 'drizzle-orm';

import { type Tx } from '@/core/database/drizzle.module.js';
import { payoutItems, vendorLedgerEntries } from '@/core/database/schema/index.js';

/** Serialises batch creation, so two batches cannot take the same debt. */
const SHIPPING_DEBT_LOCK_KEY = 2026122801;

export async function lockShippingDebts(tx: Tx): Promise<void> {
  await tx.execute(sql`SELECT pg_advisory_xact_lock(${SHIPPING_DEBT_LOCK_KEY})`);
}

/**
 * What each shop still owes in shipping fees (DR-0066): debts on its ledger
 * minus what payout lines have taken. An open line reserves its deduction;
 * cancelling the batch deletes the line, which frees the debt again.
 *
 * Return fees of undelivered parcels are left out: the shop never bears them
 * (DR-0057 A6), and rows booked before that rule must not be collected.
 */
export async function findOutstandingShippingDebts(
  vendorIds: readonly string[],
  tx: Tx,
): Promise<Map<string, number>> {
  if (vendorIds.length === 0) return new Map();

  const debts = await tx
    .select({
      vendorId: vendorLedgerEntries.vendorId,
      total: sql<string>`SUM(${vendorLedgerEntries.amountMinor})`,
    })
    .from(vendorLedgerEntries)
    .where(
      and(
        inArray(vendorLedgerEntries.vendorId, [...vendorIds]),
        inArray(vendorLedgerEntries.entryType, ['SHIPPING_DEBT_WEIGHT', 'SHIPPING_DEBT_RETURN']),
        eq(vendorLedgerEntries.direction, 'DEBIT'),
        notLike(vendorLedgerEntries.dedupeKey, 'SHIPPING\\_DEBT\\_RETURN:SHIPMENT:%'),
      ),
    )
    .groupBy(vendorLedgerEntries.vendorId);

  const taken = await tx
    .select({
      vendorId: payoutItems.vendorId,
      total: sql<string>`SUM(${payoutItems.deductionAmountMinor})`,
    })
    .from(payoutItems)
    .where(inArray(payoutItems.vendorId, [...vendorIds]))
    .groupBy(payoutItems.vendorId);

  const takenByVendor = new Map(taken.map((row) => [row.vendorId, Number(row.total)]));
  return new Map(
    debts.map((row) => [
      row.vendorId,
      Math.max(0, Number(row.total) - (takenByVendor.get(row.vendorId) ?? 0)),
    ]),
  );
}
