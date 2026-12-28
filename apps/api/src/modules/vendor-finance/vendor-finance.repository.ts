import { Injectable } from '@nestjs/common';
import { and, count, desc, eq, gte, inArray, lt, notInArray, sql, type SQL } from 'drizzle-orm';

import { type Tx } from '@/core/database/drizzle.module.js';
import {
  subOrders,
  vendorLedgerEntries,
  type VendorLedgerEntryType,
} from '@/core/database/schema/index.js';
import {
  SUB_ORDER_REFUND_PLATFORM_SHARE,
  SUB_ORDER_REFUND_VENDOR_SHARE,
} from '@/modules/payments/index.js';

import { type RevenueSeriesGranularity } from './dto/index.js';

/**
 * Every read of "Doanh số & Đối soát", in one place.
 *
 * Deliberately not shared with `modules/vendor-orders`: the two surfaces both
 * read `sub_orders`, and `plan/08-vendor-orders-finance-dashboard.md` §5 makes
 * the duplicated `WHERE vendor_id … AND status …` the accepted price of
 * keeping the lanes independent.
 *
 * `vendorId` appears in every predicate even though
 * `sub_orders_access_policy` and `vendor_ledger_entries_access_policy` already
 * confine the rows: RLS is the last line, not the only one, and a query that
 * reads correctly on its own is a query a future reader can reason about.
 */

/** Statuses whose money never becomes revenue, so they stay out of every sum. */
const VOID_SUB_ORDER_STATUSES = ['PENDING_PAYMENT', 'CANCELLED', 'RETURNED'] as const;

/**
 * Escrow states whose money went back to the buyer. A refund approved without
 * a return leaves the sub-order `COMPLETED` with escrow `REFUNDED` (DR-0057),
 * so the status filter alone would still count it as revenue.
 */
const VOID_ESCROW_STATUSES = ['REFUNDED'] as const;

/** Payout states where the money is earned but still inside the escrow. */
const HELD_PAYOUT_STATUSES = ['HOLDING', 'ELIGIBLE', 'PROCESSING', 'ON_HOLD'] as const;

export interface PeriodTotals {
  revenueMinor: number;
  commissionMinor: number;
  netEarningMinor: number;
  subOrderCount: number;
}

export interface RevenueSeriesPoint extends PeriodTotals {
  /** The start of the bucket, as an ISO instant in UTC. */
  bucket: string;
}

export interface PayoutRow {
  id: string;
  sequenceNo: number;
  subOrderId: string | null;
  subOrderCode: string | null;
  amountMinor: number;
  balanceAfterMinor: number;
  bankTransferRef: string | null;
  description: string;
  createdAt: Date;
}

export interface LedgerRow {
  id: string;
  sequenceNo: number;
  entryType: VendorLedgerEntryType;
  direction: 'CREDIT' | 'DEBIT';
  amountMinor: number;
  balanceBeforeMinor: number;
  balanceAfterMinor: number;
  subOrderCode: string | null;
  description: string;
  createdAt: Date;
}

export interface Period {
  from: Date;
  to: Date;
}

/**
 * `SUM` over a `bigint` column comes back from `pg` as a numeric string, so it
 * is read as text and converted once here rather than at every call site.
 */
function toMinor(value: string | number | null): number {
  if (value === null) return 0;
  const parsed = typeof value === 'number' ? value : Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
}

@Injectable()
export class VendorFinanceRepository {
  /** The running balance of the shop, i.e. the last entry's closing balance. */
  async findCurrentBalanceMinor(vendorId: string, tx: Tx): Promise<number> {
    const rows = await tx
      .select({ balanceAfterMinor: vendorLedgerEntries.balanceAfterMinor })
      .from(vendorLedgerEntries)
      .where(eq(vendorLedgerEntries.vendorId, vendorId))
      .orderBy(desc(vendorLedgerEntries.sequenceNo))
      .limit(1);

    return toMinor(rows[0]?.balanceAfterMinor ?? null);
  }

  /** Money the shop has earned on delivered work that escrow still holds. */
  async sumHeldEarningsMinor(vendorId: string, tx: Tx): Promise<number> {
    const rows = await tx
      .select({
        // A partial refund (DR-0057 B8) leaves the package payable minus the shop's share.
        total: sql<string>`COALESCE(SUM(${subOrders.vendorNetEarningMinor} - ${SUB_ORDER_REFUND_VENDOR_SHARE}), 0)`,
      })
      .from(subOrders)
      .where(
        and(
          eq(subOrders.vendorId, vendorId),
          notInArray(subOrders.status, [...VOID_SUB_ORDER_STATUSES]),
          notInArray(subOrders.escrowStatus, [...VOID_ESCROW_STATUSES]),
          inArray(subOrders.payoutStatus, [...HELD_PAYOUT_STATUSES]),
        ),
      );

    return toMinor(rows[0]?.total ?? null);
  }

  /**
   * Revenue, commission and net earnings over a window.
   *
   * The window is matched on `sub_orders.created_at` — the day the shopper
   * placed the order. Matching on the payout date instead would make a month's
   * revenue change weeks after the month ended.
   *
   * A partial refund (DR-0057 C1) comes off the month of its order: the shop's
   * share off its net, the platform's off the commission, both off the revenue.
   */
  async sumPeriodTotals(vendorId: string, period: Period, tx: Tx): Promise<PeriodTotals> {
    const rows = await tx
      .select({
        revenueMinor: sql<string>`COALESCE(SUM(${subOrders.payableMinor} - ${SUB_ORDER_REFUND_VENDOR_SHARE} - ${SUB_ORDER_REFUND_PLATFORM_SHARE}), 0)`,
        commissionMinor: sql<string>`COALESCE(SUM(${subOrders.commissionAmountMinor} - ${SUB_ORDER_REFUND_PLATFORM_SHARE}), 0)`,
        netEarningMinor: sql<string>`COALESCE(SUM(${subOrders.vendorNetEarningMinor} - ${SUB_ORDER_REFUND_VENDOR_SHARE}), 0)`,
        subOrderCount: count(),
      })
      .from(subOrders)
      .where(this.periodScope(vendorId, period));

    const row = rows[0];

    return {
      revenueMinor: toMinor(row?.revenueMinor ?? null),
      commissionMinor: toMinor(row?.commissionMinor ?? null),
      netEarningMinor: toMinor(row?.netEarningMinor ?? null),
      subOrderCount: row?.subOrderCount ?? 0,
    };
  }

  /** The same three sums, bucketed for the chart. */
  async findRevenueSeries(
    vendorId: string,
    period: Period,
    granularity: RevenueSeriesGranularity,
    tx: Tx,
  ): Promise<RevenueSeriesPoint[]> {
    /*
     * `sql.raw` for the unit, not a bind parameter.
     *
     * Drizzle renders this fragment three times — SELECT, GROUP BY, ORDER BY —
     * and gives each render its own placeholder ($1, $8, $9). Postgres then
     * reads three *different* expressions and rejects the statement with
     * "column sub_orders.created_at must appear in the GROUP BY clause".
     * Writing the unit inline makes the three renders identical. It is not an
     * injection hole: `granularity` is a `z.enum` of day | week | month, so
     * nothing else can reach here.
     */
    const bucket = sql<string>`to_char(
      date_trunc('${sql.raw(granularity)}', ${subOrders.createdAt} AT TIME ZONE 'UTC'),
      'YYYY-MM-DD"T"HH24:MI:SS"Z"'
    )`;

    const rows = await tx
      .select({
        bucket,
        revenueMinor: sql<string>`COALESCE(SUM(${subOrders.payableMinor} - ${SUB_ORDER_REFUND_VENDOR_SHARE} - ${SUB_ORDER_REFUND_PLATFORM_SHARE}), 0)`,
        commissionMinor: sql<string>`COALESCE(SUM(${subOrders.commissionAmountMinor} - ${SUB_ORDER_REFUND_PLATFORM_SHARE}), 0)`,
        netEarningMinor: sql<string>`COALESCE(SUM(${subOrders.vendorNetEarningMinor} - ${SUB_ORDER_REFUND_VENDOR_SHARE}), 0)`,
        subOrderCount: count(),
      })
      .from(subOrders)
      .where(this.periodScope(vendorId, period))
      .groupBy(bucket)
      .orderBy(bucket);

    return rows.map((row) => ({
      bucket: row.bucket,
      revenueMinor: toMinor(row.revenueMinor),
      commissionMinor: toMinor(row.commissionMinor),
      netEarningMinor: toMinor(row.netEarningMinor),
      subOrderCount: row.subOrderCount,
    }));
  }

  /**
   * Net earnings of the sub-orders already paid out in the window.
   *
   * Shipping debts taken off a payout (DR-0066) are the one legitimate gap.
   *
   * The mirror of `sumPayoutAmountMinor`: one number comes from `sub_orders`,
   * the other from the ledger, and the integration test asserts they agree —
   * the cheapest possible check that `EscrowSchedulerService` wrote what it
   * settled (`plan/08-vendor-orders-finance-dashboard.md` §6).
   */
  async sumPaidSubOrderEarningsMinor(vendorId: string, period: Period, tx: Tx): Promise<number> {
    const rows = await tx
      .select({
        total: sql<string>`COALESCE(SUM(${subOrders.vendorNetEarningMinor} - ${SUB_ORDER_REFUND_VENDOR_SHARE}), 0)`,
      })
      .from(subOrders)
      .where(
        and(
          eq(subOrders.vendorId, vendorId),
          eq(subOrders.payoutStatus, 'PAID'),
          gte(subOrders.updatedAt, period.from),
          lt(subOrders.updatedAt, period.to),
        ),
      );

    return toMinor(rows[0]?.total ?? null);
  }

  /** Everything the shop was actually paid in the window, from the ledger. */
  async sumPayoutAmountMinor(vendorId: string, period: Period, tx: Tx): Promise<number> {
    const rows = await tx
      .select({ total: sql<string>`COALESCE(SUM(${vendorLedgerEntries.amountMinor}), 0)` })
      .from(vendorLedgerEntries)
      .where(
        and(
          eq(vendorLedgerEntries.vendorId, vendorId),
          eq(vendorLedgerEntries.entryType, 'PAYOUT'),
          gte(vendorLedgerEntries.createdAt, period.from),
          lt(vendorLedgerEntries.createdAt, period.to),
        ),
      );

    return toMinor(rows[0]?.total ?? null);
  }

  /**
   * One settled sub-order per row.
   *
   * There is no payout *batch* to list: `recordVendorPayout` writes one entry
   * per sub-order, keyed `VENDOR_PAYOUT_RECORD:SUB_ORDER:<id>`, so a period
   * code would have nothing behind it
   * (`plan/08-vendor-orders-finance-dashboard.md` §3.2).
   */
  async findPayouts(
    vendorId: string,
    params: { page: number; limit: number; period: Period },
    tx: Tx,
  ): Promise<{ items: PayoutRow[]; total: number; totalAmountMinor: number }> {
    const where = and(
      eq(vendorLedgerEntries.vendorId, vendorId),
      eq(vendorLedgerEntries.entryType, 'PAYOUT'),
      gte(vendorLedgerEntries.createdAt, params.period.from),
      lt(vendorLedgerEntries.createdAt, params.period.to),
    );

    const summaryRows = await tx
      .select({
        total: count(),
        totalAmountMinor: sql<string>`COALESCE(SUM(${vendorLedgerEntries.amountMinor}), 0)`,
      })
      .from(vendorLedgerEntries)
      .where(where);

    const rows = await tx
      .select({
        id: vendorLedgerEntries.id,
        sequenceNo: vendorLedgerEntries.sequenceNo,
        subOrderId: vendorLedgerEntries.subOrderId,
        subOrderCode: subOrders.subOrderCode,
        amountMinor: vendorLedgerEntries.amountMinor,
        balanceAfterMinor: vendorLedgerEntries.balanceAfterMinor,
        metadata: vendorLedgerEntries.metadata,
        description: vendorLedgerEntries.description,
        createdAt: vendorLedgerEntries.createdAt,
      })
      .from(vendorLedgerEntries)
      .leftJoin(subOrders, eq(vendorLedgerEntries.subOrderId, subOrders.id))
      .where(where)
      .orderBy(desc(vendorLedgerEntries.sequenceNo))
      .limit(params.limit)
      .offset((params.page - 1) * params.limit);

    return {
      items: rows.map((row) => ({
        id: row.id,
        sequenceNo: row.sequenceNo,
        subOrderId: row.subOrderId,
        subOrderCode: row.subOrderCode,
        amountMinor: row.amountMinor,
        balanceAfterMinor: row.balanceAfterMinor,
        bankTransferRef: readBankTransferRef(row.metadata),
        description: row.description,
        createdAt: row.createdAt,
      })),
      total: summaryRows[0]?.total ?? 0,
      totalAmountMinor: toMinor(summaryRows[0]?.totalAmountMinor ?? null),
    };
  }

  /** The whole book, newest first, optionally narrowed to one entry type. */
  async findLedger(
    vendorId: string,
    params: {
      page: number;
      limit: number;
      period: Period;
      entryType?: VendorLedgerEntryType | undefined;
    },
    tx: Tx,
  ): Promise<{ items: LedgerRow[]; total: number }> {
    const where = and(
      eq(vendorLedgerEntries.vendorId, vendorId),
      gte(vendorLedgerEntries.createdAt, params.period.from),
      lt(vendorLedgerEntries.createdAt, params.period.to),
      ...(params.entryType === undefined
        ? []
        : [eq(vendorLedgerEntries.entryType, params.entryType)]),
    );

    const countRows = await tx.select({ total: count() }).from(vendorLedgerEntries).where(where);

    const rows = await tx
      .select({
        id: vendorLedgerEntries.id,
        sequenceNo: vendorLedgerEntries.sequenceNo,
        entryType: vendorLedgerEntries.entryType,
        direction: vendorLedgerEntries.direction,
        amountMinor: vendorLedgerEntries.amountMinor,
        balanceBeforeMinor: vendorLedgerEntries.balanceBeforeMinor,
        balanceAfterMinor: vendorLedgerEntries.balanceAfterMinor,
        subOrderCode: subOrders.subOrderCode,
        description: vendorLedgerEntries.description,
        createdAt: vendorLedgerEntries.createdAt,
      })
      .from(vendorLedgerEntries)
      .leftJoin(subOrders, eq(vendorLedgerEntries.subOrderId, subOrders.id))
      .where(where)
      .orderBy(desc(vendorLedgerEntries.sequenceNo))
      .limit(params.limit)
      .offset((params.page - 1) * params.limit);

    return { items: rows, total: countRows[0]?.total ?? 0 };
  }

  private periodScope(vendorId: string, period: Period): SQL | undefined {
    return and(
      eq(subOrders.vendorId, vendorId),
      notInArray(subOrders.status, [...VOID_SUB_ORDER_STATUSES]),
      notInArray(subOrders.escrowStatus, [...VOID_ESCROW_STATUSES]),
      gte(subOrders.createdAt, period.from),
      lt(subOrders.createdAt, period.to),
    );
  }
}

/**
 * `metadata.bankTransferRef` is what `EscrowSchedulerService` writes as
 * `AUTO-ESCROW-PAYOUT-<subOrderCode>`. `jsonb` is `unknown` at the type level,
 * so it is narrowed here instead of asserted.
 */
function readBankTransferRef(metadata: Record<string, unknown> | null): string | null {
  if (metadata === null) return null;
  const value = metadata['bankTransferRef'];
  return typeof value === 'string' ? value : null;
}
