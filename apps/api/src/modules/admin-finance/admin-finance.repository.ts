import { Injectable } from '@nestjs/common';
import { and, count, desc, eq, gte, inArray, lt, or, sql, type SQL } from 'drizzle-orm';

import { type Tx } from '@/core/database/drizzle.module.js';
import {
  disputes,
  financialLedgerEntries,
  orders,
  refunds,
  shipments,
  subOrders,
  vendors,
  type DisputeStatus,
  type ShippingStatus,
} from '@/core/database/schema/index.js';

import {
  ESCROW_ACTIVITY_TYPES,
  FINANCE_AUDIT_ACTIONS,
  FINANCE_TIME_ZONE,
  OPEN_REFUND_STATUSES,
  type EscrowActivityType,
  type EscrowStatusValue,
  type PayoutStatusValue,
  type RefundReasonValue,
  type RefundScopeValue,
  type RefundStatusValue,
  type SubOrderStatusValue,
} from './admin-finance.constants.js';
import { REFUND_VENDOR_SHARE, payableConditions } from './payable-sub-orders.js';
import { findOutstandingShippingDebts } from './shipping-debts.js';

/**
 * Every read of the finance desk's 1b/2a surface (DR-0045 §3). Read-only by
 * construction: no `insert`/`update`/`delete` appears in this file; the
 * Pha 4 writes live in `finance-*.repository.ts`.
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
  holdAction: string | null;
  holdReason: string | null;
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
  refundScope: RefundScopeValue;
  prorataBasisMinor: number | null;
  vendorBorneMinor: number | null;
  platformBorneMinor: number | null;
  commissionRateBps: number | null;
  subOrderPayableMinor: number | null;
  disputeStatus: DisputeStatus | null;
  /** The retrieval waybill's status; `null` when no goods are being fetched. */
  returnShippingStatus: ShippingStatus | null;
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

/*
 * The desk's own latest freeze/unfreeze audit of a sub-order (Q50). Only a
 * freeze the desk placed may be lifted by the desk; a dispute freeze is not
 * the accountant's to undo.
 */
const HOLD_ACTIONS = sql.raw(
  `'${FINANCE_AUDIT_ACTIONS.ESCROW_FROZEN}', '${FINANCE_AUDIT_ACTIONS.ESCROW_UNFROZEN}'`,
);

export function latestHoldAuditColumn(field: 'action' | 'reason'): SQL<string | null> {
  const pick = field === 'action' ? sql`a.action` : sql`a.after_state ->> 'reason'`;
  return sql<string | null>`(
    SELECT ${pick} FROM audit_logs a
    WHERE a.resource_type = 'SubOrder'
      AND a.resource_id = ${subOrders.id}::text
      AND a.action IN (${HOLD_ACTIONS})
    ORDER BY a.created_at DESC
    LIMIT 1
  )`;
}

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

  /** What the next payout batch could draw, over every delivery day (DR-0064). */
  async findPayoutForecast(holdCutoff: Date, tx: Tx): Promise<PayoutForecastRow> {
    const rows = await tx
      .select({
        vendorId: subOrders.vendorId,
        amount: sql<string>`COALESCE(SUM(${subOrders.vendorNetEarningMinor} - ${REFUND_VENDOR_SHARE}), 0)`,
        subOrders: sql<number>`COUNT(*)::int`,
      })
      .from(subOrders)
      .innerJoin(orders, eq(orders.id, subOrders.orderId))
      .where(and(...payableConditions(holdCutoff)))
      .groupBy(subOrders.vendorId);

    const debts = await findOutstandingShippingDebts(
      rows.map((row) => row.vendorId),
      tx,
    );
    return {
      amountMinor: rows.reduce(
        (sum, row) => sum + Math.max(0, toMinor(row.amount) - (debts.get(row.vendorId) ?? 0)),
        0,
      ),
      subOrderCount: rows.reduce((sum, row) => sum + row.subOrders, 0),
      vendorCount: rows.length,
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
        holdAction: latestHoldAuditColumn('action'),
        holdReason: latestHoldAuditColumn('reason'),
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
        refundScope: refunds.refundScope,
        prorataBasisMinor: refunds.prorataBasisMinor,
        vendorBorneMinor: refunds.vendorBorneMinor,
        platformBorneMinor: refunds.platformBorneMinor,
        commissionRateBps: subOrders.commissionRateBps,
        subOrderPayableMinor: subOrders.payableMinor,
        disputeStatus: disputes.status,
        returnShippingStatus: shipments.shippingStatus,
      })
      .from(refunds)
      .innerJoin(orders, eq(orders.id, refunds.orderId))
      .leftJoin(subOrders, eq(subOrders.id, refunds.subOrderId))
      .leftJoin(vendors, eq(vendors.id, refunds.vendorId))
      // At most one row each: `uq_disputes_refund`, then the shipment's primary key.
      .leftJoin(disputes, eq(disputes.refundId, refunds.id))
      .leftJoin(shipments, eq(shipments.id, disputes.returnShipmentId))
      .where(where)
      .orderBy(desc(refunds.createdAt), desc(refunds.id))
      .limit(query.limit)
      .offset((query.page - 1) * query.limit);

    return { rows, total: totalRows[0]?.total ?? 0 };
  }

  /** One row of `/finance/escrow`, after a freeze or unfreeze (Q50). */
  async findEscrowRowById(subOrderId: string, tx: Tx): Promise<EscrowDbRow | undefined> {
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
        holdAction: latestHoldAuditColumn('action'),
        holdReason: latestHoldAuditColumn('reason'),
      })
      .from(subOrders)
      .innerJoin(orders, eq(orders.id, subOrders.orderId))
      .innerJoin(vendors, eq(vendors.id, subOrders.vendorId))
      .where(eq(subOrders.id, subOrderId))
      .limit(1);
    return rows[0];
  }

  /** One row of `/finance/refunds`, after an allocation (4d). */
  async findRefundRowById(refundId: string, tx: Tx): Promise<RefundDbRow | undefined> {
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
        refundScope: refunds.refundScope,
        prorataBasisMinor: refunds.prorataBasisMinor,
        vendorBorneMinor: refunds.vendorBorneMinor,
        platformBorneMinor: refunds.platformBorneMinor,
        commissionRateBps: subOrders.commissionRateBps,
        subOrderPayableMinor: subOrders.payableMinor,
        disputeStatus: disputes.status,
        returnShippingStatus: shipments.shippingStatus,
      })
      .from(refunds)
      .innerJoin(orders, eq(orders.id, refunds.orderId))
      .leftJoin(subOrders, eq(subOrders.id, refunds.subOrderId))
      .leftJoin(vendors, eq(vendors.id, refunds.vendorId))
      // At most one row each: `uq_disputes_refund`, then the shipment's primary key.
      .leftJoin(disputes, eq(disputes.refundId, refunds.id))
      .leftJoin(shipments, eq(shipments.id, disputes.returnShipmentId))
      .where(eq(refunds.id, refundId))
      .limit(1);
    return rows[0];
  }
}
