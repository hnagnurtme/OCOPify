import { Injectable } from '@nestjs/common';
import { and, asc, count, desc, eq, gte, inArray, lt, lte, or, sql, type SQL } from 'drizzle-orm';

import { type Tx } from '@/core/database/drizzle.module.js';
import {
  orders,
  payoutBatches,
  refunds,
  payoutItemSubOrders,
  payoutItems,
  subOrders,
  vendorPayoutAccounts,
  vendors,
  type Order,
  type PayoutBatch,
  type PayoutItemStatus,
  type SubOrder,
} from '@/core/database/schema/index.js';

import {
  OPEN_REFUND_STATUSES,
  type PayoutBatchStatusValue,
  type PayoutItemStatusValue,
} from './admin-finance.constants.js';

/*
 * Payout batches of the finance desk (step 4c, migration 0040). Runs inside
 * `runAsAdmin`; `payout_*` take writes in admin mode only (DR-0047 §2).
 * Ledger entries are written by the service through `FinancialLedgerService`.
 */

export interface Window {
  from: Date;
  to: Date;
}

export interface PayoutBatchDbRow extends PayoutBatch {
  paidNetMinor: number;
  pendingItemCount: number;
}

export interface PayoutItemDbRow {
  id: string;
  batchId: string;
  vendorId: string;
  vendorName: string;
  status: PayoutItemStatusValue;
  orderCount: number;
  grossAmountMinor: number;
  commissionAmountMinor: number;
  deductionAmountMinor: number;
  netAmountMinor: number;
  beneficiaryBankCode: string | null;
  beneficiaryBankName: string | null;
  beneficiaryAccountNumber: string | null;
  beneficiaryAccountHolder: string | null;
  paymentOrderCode: string | null;
  approvedAt: Date | null;
  paidAt: Date | null;
  note: string | null;
}

export interface EligibleSubOrderRow {
  subOrderId: string;
  vendorId: string;
  subOrderValueMinor: number;
  commissionAmountMinor: number;
  vendorNetEarningMinor: number;
}

export interface BeneficiaryRow {
  vendorId: string;
  /** `null` once the shop has changed account: the row no longer comes from an application. */
  applicationId: string | null;
  bankCode: string | null;
  bankName: string | null;
  bankAccountNumber: string | null;
  bankAccountHolder: string | null;
}

export interface NewItemInput {
  vendorId: string;
  orderCount: number;
  grossAmountMinor: number;
  commissionAmountMinor: number;
  netAmountMinor: number;
  beneficiary: BeneficiaryRow | undefined;
  subOrders: { subOrderId: string; netAmountMinor: number }[];
}

export interface StatementDbRow {
  subOrderId: string;
  subOrderCode: string;
  orderCode: string;
  deliveredAt: Date | null;
  subOrderValueMinor: number;
  commissionRateBps: number;
  commissionAmountMinor: number;
  netAmountMinor: number;
}

/*
 * Correlated on the outer `payout_batches` row. Drizzle prints a column
 * without its table name when the outer select has no join, so
 * `${payoutBatches.id}` would bind to `i.id` here; name the table explicitly.
 */
const BATCH_ID = sql.raw('"payout_batches"."id"');

const PAID_NET = sql<string>`(
  SELECT COALESCE(SUM(i.net_amount_minor), 0) FROM payout_items i
  WHERE i.batch_id = ${BATCH_ID} AND i.status = 'PAID'
)`;

const PENDING_ITEMS = sql<number>`(
  SELECT COUNT(*)::int FROM payout_items i
  WHERE i.batch_id = ${BATCH_ID} AND i.status IN ('PENDING', 'ON_HOLD')
)`;

const ITEM_SELECT = {
  id: payoutItems.id,
  batchId: payoutItems.batchId,
  vendorId: payoutItems.vendorId,
  vendorName: vendors.name,
  status: payoutItems.status,
  orderCount: payoutItems.orderCount,
  grossAmountMinor: payoutItems.grossAmountMinor,
  commissionAmountMinor: payoutItems.commissionAmountMinor,
  deductionAmountMinor: payoutItems.deductionAmountMinor,
  netAmountMinor: payoutItems.netAmountMinor,
  beneficiaryBankCode: payoutItems.beneficiaryBankCode,
  beneficiaryBankName: payoutItems.beneficiaryBankName,
  beneficiaryAccountNumber: payoutItems.beneficiaryAccountNumber,
  beneficiaryAccountHolder: payoutItems.beneficiaryAccountHolder,
  paymentOrderCode: payoutItems.paymentOrderCode,
  approvedAt: payoutItems.approvedAt,
  paidAt: payoutItems.paidAt,
  note: payoutItems.note,
};

function withTotals(
  row: PayoutBatch & { paidNet: string | number; pending: number },
): PayoutBatchDbRow {
  const { paidNet, pending, ...batch } = row;
  return { ...batch, paidNetMinor: Number(paidNet), pendingItemCount: pending };
}

/** Shares of refunds already paid on the package (DR-0057 C1): off the shop's net and the commission. */
const REFUND_VENDOR_SHARE: SQL = sql`COALESCE((SELECT SUM(r.vendor_borne_minor) FROM refunds r WHERE r.sub_order_id = ${subOrders.id} AND r.status = 'SUCCEEDED'), 0)`;
const REFUND_PLATFORM_SHARE: SQL = sql`COALESCE((SELECT SUM(r.platform_borne_minor) FROM refunds r WHERE r.sub_order_id = ${subOrders.id} AND r.status = 'SUCCEEDED'), 0)`;

@Injectable()
export class FinancePayoutsRepository {
  async findBatchPage(
    query: { status?: PayoutBatchStatusValue | undefined; page: number; limit: number },
    tx: Tx,
  ): Promise<{ rows: PayoutBatchDbRow[]; total: number }> {
    const where = query.status === undefined ? undefined : eq(payoutBatches.status, query.status);
    const totalRows = await tx.select({ total: count() }).from(payoutBatches).where(where);
    const rows = await tx
      .select({ ...getBatchColumns(), paidNet: PAID_NET, pending: PENDING_ITEMS })
      .from(payoutBatches)
      .where(where)
      .orderBy(desc(payoutBatches.periodEnd), desc(payoutBatches.createdAt))
      .limit(query.limit)
      .offset((query.page - 1) * query.limit);
    return { rows: rows.map(withTotals), total: totalRows[0]?.total ?? 0 };
  }

  async findBatch(
    id: string,
    tx: Tx,
    options: { lock?: boolean } = {},
  ): Promise<PayoutBatchDbRow | undefined> {
    if (options.lock === true) {
      await tx
        .select({ id: payoutBatches.id })
        .from(payoutBatches)
        .where(eq(payoutBatches.id, id))
        .for('update');
    }
    const rows = await tx
      .select({ ...getBatchColumns(), paidNet: PAID_NET, pending: PENDING_ITEMS })
      .from(payoutBatches)
      .where(eq(payoutBatches.id, id))
      .limit(1);
    const row = rows[0];
    return row === undefined ? undefined : withTotals(row);
  }

  async findItems(batchId: string, tx: Tx): Promise<PayoutItemDbRow[]> {
    return tx
      .select(ITEM_SELECT)
      .from(payoutItems)
      .innerJoin(vendors, eq(vendors.id, payoutItems.vendorId))
      .where(eq(payoutItems.batchId, batchId))
      .orderBy(desc(payoutItems.netAmountMinor), asc(vendors.name));
  }

  async lockItems(batchId: string, itemIds: readonly string[], tx: Tx): Promise<PayoutItemDbRow[]> {
    await tx
      .select({ id: payoutItems.id })
      .from(payoutItems)
      .where(and(eq(payoutItems.batchId, batchId), inArray(payoutItems.id, [...itemIds])))
      .for('update');
    return tx
      .select(ITEM_SELECT)
      .from(payoutItems)
      .innerJoin(vendors, eq(vendors.id, payoutItems.vendorId))
      .where(and(eq(payoutItems.batchId, batchId), inArray(payoutItems.id, [...itemIds])));
  }

  /**
   * Sub-orders a batch may draw (mirrors the four gates of
   * `EscrowSchedulerService.processEligiblePayouts`): delivered in the window
   * and past the 72-hour hold (or confirmed by the buyer), escrow still `HOLDING` (not frozen), not yet
   * paid, money actually in — online paid, or COD collected and settled with
   * the carrier — no open refund, and never drawn before.
   */
  /**
   * The shop's and the platform's shares of the refunds already paid on a
   * package (DR-0057 C1, B8). Only a partial refund leaves a package payable;
   * its shares come off the shop's net and the platform's commission.
   */
  async findRefundShares(
    subOrderIds: readonly string[],
    tx: Tx,
  ): Promise<Map<string, { vendorBorneMinor: number; platformBorneMinor: number }>> {
    if (subOrderIds.length === 0) return new Map();
    const rows = await tx
      .select({
        subOrderId: refunds.subOrderId,
        vendorBorneMinor: sql<string>`COALESCE(SUM(${refunds.vendorBorneMinor}), 0)`,
        platformBorneMinor: sql<string>`COALESCE(SUM(${refunds.platformBorneMinor}), 0)`,
      })
      .from(refunds)
      .where(and(inArray(refunds.subOrderId, [...subOrderIds]), eq(refunds.status, 'SUCCEEDED')))
      .groupBy(refunds.subOrderId);
    return new Map(
      rows.flatMap((row) =>
        row.subOrderId === null
          ? []
          : [
              [
                row.subOrderId,
                {
                  vendorBorneMinor: Number(row.vendorBorneMinor),
                  platformBorneMinor: Number(row.platformBorneMinor),
                },
              ] as const,
            ],
      ),
    );
  }

  async findEligibleSubOrders(
    window: Window,
    holdCutoff: Date,
    tx: Tx,
  ): Promise<EligibleSubOrderRow[]> {
    const conditions: SQL[] = [
      inArray(subOrders.status, ['DELIVERED', 'COMPLETED']),
      inArray(subOrders.payoutStatus, ['HOLDING', 'ELIGIBLE']),
      eq(subOrders.escrowStatus, 'HOLDING'),
      gte(subOrders.deliveredAt, window.from),
      lt(subOrders.deliveredAt, window.to),
      // `COMPLETED` = the buyer confirmed receipt, which waives the 72-hour hold.
      or(eq(subOrders.status, 'COMPLETED'), lte(subOrders.deliveredAt, holdCutoff)) ?? sql`true`,
      sql`${subOrders.vendorNetEarningMinor} - ${REFUND_VENDOR_SHARE} > 0`,
      sql`(
        (${orders.selectedPaymentMethod} <> 'COD' AND ${orders.paidAt} IS NOT NULL)
        OR (${orders.selectedPaymentMethod} = 'COD' AND EXISTS (
          SELECT 1 FROM shipments sh
          JOIN carrier_reconciliations cr ON cr.id = sh.reconciliation_id
          WHERE sh.sub_order_id = ${subOrders.id}
            AND sh.cod_status = 'COLLECTED'
            AND cr.status = 'SETTLED'
        ))
      )`,
      sql`NOT EXISTS (
        SELECT 1 FROM payout_item_sub_orders p WHERE p.sub_order_id = ${subOrders.id}
      )`,
      sql`NOT EXISTS (
        SELECT 1 FROM refunds r
        WHERE r.sub_order_id = ${subOrders.id}
          AND r.status IN (${sql.raw(OPEN_REFUND_STATUSES.map((s) => `'${s}'`).join(', '))})
      )`,
    ];

    return tx
      .select({
        subOrderId: subOrders.id,
        vendorId: subOrders.vendorId,
        subOrderValueMinor: subOrders.subOrderValueMinor,
        commissionAmountMinor:
          sql<number>`${subOrders.commissionAmountMinor} - ${REFUND_PLATFORM_SHARE}`.mapWith(
            Number,
          ),
        vendorNetEarningMinor:
          sql<number>`${subOrders.vendorNetEarningMinor} - ${REFUND_VENDOR_SHARE}`.mapWith(Number),
      })
      .from(subOrders)
      .innerJoin(orders, eq(orders.id, subOrders.orderId))
      .where(and(...conditions))
      .orderBy(asc(subOrders.vendorId), asc(subOrders.deliveredAt))
      .for('update', { of: subOrders });
  }

  /** DR-0053: the `ACTIVE` payout account of each shop (it replaced Q47's latest application). */
  async findBeneficiaries(vendorIds: readonly string[], tx: Tx): Promise<BeneficiaryRow[]> {
    if (vendorIds.length === 0) return [];
    return tx
      .select({
        vendorId: vendorPayoutAccounts.vendorId,
        applicationId: vendorPayoutAccounts.sourceApplicationId,
        bankCode: vendorPayoutAccounts.bankCode,
        bankName: vendorPayoutAccounts.bankName,
        bankAccountNumber: vendorPayoutAccounts.accountNumber,
        bankAccountHolder: vendorPayoutAccounts.accountHolder,
      })
      .from(vendorPayoutAccounts)
      .where(
        and(
          eq(vendorPayoutAccounts.status, 'ACTIVE'),
          inArray(vendorPayoutAccounts.vendorId, [...vendorIds]),
        ),
      );
  }

  async insertBatch(
    values: {
      batchCode: string;
      periodStart: string;
      periodEnd: string;
      itemCount: number;
      totalNetMinor: number;
      note: string | null;
      createdByUserId: string;
    },
    tx: Tx,
  ): Promise<string> {
    const [row] = await tx
      .insert(payoutBatches)
      .values({ ...values, status: 'DRAFT' })
      .returning({ id: payoutBatches.id });
    if (row === undefined) throw new Error('Không tạo được kỳ chi trả');
    return row.id;
  }

  async insertItems(batchId: string, items: readonly NewItemInput[], tx: Tx): Promise<void> {
    for (const item of items) {
      const [inserted] = await tx
        .insert(payoutItems)
        .values({
          batchId,
          vendorId: item.vendorId,
          orderCount: item.orderCount,
          grossAmountMinor: item.grossAmountMinor,
          commissionAmountMinor: item.commissionAmountMinor,
          deductionAmountMinor: 0,
          netAmountMinor: item.netAmountMinor,
          sourceApplicationId: item.beneficiary?.applicationId ?? null,
          beneficiaryBankCode: item.beneficiary?.bankCode ?? null,
          beneficiaryBankName: item.beneficiary?.bankName ?? null,
          beneficiaryAccountNumber: item.beneficiary?.bankAccountNumber ?? null,
          beneficiaryAccountHolder: item.beneficiary?.bankAccountHolder ?? null,
        })
        .returning({ id: payoutItems.id });
      if (inserted === undefined) throw new Error('Không tạo được dòng chi trả');

      await tx.insert(payoutItemSubOrders).values(
        item.subOrders.map((line) => ({
          payoutItemId: inserted.id,
          subOrderId: line.subOrderId,
          vendorId: item.vendorId,
          netAmountMinor: line.netAmountMinor,
        })),
      );
    }
  }

  /** A drawn sub-order is `PROCESSING`: the escrow scheduler skips it. */
  async setSubOrdersPayoutStatus(
    subOrderIds: readonly string[],
    from: readonly ('HOLDING' | 'ELIGIBLE' | 'PROCESSING')[],
    to: 'HOLDING' | 'PROCESSING',
    tx: Tx,
  ): Promise<number> {
    if (subOrderIds.length === 0) return 0;
    const rows = await tx
      .update(subOrders)
      .set({ payoutStatus: to, updatedAt: new Date() })
      .where(
        and(inArray(subOrders.id, [...subOrderIds]), inArray(subOrders.payoutStatus, [...from])),
      )
      .returning({ id: subOrders.id });
    return rows.length;
  }

  async lockBatchFigures(id: string, userId: string, tx: Tx): Promise<boolean> {
    const now = new Date();
    const rows = await tx
      .update(payoutBatches)
      .set({ status: 'PENDING_APPROVAL', lockedAt: now, lockedByUserId: userId, updatedAt: now })
      .where(and(eq(payoutBatches.id, id), eq(payoutBatches.status, 'DRAFT')))
      .returning({ id: payoutBatches.id });
    return rows.length === 1;
  }

  /** Sub-orders and their orders of one line, locked, for the ledger. */
  async lockLineSubOrders(itemId: string, tx: Tx): Promise<{ subOrder: SubOrder; order: Order }[]> {
    return tx
      .select({ subOrder: subOrders, order: orders })
      .from(payoutItemSubOrders)
      .innerJoin(subOrders, eq(subOrders.id, payoutItemSubOrders.subOrderId))
      .innerJoin(orders, eq(orders.id, subOrders.orderId))
      .where(eq(payoutItemSubOrders.payoutItemId, itemId))
      .orderBy(asc(subOrders.subOrderCode))
      .for('update', { of: subOrders });
  }

  async markSubOrderPaid(subOrderId: string, tx: Tx): Promise<boolean> {
    const rows = await tx
      .update(subOrders)
      .set({ payoutStatus: 'PAID', escrowStatus: 'RELEASED', updatedAt: new Date() })
      .where(
        and(
          eq(subOrders.id, subOrderId),
          eq(subOrders.payoutStatus, 'PROCESSING'),
          eq(subOrders.escrowStatus, 'HOLDING'),
        ),
      )
      .returning({ id: subOrders.id });
    return rows.length === 1;
  }

  async markItemPaid(
    itemId: string,
    values: { paymentOrderCode: string; userId: string; at: Date },
    tx: Tx,
  ): Promise<void> {
    await tx
      .update(payoutItems)
      .set({
        status: 'PAID',
        approvedAt: values.at,
        approvedByUserId: values.userId,
        paidAt: values.at,
        paymentOrderCode: values.paymentOrderCode,
        updatedAt: values.at,
      })
      .where(eq(payoutItems.id, itemId));
  }

  async markItemsStatus(
    itemIds: readonly string[],
    status: PayoutItemStatus,
    note: string,
    tx: Tx,
  ): Promise<void> {
    if (itemIds.length === 0) return;
    await tx
      .update(payoutItems)
      .set({ status, note, updatedAt: new Date() })
      .where(inArray(payoutItems.id, [...itemIds]));
  }

  /** After an approval: `APPROVED` once any line is paid, `PAID` when none is left open. */
  async settleBatchStatus(id: string, userId: string, tx: Tx): Promise<void> {
    const batch = await this.findBatch(id, tx);
    if (batch === undefined || batch.paidNetMinor === 0) return;
    const now = new Date();
    const approval = batch.approvedAt === null ? { approvedAt: now, approvedByUserId: userId } : {};
    const done = batch.pendingItemCount === 0;
    await tx
      .update(payoutBatches)
      .set({
        ...approval,
        status: done ? 'PAID' : 'APPROVED',
        ...(done ? { paidAt: now } : {}),
        updatedAt: now,
      })
      .where(eq(payoutBatches.id, id));
  }

  async findLineSubOrderIds(batchId: string, tx: Tx): Promise<string[]> {
    const rows = await tx
      .select({ id: payoutItemSubOrders.subOrderId })
      .from(payoutItemSubOrders)
      .innerJoin(payoutItems, eq(payoutItems.id, payoutItemSubOrders.payoutItemId))
      .where(eq(payoutItems.batchId, batchId));
    return rows.map((row) => row.id);
  }

  /** Cancelling frees the sub-orders for a later batch (`deny_non_admin_delete` allows admin). */
  async deleteBatchLines(batchId: string, tx: Tx): Promise<void> {
    const itemIds = (
      await tx
        .select({ id: payoutItems.id })
        .from(payoutItems)
        .where(eq(payoutItems.batchId, batchId))
    ).map((row) => row.id);
    if (itemIds.length === 0) return;
    await tx.delete(payoutItemSubOrders).where(inArray(payoutItemSubOrders.payoutItemId, itemIds));
    await tx.delete(payoutItems).where(inArray(payoutItems.id, itemIds));
  }

  async cancelBatch(id: string, note: string, tx: Tx): Promise<void> {
    await tx
      .update(payoutBatches)
      .set({ status: 'CANCELLED', note, updatedAt: new Date() })
      .where(eq(payoutBatches.id, id));
  }

  async findStatement(itemId: string, tx: Tx): Promise<StatementDbRow[]> {
    return tx
      .select({
        subOrderId: subOrders.id,
        subOrderCode: subOrders.subOrderCode,
        orderCode: orders.orderCode,
        deliveredAt: subOrders.deliveredAt,
        subOrderValueMinor: subOrders.subOrderValueMinor,
        commissionRateBps: subOrders.commissionRateBps,
        commissionAmountMinor: subOrders.commissionAmountMinor,
        netAmountMinor: payoutItemSubOrders.netAmountMinor,
      })
      .from(payoutItemSubOrders)
      .innerJoin(subOrders, eq(subOrders.id, payoutItemSubOrders.subOrderId))
      .innerJoin(orders, eq(orders.id, subOrders.orderId))
      .where(eq(payoutItemSubOrders.payoutItemId, itemId))
      .orderBy(asc(subOrders.deliveredAt), asc(subOrders.subOrderCode));
  }
}

function getBatchColumns() {
  return {
    id: payoutBatches.id,
    batchCode: payoutBatches.batchCode,
    periodStart: payoutBatches.periodStart,
    periodEnd: payoutBatches.periodEnd,
    status: payoutBatches.status,
    itemCount: payoutBatches.itemCount,
    totalNetMinor: payoutBatches.totalNetMinor,
    currencyCode: payoutBatches.currencyCode,
    lockedAt: payoutBatches.lockedAt,
    lockedByUserId: payoutBatches.lockedByUserId,
    approvedAt: payoutBatches.approvedAt,
    approvedByUserId: payoutBatches.approvedByUserId,
    paidAt: payoutBatches.paidAt,
    note: payoutBatches.note,
    createdByUserId: payoutBatches.createdByUserId,
    createdAt: payoutBatches.createdAt,
    updatedAt: payoutBatches.updatedAt,
  };
}
