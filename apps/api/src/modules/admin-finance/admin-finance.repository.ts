import { Injectable } from '@nestjs/common';
import { and, count, desc, eq, gte, inArray, lt, or, sql, type SQL } from 'drizzle-orm';

import { type Tx } from '@/core/database/drizzle.module.js';
import {
  financialLedgerEntries,
  orders,
  refunds,
  subOrders,
  vendors,
} from '@/core/database/schema/index.js';

import {
  ESCROW_ACTIVITY_TYPES,
  FINANCE_TIME_ZONE,
  OPEN_REFUND_STATUSES,
  type EscrowActivityType,
  type EscrowStatusValue,
  type PayoutStatusValue,
  type RefundReasonValue,
  type RefundStatusValue,
  type SubOrderStatusValue,
} from './admin-finance.constants.js';

/**
 * Every read of the finance desk (DR-0045 §3). Read-only by construction: no
 * `insert`/`update`/`delete` appears in this file.
 *
 * It runs inside `txManager.runAsAdmin`, whose `admin` RLS branch lets it see
 * across shops (Q44). The definitions of "held", "transaction volume" and
 * "service revenue" live here and nowhere else.
 */

export interface Period {
  from: Date;
  to: Date;
}

export interface PeriodTotalsRow {
  transactionVolumeMinor: number;
  serviceRevenueMinor: number;
}

export interface EscrowBalanceRow {
  heldMinor: number;
  heldCount: number;
  frozenMinor: number;
  frozenCount: number;
}

export interface PayoutForecastRow {
  amountMinor: number;
  subOrderCount: number;
  vendorCount: number;
}

export interface QueueRow {
  openRefundCount: number;
  vendorsMissingTaxIdCount: number;
}

export interface ActivityDbRow {
  id: string;
  entryType: EscrowActivityType;
  direction: 'CREDIT' | 'DEBIT';
  amountMinor: number;
  occurredAt: Date;
  subOrderCode: string | null;
  vendorId: string | null;
  vendorName: string | null;
}

export interface FlowDbRow {
  day: string;
  inflowMinor: number;
  releasedMinor: number;
}

export interface EscrowDbRow {
  subOrderId: string;
  subOrderCode: string;
  orderCode: string;
  vendorId: string;
  vendorName: string;
  payableMinor: number;
  status: SubOrderStatusValue;
  escrowStatus: EscrowStatusValue;
  payoutStatus: PayoutStatusValue;
  deliveredAt: Date | null;
  escrowReleaseAt: Date | null;
}

export interface EscrowQuery {
  q?: string | undefined;
  escrowStatus?: EscrowStatusValue | undefined;
  payoutStatus?: PayoutStatusValue | undefined;
  page: number;
  limit: number;
}

export interface RefundDbRow {
  id: string;
  refundCode: string;
  orderCode: string;
  subOrderCode: string | null;
  vendorId: string | null;
  vendorName: string | null;
  amountMinor: number;
  reason: RefundReasonValue;
  status: RefundStatusValue;
  isReturnRequired: boolean;
  destinationType: 'ORIGINAL_PAYMENT' | 'BANK_ACCOUNT' | 'PLATFORM_VOUCHER';
  notes: string | null;
  createdAt: Date;
  processedAt: Date | null;
}

export interface RefundQuery {
  q?: string | undefined;
  reason?: RefundReasonValue | undefined;
  status?: RefundStatusValue | undefined;
  page: number;
  limit: number;
}

/** `SUM` over a `bigint` comes back from `pg` as a numeric string. */
export function toMinor(value: string | number | null | undefined): number {
  if (value === null || value === undefined) return 0;
  const parsed = typeof value === 'number' ? value : Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
}

/** `ILIKE` metacharacters in user input are literals, not wildcards. */
function likePattern(q: string): string {
  return `%${q.replace(/[\\%_]/g, (char) => `\\${char}`)}%`;
}

function occurredIn(period: Period): SQL | undefined {
  return and(
    gte(financialLedgerEntries.occurredAt, period.from),
    lt(financialLedgerEntries.occurredAt, period.to),
  );
}

/*
 * A sub-order whose money is in the platform's hands (DR-0045 §3): still held
 * or frozen, past checkout, not cancelled, and actually paid — an online order
 * has `orders.paid_at`; a COD parcel is only paid once the carrier delivered
 * and collected it.
 */
const MONEY_HELD: SQL = sql`(
  ${subOrders.escrowStatus} IN ('HOLDING', 'FROZEN')
  AND ${subOrders.status} NOT IN ('PENDING_PAYMENT', 'CANCELLED')
  AND (
    ${orders.paidAt} IS NOT NULL
    OR (${orders.selectedPaymentMethod} = 'COD' AND ${subOrders.deliveredAt} IS NOT NULL)
  )
)`;

/*
 * The population of `/finance/escrow`: every sub-order past checkout, except a
 * cancelled one whose escrow never left `HOLDING` — it was cancelled before any
 * money arrived and has nothing for the desk to account for.
 */
const ESCROW_LIFECYCLE: SQL = sql`(
  ${subOrders.status} <> 'PENDING_PAYMENT'
  AND NOT (${subOrders.status} = 'CANCELLED' AND ${subOrders.escrowStatus} = 'HOLDING')
)`;

@Injectable()
export class AdminFinanceRepository {
  /** The two windowed figures of one period. */
  async findPeriodTotals(period: Period, tx: Tx): Promise<PeriodTotalsRow> {
    const rows = await tx
      .select({
        inflow: sql<string>`COALESCE(SUM(${financialLedgerEntries.amountMinor}) FILTER (
          WHERE ${financialLedgerEntries.accountBucket} = 'PLATFORM_ESCROW'
            AND ${financialLedgerEntries.direction} = 'CREDIT'
        ), 0)`,
        revenue: sql<string>`COALESCE(SUM(
          CASE WHEN ${financialLedgerEntries.direction} = 'CREDIT'
            THEN ${financialLedgerEntries.amountMinor}
            ELSE -${financialLedgerEntries.amountMinor} END
        ) FILTER (WHERE ${financialLedgerEntries.accountBucket} = 'PLATFORM_REVENUE'), 0)`,
      })
      .from(financialLedgerEntries)
      .where(occurredIn(period));

    const row = rows[0];
    return {
      transactionVolumeMinor: toMinor(row?.inflow),
      serviceRevenueMinor: toMinor(row?.revenue),
    };
  }

  async findEscrowBalance(tx: Tx): Promise<EscrowBalanceRow> {
    const rows = await tx
      .select({
        held: sql<string>`COALESCE(SUM(${subOrders.payableMinor}), 0)`,
        heldCount: sql<number>`COUNT(*)::int`,
        frozen: sql<string>`COALESCE(SUM(${subOrders.payableMinor}) FILTER (WHERE ${subOrders.escrowStatus} = 'FROZEN'), 0)`,
        frozenCount: sql<number>`(COUNT(*) FILTER (WHERE ${subOrders.escrowStatus} = 'FROZEN'))::int`,
      })
      .from(subOrders)
      .innerJoin(orders, eq(orders.id, subOrders.orderId))
      .where(MONEY_HELD);

    const row = rows[0];
    return {
      heldMinor: toMinor(row?.held),
      heldCount: row?.heldCount ?? 0,
      frozenMinor: toMinor(row?.frozen),
      frozenCount: row?.frozenCount ?? 0,
    };
  }

  async findPayoutForecast(tx: Tx): Promise<PayoutForecastRow> {
    const rows = await tx
      .select({
        amount: sql<string>`COALESCE(SUM(${subOrders.vendorNetEarningMinor}), 0)`,
        subOrders: sql<number>`COUNT(*)::int`,
        vendors: sql<number>`COUNT(DISTINCT ${subOrders.vendorId})::int`,
      })
      .from(subOrders)
      .where(eq(subOrders.payoutStatus, 'ELIGIBLE'));

    const row = rows[0];
    return {
      amountMinor: toMinor(row?.amount),
      subOrderCount: row?.subOrders ?? 0,
      vendorCount: row?.vendors ?? 0,
    };
  }

  async findQueue(tx: Tx): Promise<QueueRow> {
    const refundRows = await tx
      .select({ total: count() })
      .from(refunds)
      .where(inArray(refunds.status, [...OPEN_REFUND_STATUSES]));

    const vendorRows = await tx
      .select({ total: count() })
      .from(vendors)
      .where(
        and(
          eq(vendors.isActive, true),
          sql`(${vendors.taxId} IS NULL OR btrim(${vendors.taxId}) = '')`,
        ),
      );

    return {
      openRefundCount: refundRows[0]?.total ?? 0,
      vendorsMissingTaxIdCount: vendorRows[0]?.total ?? 0,
    };
  }

  async findRecentEscrowActivity(limit: number, tx: Tx): Promise<ActivityDbRow[]> {
    const rows = await tx
      .select({
        id: financialLedgerEntries.id,
        entryType: financialLedgerEntries.entryType,
        direction: financialLedgerEntries.direction,
        amountMinor: financialLedgerEntries.amountMinor,
        occurredAt: financialLedgerEntries.occurredAt,
        subOrderCode: subOrders.subOrderCode,
        vendorId: vendors.id,
        vendorName: vendors.name,
      })
      .from(financialLedgerEntries)
      .leftJoin(subOrders, eq(subOrders.id, financialLedgerEntries.subOrderId))
      .leftJoin(vendors, eq(vendors.id, financialLedgerEntries.vendorId))
      .where(
        and(
          eq(financialLedgerEntries.accountBucket, 'PLATFORM_ESCROW'),
          inArray(financialLedgerEntries.entryType, [...ESCROW_ACTIVITY_TYPES]),
        ),
      )
      .orderBy(desc(financialLedgerEntries.sequenceNo))
      .limit(limit);

    return rows.flatMap((row) => {
      const entryType = ESCROW_ACTIVITY_TYPES.find((type) => type === row.entryType);
      if (entryType === undefined) return [];
      return [{ ...row, entryType }];
    });
  }

  /**
   * Sparse per-day sums in `Asia/Ho_Chi_Minh`; the service fills the gaps.
   *
   * `sql.raw` for the zone, not a bind parameter: Drizzle renders the bucket in
   * SELECT, GROUP BY and ORDER BY with a distinct placeholder each time and
   * Postgres then sees three different expressions. The zone is a constant.
   */
  async findEscrowFlow(period: Period, tx: Tx): Promise<FlowDbRow[]> {
    const day = sql<string>`to_char(
      (${financialLedgerEntries.occurredAt} AT TIME ZONE '${sql.raw(FINANCE_TIME_ZONE)}')::date,
      'YYYY-MM-DD'
    )`;

    const rows = await tx
      .select({
        day,
        inflow: sql<string>`COALESCE(SUM(${financialLedgerEntries.amountMinor}) FILTER (
          WHERE ${financialLedgerEntries.direction} = 'CREDIT'
        ), 0)`,
        released: sql<string>`COALESCE(SUM(${financialLedgerEntries.amountMinor}) FILTER (
          WHERE ${financialLedgerEntries.direction} = 'DEBIT'
            AND ${financialLedgerEntries.entryType} = 'ESCROW_RELEASE_TO_VENDOR'
        ), 0)`,
      })
      .from(financialLedgerEntries)
      .where(and(eq(financialLedgerEntries.accountBucket, 'PLATFORM_ESCROW'), occurredIn(period)))
      .groupBy(day)
      .orderBy(day);

    return rows.map((row) => ({
      day: row.day,
      inflowMinor: toMinor(row.inflow),
      releasedMinor: toMinor(row.released),
    }));
  }

  async findEscrowPage(
    query: EscrowQuery,
    tx: Tx,
  ): Promise<{ rows: EscrowDbRow[]; total: number }> {
    const conditions: (SQL | undefined)[] = [ESCROW_LIFECYCLE];
    if (query.escrowStatus !== undefined) {
      conditions.push(eq(subOrders.escrowStatus, query.escrowStatus));
    }
    if (query.payoutStatus !== undefined) {
      conditions.push(eq(subOrders.payoutStatus, query.payoutStatus));
    }
    if (query.q !== undefined) {
      const pattern = likePattern(query.q);
      conditions.push(
        or(
          sql`${subOrders.subOrderCode} ILIKE ${pattern}`,
          sql`${orders.orderCode} ILIKE ${pattern}`,
          sql`${vendors.name} ILIKE ${pattern}`,
        ),
      );
    }
    const where = and(...conditions);

    const totalRows = await tx
      .select({ total: count() })
      .from(subOrders)
      .innerJoin(orders, eq(orders.id, subOrders.orderId))
      .innerJoin(vendors, eq(vendors.id, subOrders.vendorId))
      .where(where);

    const rows = await tx
      .select({
        subOrderId: subOrders.id,
        subOrderCode: subOrders.subOrderCode,
        orderCode: orders.orderCode,
        vendorId: vendors.id,
        vendorName: vendors.name,
        payableMinor: subOrders.payableMinor,
        status: subOrders.status,
        escrowStatus: subOrders.escrowStatus,
        payoutStatus: subOrders.payoutStatus,
        deliveredAt: subOrders.deliveredAt,
        escrowReleaseAt: subOrders.escrowReleaseAt,
      })
      .from(subOrders)
      .innerJoin(orders, eq(orders.id, subOrders.orderId))
      .innerJoin(vendors, eq(vendors.id, subOrders.vendorId))
      .where(where)
      .orderBy(desc(subOrders.createdAt), desc(subOrders.id))
      .limit(query.limit)
      .offset((query.page - 1) * query.limit);

    return { rows, total: totalRows[0]?.total ?? 0 };
  }

  async findRefundPage(
    query: RefundQuery,
    tx: Tx,
  ): Promise<{ rows: RefundDbRow[]; total: number }> {
    const conditions: (SQL | undefined)[] = [];
    if (query.reason !== undefined) conditions.push(eq(refunds.reason, query.reason));
    if (query.status !== undefined) conditions.push(eq(refunds.status, query.status));
    if (query.q !== undefined) {
      const pattern = likePattern(query.q);
      conditions.push(
        or(
          sql`${refunds.refundCode} ILIKE ${pattern}`,
          sql`${orders.orderCode} ILIKE ${pattern}`,
          sql`${subOrders.subOrderCode} ILIKE ${pattern}`,
          sql`${vendors.name} ILIKE ${pattern}`,
        ),
      );
    }
    const where = conditions.length === 0 ? undefined : and(...conditions);

    const totalRows = await tx
      .select({ total: count() })
      .from(refunds)
      .innerJoin(orders, eq(orders.id, refunds.orderId))
      .leftJoin(subOrders, eq(subOrders.id, refunds.subOrderId))
      .leftJoin(vendors, eq(vendors.id, refunds.vendorId))
      .where(where);

    const rows = await tx
      .select({
        id: refunds.id,
        refundCode: refunds.refundCode,
        orderCode: orders.orderCode,
        subOrderCode: subOrders.subOrderCode,
        vendorId: vendors.id,
        vendorName: vendors.name,
        amountMinor: refunds.amountMinor,
        reason: refunds.reason,
        status: refunds.status,
        isReturnRequired: refunds.isReturnRequired,
        destinationType: refunds.refundDestinationType,
        notes: refunds.notes,
        createdAt: refunds.createdAt,
        processedAt: refunds.processedAt,
      })
      .from(refunds)
      .innerJoin(orders, eq(orders.id, refunds.orderId))
      .leftJoin(subOrders, eq(subOrders.id, refunds.subOrderId))
      .leftJoin(vendors, eq(vendors.id, refunds.vendorId))
      .where(where)
      .orderBy(desc(refunds.createdAt), desc(refunds.id))
      .limit(query.limit)
      .offset((query.page - 1) * query.limit);

    return { rows, total: totalRows[0]?.total ?? 0 };
  }
}
