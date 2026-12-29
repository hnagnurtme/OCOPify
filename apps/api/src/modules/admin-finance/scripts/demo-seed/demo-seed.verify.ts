import { type SQL, sql } from 'drizzle-orm';

import type { Tx } from '@/core/database/drizzle.module.js';
import { FinancialLedgerService } from '@/modules/payments/index.js';

import type { DemoPlan } from './demo-seed.plan.js';

/** Checks of plan/17 §5. An empty list means the batch is sound. */
export function verifyPlan(plan: DemoPlan): string[] {
  const problems: string[] = [];
  const { asOf } = plan.config;
  const drawn = new Set<string>();

  for (const { order, packages, payment } of plan.orders) {
    const payable = packages.reduce((sum, { subOrder }) => sum + subOrder.payableMinor, 0);
    if (payable !== order.grandTotalMinor) problems.push(`${order.orderCode}: total mismatch`);
    if (payment !== null && payment.amountMinor !== order.grandTotalMinor) {
      problems.push(`${order.orderCode}: payment mismatch`);
    }
    if (order.status === 'PENDING_PAYMENT') problems.push(`${order.orderCode}: left unpaid`);
    for (const { subOrder, items } of packages) {
      const goods = items.reduce((sum, item) => sum + item.lineTotalMinor, 0);
      if (goods !== subOrder.rawSubtotalMinor) {
        problems.push(`${subOrder.subOrderCode}: lines do not add up`);
      }
      const { commissionAmountMinor, vendorNetEarningMinor, subOrderValueMinor } = subOrder;
      if (commissionAmountMinor + vendorNetEarningMinor !== subOrderValueMinor) {
        problems.push(`${subOrder.subOrderCode}: commission split does not add up`);
      }
      const trail = [
        order.createdAt,
        order.paidAt,
        subOrder.confirmedAt,
        subOrder.shippedAt,
        subOrder.deliveredAt,
        subOrder.completedAt,
      ].filter((at) => at !== null);
      if (trail.some((at, index) => index > 0 && at < (trail[index - 1] ?? at))) {
        problems.push(`${subOrder.subOrderCode}: dates out of order`);
      }
    }
  }
  for (const batch of plan.payoutBatches) {
    for (const line of batch.lines) {
      if (line.grossMinor - line.commissionMinor !== line.netMinor) {
        problems.push(`${batch.code}: line does not add up`);
      }
      for (const { pack } of line.packages) {
        if (drawn.has(pack.subOrder.id))
          problems.push(`${pack.subOrder.subOrderCode}: drawn twice`);
        drawn.add(pack.subOrder.id);
      }
    }
  }
  if (plan.events.some(({ at }) => at > asOf)) problems.push('An event is dated after the cut-off');

  const texts = new Map<string, number>();
  for (const { content } of plan.reviews) texts.set(content, (texts.get(content) ?? 0) + 1);
  if ([...texts.values()].some((count) => count > 2))
    problems.push('A review text is used 3+ times');
  return problems;
}

export interface LedgerBaseline {
  financialSequence: number;
  vendorSequence: number;
}

export async function readLedgerBaseline(tx: Tx): Promise<LedgerBaseline> {
  const { rows } = await tx.execute<{ financial: string; vendor: string }>(sql`
    SELECT (SELECT COALESCE(MAX(sequence_no), 0) FROM financial_ledger_entries) AS financial,
           (SELECT COALESCE(MAX(sequence_no), 0) FROM vendor_ledger_entries) AS vendor`);
  return {
    financialSequence: Number(rows[0]?.financial ?? 0),
    vendorSequence: Number(rows[0]?.vendor ?? 0),
  };
}

/**
 * The same rules read back from the database. Money rules only look at demo
 * orders and at entries after the baseline: some older rows are already off.
 */
export async function verifyDatabase(
  tx: Tx,
  plan: DemoPlan,
  baseline: LedgerBaseline,
): Promise<string[]> {
  const problems: string[] = [];
  const demoOrders = sql`(SELECT * FROM orders
    WHERE idempotency_key LIKE ${`demo-seed:${plan.config.batch}:%`})`;
  const expectNone = async (label: string, query: SQL): Promise<void> => {
    const { rows } = await tx.execute<{ n: string }>(sql`SELECT COUNT(*) AS n FROM (${query}) x`);
    const count = Number(rows[0]?.n ?? 0);
    if (count > 0) problems.push(`${label}: ${String(count)}`);
  };
  const expectCount = async (label: string, table: SQL, expected: number): Promise<void> => {
    const { rows } = await tx.execute<{ n: string }>(sql`SELECT COUNT(*) AS n FROM ${table} x`);
    const count = Number(rows[0]?.n ?? 0);
    if (count !== expected) problems.push(`${label}: ${String(count)} of ${String(expected)}`);
  };

  await expectCount('demo orders', demoOrders, plan.orders.length);
  await expectCount(
    'demo reviews',
    sql`(SELECT id FROM products_reviews WHERE id IN (${idList(plan.reviews)}))`,
    plan.reviews.length,
  );
  await expectNone(
    'orders whose total differs from their packages',
    sql`SELECT o.id FROM ${demoOrders} o JOIN sub_orders s ON s.order_id = o.id
      GROUP BY o.id, o.grand_total_minor HAVING SUM(s.payable_minor) <> o.grand_total_minor`,
  );
  await expectNone(
    'packages whose lines differ from the subtotal',
    sql`SELECT s.id FROM ${demoOrders} o JOIN sub_orders s ON s.order_id = o.id
      JOIN order_items i ON i.sub_order_id = s.id
      GROUP BY s.id, s.raw_subtotal_minor HAVING SUM(i.line_total_minor) <> s.raw_subtotal_minor`,
  );
  // Online money sits in escrow from payment to payout or refund; COD money
  // only from the carrier's settlement to the payout.
  await expectNone(
    'orders with a wrong escrow balance',
    sql`SELECT o.id FROM ${demoOrders} o
      CROSS JOIN LATERAL (SELECT COALESCE(SUM(CASE WHEN l.direction = 'CREDIT' THEN l.amount_minor
          ELSE -l.amount_minor END), 0) AS held
        FROM financial_ledger_entries l
        WHERE l.order_id = o.id AND l.account_bucket = 'PLATFORM_ESCROW') e
      CROSS JOIN LATERAL (SELECT COALESCE(SUM(s.payable_minor), 0) AS due
        FROM sub_orders s
        LEFT JOIN shipments sh ON sh.sub_order_id = s.id AND sh.direction = 'FORWARD'
        LEFT JOIN carrier_reconciliations cr ON cr.id = sh.reconciliation_id
        WHERE s.order_id = o.id AND s.escrow_status = 'HOLDING'
          AND (o.paid_at IS NOT NULL OR cr.status = 'SETTLED')) d
      WHERE e.held <> d.due`,
  );
  await expectNone(
    'payout batches whose total differs from their lines',
    sql`SELECT b.id FROM payout_batches b JOIN payout_items i ON i.batch_id = b.id
      WHERE b.id IN (${idList(plan.payoutBatches)})
      GROUP BY b.id, b.total_net_minor, b.item_count
      HAVING SUM(i.net_amount_minor) <> b.total_net_minor OR COUNT(*) <> b.item_count`,
  );
  await expectNone(
    'payout lines that differ from their packages',
    sql`SELECT i.id FROM payout_items i JOIN payout_item_sub_orders p ON p.payout_item_id = i.id
      WHERE i.batch_id IN (${idList(plan.payoutBatches)})
      GROUP BY i.id, i.net_amount_minor, i.order_count
      HAVING SUM(p.net_amount_minor) <> i.net_amount_minor OR COUNT(*) <> i.order_count`,
  );
  await expectNone(
    'reviews without a completed purchase',
    sql`SELECT r.id FROM products_reviews r WHERE r.id IN (${idList(plan.reviews)}) AND NOT EXISTS (
        SELECT 1 FROM order_items i JOIN orders o ON o.id = i.order_id
        WHERE o.buyer_id = r.user_id AND i.product_id = r.product_id
          AND o.status = 'COMPLETED' AND o.completed_at <= r.created_at)`,
  );
  await expectNone(
    'outbox events raised for demo orders',
    sql`SELECT e.id FROM outbox_events e
      WHERE e.aggregate_id::text IN (SELECT o.id::text FROM ${demoOrders} o
        UNION ALL SELECT s.id::text FROM ${demoOrders} o JOIN sub_orders s ON s.order_id = o.id)`,
  );
  await expectNone(
    'vendor ledger entries that do not continue the balance',
    sql`SELECT x.id FROM (SELECT id, sequence_no, balance_before_minor,
        LAG(balance_after_minor) OVER (PARTITION BY vendor_id ORDER BY sequence_no) AS previous
        FROM vendor_ledger_entries) x
      WHERE x.sequence_no > ${baseline.vendorSequence}
        AND x.balance_before_minor <> COALESCE(x.previous, 0)`,
  );
  await expectNone(
    'ledger entries that do not continue the chain or the balance',
    sql`SELECT x.id FROM (SELECT id, sequence_no, prev_entry_hash, balance_before_minor,
        LAG(entry_hash) OVER (ORDER BY sequence_no) AS previous_hash,
        LAG(balance_after_minor) OVER (PARTITION BY account_bucket ORDER BY sequence_no) AS previous
        FROM financial_ledger_entries) x
      WHERE x.sequence_no > ${baseline.financialSequence}
        AND (x.prev_entry_hash <> COALESCE(x.previous_hash, repeat('0', 64))
          OR x.balance_before_minor <> COALESCE(x.previous, 0))`,
  );
  await verifyHashes(tx, baseline, problems);
  return problems;
}

/** For `IN (…)`; the NULL keeps an empty list valid SQL. */
function idList(rows: readonly { id: string }[]): SQL {
  return sql.join([sql`NULL::uuid`, ...rows.map(({ id }) => sql`${id}::uuid`)], sql`, `);
}

async function verifyHashes(tx: Tx, baseline: LedgerBaseline, problems: string[]): Promise<void> {
  const { rows } = await tx.execute<Record<string, string | null>>(sql`
    SELECT transaction_ref, entry_type, direction, account_bucket, amount_minor,
      balance_before_minor, balance_after_minor, order_id, payment_id, dedupe_key,
      prev_entry_hash, entry_hash
    FROM financial_ledger_entries WHERE sequence_no > ${baseline.financialSequence}`);
  const broken = rows.filter((row) => {
    const text = (key: string): string => row[key] ?? '';
    const expected = FinancialLedgerService.computeEntryHash({
      transactionRef: text('transaction_ref'),
      entryType: text('entry_type'),
      direction: text('direction'),
      accountBucket: text('account_bucket'),
      amountMinor: Number(row['amount_minor']),
      balanceBeforeMinor: Number(row['balance_before_minor']),
      balanceAfterMinor: Number(row['balance_after_minor']),
      orderId: row['order_id'] ?? null,
      paymentId: row['payment_id'] ?? null,
      dedupeKey: text('dedupe_key'),
      prevEntryHash: text('prev_entry_hash'),
    });
    return expected !== row['entry_hash'];
  }).length;
  if (broken > 0) problems.push(`ledger entries with a wrong hash: ${String(broken)}`);
}
