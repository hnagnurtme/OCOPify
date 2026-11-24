import { Injectable } from '@nestjs/common';
import { and, count, desc, eq, inArray, or, sql, type SQL } from 'drizzle-orm';

import { type Tx } from '@/core/database/drizzle.module.js';
import {
  disputes,
  orders,
  refunds,
  rtoAssessments,
  shipments,
  shippingAdjustments,
  subOrders,
  vendorLedgerEntries,
  vendors,
  type ShippingAdjustmentStatus,
} from '@/core/database/schema/index.js';

import {
  FINANCE_AUDIT_ACTIONS,
  OPEN_DISPUTE_STATUSES,
  OPEN_REFUND_STATUSES,
  type RefundScopeValue,
  type RtoAssessmentStatusValue,
  type ShippingAdjustmentStatusValue,
} from './admin-finance.constants.js';

/*
 * Writes of the finance desk outside payouts and tax: the escrow freeze (Q50)
 * and step 4d. Runs inside `runAsAdmin` (DR-0047 §2: the new tables only take
 * writes in admin mode). Ledger entries are never written here: the service
 * calls `FinancialLedgerService`.
 */

export interface HoldTargetRow {
  id: string;
  vendorId: string;
  subOrderCode: string;
  status: string;
  escrowStatus: string;
  payoutStatus: string;
}

export interface RefundAllocationTarget {
  id: string;
  refundCode: string;
  vendorId: string | null;
  subOrderId: string | null;
  status: string;
  amountMinor: number;
  refundScope: RefundScopeValue;
  vendorBorneMinor: number | null;
  platformBorneMinor: number | null;
  prorataBasisMinor: number | null;
  payableMinor: number | null;
  commissionRateBps: number | null;
}

export interface RtoChargeDbRow {
  shipmentId: string;
  trackingCode: string;
  carrierCode: string;
  subOrderId: string;
  subOrderCode: string;
  orderId: string;
  orderCode: string;
  vendorId: string;
  vendorName: string;
  shippingStatus: string;
  shippingFeeMinor: number;
  outboundFeeMinor: number | null;
  returnFeeMinor: number | null;
  assessmentStatus: RtoAssessmentStatusValue | null;
  customerChargeMinor: number | null;
  debtRecordedAt: Date | null;
  debtAmountMinor: number | null;
  returnedAt: Date;
}

export interface RtoQuery {
  q?: string | undefined;
  recorded?: boolean | undefined;
  page: number;
  limit: number;
}

export interface ShippingAdjustmentDbRow {
  id: string;
  shipmentId: string;
  trackingCode: string;
  carrierCode: string;
  subOrderId: string;
  subOrderCode: string;
  orderId: string;
  vendorId: string;
  vendorName: string;
  declaredWeightGrams: number;
  actualWeightGrams: number;
  declaredLengthMm: number | null;
  declaredWidthMm: number | null;
  declaredHeightMm: number | null;
  actualLengthMm: number | null;
  actualWidthMm: number | null;
  actualHeightMm: number | null;
  declaredFeeMinor: number;
  actualFeeMinor: number;
  adjustmentMinor: number;
  status: ShippingAdjustmentStatusValue;
  disputeNote: string | null;
  resolvedAt: Date | null;
  createdAt: Date;
}

export interface ShippingAdjustmentQuery {
  q?: string | undefined;
  status?: ShippingAdjustmentStatusValue | undefined;
  page: number;
  limit: number;
}

export interface ShipmentForAdjustment {
  id: string;
  subOrderId: string;
  vendorId: string;
  weightGrams: number;
  shippingFeeMinor: number;
}

function likePattern(q: string): string {
  return `%${q.replace(/[\\%_]/g, (char) => `\\${char}`)}%`;
}

/** The dedupe key of the shop's RTO debt: one per returned shipment. */
export function rtoDebtKey(shipmentId: string): string {
  return `SHIPPING_DEBT_RETURN:SHIPMENT:${shipmentId}`;
}

/** The dedupe key of a weight/size deduction: one per adjustment. */
export function weightDebtKey(adjustmentId: string): string {
  return `SHIPPING_DEBT_WEIGHT:ADJUSTMENT:${adjustmentId}`;
}

const RTO_DEBT_RECORDED_AT = sql<Date | null>`(
  SELECT v.created_at FROM vendor_ledger_entries v
  WHERE v.dedupe_key = 'SHIPPING_DEBT_RETURN:SHIPMENT:' || ${shipments.id}::text
  LIMIT 1
)`;

const RTO_DEBT_AMOUNT = sql<string | null>`(
  SELECT v.amount_minor FROM vendor_ledger_entries v
  WHERE v.dedupe_key = 'SHIPPING_DEBT_RETURN:SHIPMENT:' || ${shipments.id}::text
  LIMIT 1
)`;

@Injectable()
export class FinanceOperationsRepository {
  /* ------------------------------------------------------------ escrow Q50 */

  async lockSubOrder(subOrderId: string, tx: Tx): Promise<HoldTargetRow | undefined> {
    const rows = await tx
      .select({
        id: subOrders.id,
        vendorId: subOrders.vendorId,
        subOrderCode: subOrders.subOrderCode,
        status: subOrders.status,
        escrowStatus: subOrders.escrowStatus,
        payoutStatus: subOrders.payoutStatus,
      })
      .from(subOrders)
      .where(eq(subOrders.id, subOrderId))
      .for('update')
      .limit(1);
    return rows[0];
  }

  /** The desk's latest freeze/unfreeze audit action on a sub-order. */
  async findLatestHoldAction(subOrderId: string, tx: Tx): Promise<string | null> {
    const result = await tx.execute<{ action: string }>(sql`
      SELECT action FROM audit_logs
      WHERE resource_type = 'SubOrder'
        AND resource_id = ${subOrderId}
        AND action IN (${FINANCE_AUDIT_ACTIONS.ESCROW_FROZEN}, ${FINANCE_AUDIT_ACTIONS.ESCROW_UNFROZEN})
      ORDER BY created_at DESC
      LIMIT 1
    `);
    return result.rows[0]?.action ?? null;
  }

  /** Open refunds or disputes keep a freeze that is not the desk's to lift. */
  async countOpenClaims(subOrderId: string, tx: Tx): Promise<number> {
    const refundRows = await tx
      .select({ total: count() })
      .from(refunds)
      .where(
        and(eq(refunds.subOrderId, subOrderId), inArray(refunds.status, [...OPEN_REFUND_STATUSES])),
      );
    const disputeRows = await tx
      .select({ total: count() })
      .from(disputes)
      .where(
        and(
          eq(disputes.subOrderId, subOrderId),
          inArray(disputes.status, [...OPEN_DISPUTE_STATUSES]),
        ),
      );
    return (refundRows[0]?.total ?? 0) + (disputeRows[0]?.total ?? 0);
  }

  async setEscrowStatus(
    subOrderId: string,
    from: 'HOLDING' | 'FROZEN',
    to: 'HOLDING' | 'FROZEN',
    tx: Tx,
  ): Promise<boolean> {
    const rows = await tx
      .update(subOrders)
      .set({ escrowStatus: to, updatedAt: new Date() })
      .where(and(eq(subOrders.id, subOrderId), eq(subOrders.escrowStatus, from)))
      .returning({ id: subOrders.id });
    return rows.length === 1;
  }

  /* ---------------------------------------------------- refund allocation */

  async lockRefund(refundId: string, tx: Tx): Promise<RefundAllocationTarget | undefined> {
    const rows = await tx
      .select({
        id: refunds.id,
        refundCode: refunds.refundCode,
        vendorId: refunds.vendorId,
        subOrderId: refunds.subOrderId,
        status: refunds.status,
        amountMinor: refunds.amountMinor,
        refundScope: refunds.refundScope,
        vendorBorneMinor: refunds.vendorBorneMinor,
        platformBorneMinor: refunds.platformBorneMinor,
        prorataBasisMinor: refunds.prorataBasisMinor,
        payableMinor: subOrders.payableMinor,
        commissionRateBps: subOrders.commissionRateBps,
      })
      .from(refunds)
      .leftJoin(subOrders, eq(subOrders.id, refunds.subOrderId))
      .where(eq(refunds.id, refundId))
      .for('update', { of: refunds })
      .limit(1);
    return rows[0];
  }

  async updateRefundAllocation(
    refundId: string,
    values: {
      refundScope: RefundScopeValue;
      prorataBasisMinor: number;
      vendorBorneMinor: number;
      platformBorneMinor: number;
    },
    tx: Tx,
  ): Promise<void> {
    await tx
      .update(refunds)
      .set({ ...values, updatedAt: new Date() })
      .where(eq(refunds.id, refundId));
  }

  /* ---------------------------------------------------------- RTO charges */

  private rtoSelect() {
    return {
      shipmentId: shipments.id,
      trackingCode: shipments.trackingCode,
      carrierCode: shipments.carrierCode,
      subOrderId: subOrders.id,
      subOrderCode: subOrders.subOrderCode,
      orderId: orders.id,
      orderCode: orders.orderCode,
      vendorId: vendors.id,
      vendorName: vendors.name,
      shippingStatus: shipments.shippingStatus,
      shippingFeeMinor: shipments.shippingFeeMinor,
      outboundFeeMinor: rtoAssessments.outboundFeeMinor,
      returnFeeMinor: rtoAssessments.returnFeeMinor,
      assessmentStatus: rtoAssessments.status,
      customerChargeMinor: rtoAssessments.customerChargeMinor,
      debtRecordedAt: RTO_DEBT_RECORDED_AT,
      debtAmountMinor: RTO_DEBT_AMOUNT,
      returnedAt: shipments.updatedAt,
    };
  }

  async findRtoPage(query: RtoQuery, tx: Tx): Promise<{ rows: RtoChargeDbRow[]; total: number }> {
    const conditions: (SQL | undefined)[] = [
      eq(shipments.shippingStatus, 'RETURNED'),
      eq(shipments.direction, 'FORWARD'),
    ];
    if (query.recorded === true) conditions.push(sql`${RTO_DEBT_RECORDED_AT} IS NOT NULL`);
    if (query.recorded === false) conditions.push(sql`${RTO_DEBT_RECORDED_AT} IS NULL`);
    if (query.q !== undefined) {
      const pattern = likePattern(query.q);
      conditions.push(
        or(
          sql`${shipments.trackingCode} ILIKE ${pattern}`,
          sql`${subOrders.subOrderCode} ILIKE ${pattern}`,
          sql`${vendors.name} ILIKE ${pattern}`,
        ),
      );
    }
    const where = and(...conditions);

    const totalRows = await tx
      .select({ total: count() })
      .from(shipments)
      .innerJoin(subOrders, eq(subOrders.id, shipments.subOrderId))
      .innerJoin(vendors, eq(vendors.id, shipments.vendorId))
      .where(where);

    const rows = await tx
      .select(this.rtoSelect())
      .from(shipments)
      .innerJoin(subOrders, eq(subOrders.id, shipments.subOrderId))
      .innerJoin(orders, eq(orders.id, subOrders.orderId))
      .innerJoin(vendors, eq(vendors.id, shipments.vendorId))
      .leftJoin(rtoAssessments, eq(rtoAssessments.shipmentId, shipments.id))
      .where(where)
      .orderBy(desc(shipments.updatedAt), desc(shipments.id))
      .limit(query.limit)
      .offset((query.page - 1) * query.limit);

    return { rows: rows.map(normaliseRto), total: totalRows[0]?.total ?? 0 };
  }

  async findRtoCharge(shipmentId: string, tx: Tx): Promise<RtoChargeDbRow | undefined> {
    const rows = await tx
      .select(this.rtoSelect())
      .from(shipments)
      .innerJoin(subOrders, eq(subOrders.id, shipments.subOrderId))
      .innerJoin(orders, eq(orders.id, subOrders.orderId))
      .innerJoin(vendors, eq(vendors.id, shipments.vendorId))
      .leftJoin(rtoAssessments, eq(rtoAssessments.shipmentId, shipments.id))
      .where(eq(shipments.id, shipmentId))
      .limit(1);
    const row = rows[0];
    return row === undefined ? undefined : normaliseRto(row);
  }

  /* ------------------------------------------------- shipping adjustments */

  private adjustmentSelect() {
    return {
      id: shippingAdjustments.id,
      shipmentId: shippingAdjustments.shipmentId,
      trackingCode: shipments.trackingCode,
      carrierCode: shipments.carrierCode,
      subOrderId: subOrders.id,
      subOrderCode: subOrders.subOrderCode,
      orderId: subOrders.orderId,
      vendorId: vendors.id,
      vendorName: vendors.name,
      declaredWeightGrams: shippingAdjustments.declaredWeightGrams,
      actualWeightGrams: shippingAdjustments.actualWeightGrams,
      declaredLengthMm: shippingAdjustments.declaredLengthMm,
      declaredWidthMm: shippingAdjustments.declaredWidthMm,
      declaredHeightMm: shippingAdjustments.declaredHeightMm,
      actualLengthMm: shippingAdjustments.actualLengthMm,
      actualWidthMm: shippingAdjustments.actualWidthMm,
      actualHeightMm: shippingAdjustments.actualHeightMm,
      declaredFeeMinor: shippingAdjustments.declaredFeeMinor,
      actualFeeMinor: shippingAdjustments.actualFeeMinor,
      adjustmentMinor: shippingAdjustments.adjustmentMinor,
      status: shippingAdjustments.status,
      disputeNote: shippingAdjustments.disputeNote,
      resolvedAt: shippingAdjustments.resolvedAt,
      createdAt: shippingAdjustments.createdAt,
    };
  }

  async findAdjustmentPage(
    query: ShippingAdjustmentQuery,
    tx: Tx,
  ): Promise<{ rows: ShippingAdjustmentDbRow[]; total: number }> {
    const conditions: (SQL | undefined)[] = [];
    if (query.status !== undefined) conditions.push(eq(shippingAdjustments.status, query.status));
    if (query.q !== undefined) {
      const pattern = likePattern(query.q);
      conditions.push(
        or(
          sql`${shipments.trackingCode} ILIKE ${pattern}`,
          sql`${subOrders.subOrderCode} ILIKE ${pattern}`,
          sql`${vendors.name} ILIKE ${pattern}`,
        ),
      );
    }
    const where = conditions.length === 0 ? undefined : and(...conditions);

    const totalRows = await tx
      .select({ total: count() })
      .from(shippingAdjustments)
      .innerJoin(shipments, eq(shipments.id, shippingAdjustments.shipmentId))
      .innerJoin(subOrders, eq(subOrders.id, shippingAdjustments.subOrderId))
      .innerJoin(vendors, eq(vendors.id, shippingAdjustments.vendorId))
      .where(where);

    const rows = await tx
      .select(this.adjustmentSelect())
      .from(shippingAdjustments)
      .innerJoin(shipments, eq(shipments.id, shippingAdjustments.shipmentId))
      .innerJoin(subOrders, eq(subOrders.id, shippingAdjustments.subOrderId))
      .innerJoin(vendors, eq(vendors.id, shippingAdjustments.vendorId))
      .where(where)
      .orderBy(desc(shippingAdjustments.createdAt), desc(shippingAdjustments.id))
      .limit(query.limit)
      .offset((query.page - 1) * query.limit);

    return { rows, total: totalRows[0]?.total ?? 0 };
  }

  async findAdjustment(
    id: string,
    tx: Tx,
    options: { lock?: boolean } = {},
  ): Promise<ShippingAdjustmentDbRow | undefined> {
    const base = tx
      .select(this.adjustmentSelect())
      .from(shippingAdjustments)
      .innerJoin(shipments, eq(shipments.id, shippingAdjustments.shipmentId))
      .innerJoin(subOrders, eq(subOrders.id, shippingAdjustments.subOrderId))
      .innerJoin(vendors, eq(vendors.id, shippingAdjustments.vendorId))
      .where(eq(shippingAdjustments.id, id))
      .limit(1);
    const rows =
      options.lock === true ? await base.for('update', { of: shippingAdjustments }) : await base;
    return rows[0];
  }

  async findShipment(shipmentId: string, tx: Tx): Promise<ShipmentForAdjustment | undefined> {
    const rows = await tx
      .select({
        id: shipments.id,
        subOrderId: shipments.subOrderId,
        vendorId: shipments.vendorId,
        weightGrams: shipments.weightGrams,
        shippingFeeMinor: shipments.shippingFeeMinor,
      })
      .from(shipments)
      .where(eq(shipments.id, shipmentId))
      .limit(1);
    return rows[0];
  }

  async hasAdjustmentFor(shipmentId: string, tx: Tx): Promise<boolean> {
    const rows = await tx
      .select({ id: shippingAdjustments.id })
      .from(shippingAdjustments)
      .where(eq(shippingAdjustments.shipmentId, shipmentId))
      .limit(1);
    return rows.length > 0;
  }

  async insertAdjustment(
    values: {
      shipment: ShipmentForAdjustment;
      actualWeightGrams: number;
      actualFeeMinor: number;
      actualLengthMm: number | null;
      actualWidthMm: number | null;
      actualHeightMm: number | null;
      createdByUserId: string;
    },
    tx: Tx,
  ): Promise<string> {
    const { shipment } = values;
    const [row] = await tx
      .insert(shippingAdjustments)
      .values({
        shipmentId: shipment.id,
        subOrderId: shipment.subOrderId,
        vendorId: shipment.vendorId,
        declaredWeightGrams: shipment.weightGrams,
        actualWeightGrams: values.actualWeightGrams,
        actualLengthMm: values.actualLengthMm,
        actualWidthMm: values.actualWidthMm,
        actualHeightMm: values.actualHeightMm,
        declaredFeeMinor: shipment.shippingFeeMinor,
        actualFeeMinor: values.actualFeeMinor,
        adjustmentMinor: values.actualFeeMinor - shipment.shippingFeeMinor,
        createdByUserId: values.createdByUserId,
      })
      .returning({ id: shippingAdjustments.id });
    if (row === undefined) throw new Error('Không tạo được bản ghi chênh lệch vận chuyển');
    return row.id;
  }

  async updateAdjustmentStatus(
    id: string,
    from: readonly ShippingAdjustmentStatus[],
    values: {
      status: ShippingAdjustmentStatus;
      disputeNote?: string;
      resolvedByUserId?: string;
    },
    tx: Tx,
  ): Promise<boolean> {
    const now = new Date();
    const rows = await tx
      .update(shippingAdjustments)
      .set({
        status: values.status,
        ...(values.disputeNote === undefined ? {} : { disputeNote: values.disputeNote }),
        ...(values.resolvedByUserId === undefined
          ? {}
          : { resolvedByUserId: values.resolvedByUserId, resolvedAt: now }),
        updatedAt: now,
      })
      .where(and(eq(shippingAdjustments.id, id), inArray(shippingAdjustments.status, [...from])))
      .returning({ id: shippingAdjustments.id });
    return rows.length === 1;
  }

  /** Whether a vendor ledger entry with this dedupe key exists. */
  async hasVendorEntry(dedupeKey: string, tx: Tx): Promise<boolean> {
    const rows = await tx
      .select({ id: vendorLedgerEntries.id })
      .from(vendorLedgerEntries)
      .where(eq(vendorLedgerEntries.dedupeKey, dedupeKey))
      .limit(1);
    return rows.length > 0;
  }
}

function normaliseRto(
  row: Omit<RtoChargeDbRow, 'debtAmountMinor' | 'debtRecordedAt'> & {
    debtAmountMinor: string | number | null;
    debtRecordedAt: Date | string | null;
  },
): RtoChargeDbRow {
  return {
    ...row,
    debtAmountMinor: row.debtAmountMinor === null ? null : Number(row.debtAmountMinor),
    debtRecordedAt:
      row.debtRecordedAt === null
        ? null
        : row.debtRecordedAt instanceof Date
          ? row.debtRecordedAt
          : new Date(row.debtRecordedAt),
  };
}
