import { Injectable } from '@nestjs/common';
import {
  and,
  asc,
  count,
  desc,
  eq,
  ilike,
  inArray,
  isNull,
  lte,
  notExists,
  or,
  sql,
  type SQL,
} from 'drizzle-orm';
import { alias } from 'drizzle-orm/pg-core';

import { type Tx } from '@/core/database/drizzle.module.js';
import {
  auditLogs,
  carrierCallLogs,
  disputeEvidence,
  disputes,
  orders,
  refunds,
  rtoAssessments,
  shipments,
  subOrders,
  supportTicketMessages,
  supportTickets,
  users,
  vendors,
  type CarrierCallOutcome,
  type CarrierCallSource,
  type DisputeDecisionActor,
  type DisputeEvidenceKind,
  type DisputeReasonCode,
  type DisputeStatus,
  type RefundDestinationType,
  type RefundStatus,
  type RtoAssessmentStatus,
  type Shipment,
  type SupportTicketMediaItem,
} from '@/core/database/schema/index.js';
import { fastRefundInWindow, refundFundedSql } from '@/modules/payments/index.js';

import {
  DISPUTE_DECIDE_WINDOW_MS,
  DISPUTE_REASONS,
  RETRIEVAL_OVERDUE_MS,
  RTO_SHIPPING_STATUSES,
  SMALL_CLAIM_THRESHOLD_MINOR,
} from './disputes.constants.js';

/**
 * Every read and write of the dispute desk on `disputes`, `dispute_evidence`,
 * `rto_assessments` and `carrier_call_logs` (DR-0047). It runs inside
 * `txManager.runAsAdmin`: those tables are written only in `admin` mode, and
 * the `admin` RLS branch is what lets the desk see across shops (DR-0043 §4).
 * Refund and ledger rows are never written here: money moves through
 * `RefundService` and `FinancialLedgerService` (DR-0046 §6).
 */

export interface DisputeCaseRow {
  id: string;
  disputeCode: string;
  status: DisputeStatus;
  reasonCode: DisputeReasonCode;
  claimedAmountMinor: number;
  approvedAmountMinor: number | null;
  isFastTrack: boolean;
  isNearExpiryException: boolean;
  autoResolveAt: Date | null;
  description: string | null;
  createdAt: Date;
  decidedAt: Date | null;
  decidedByActor: DisputeDecisionActor | null;
  decisionNote: string | null;
  refundId: string | null;
  refundCode: string | null;
  refundStatus: RefundStatus | null;
  refundDestinationType: RefundDestinationType | null;
  refundIsReturnRequired: boolean | null;
  subOrderId: string;
  subOrderCode: string;
  subOrderStatus: string;
  escrowStatus: string;
  orderCode: string;
  customerId: string;
  customerName: string;
  vendorId: string;
  vendorName: string;
  returnShipmentId: string | null;
  returnTrackingCode: string | null;
  returnShippingStatus: string | null;
  returnDeliveredAt: Date | null;
  returnReceivedAt: Date | null;
  decideByAt: Date | null;
  retrievalPickByAt: Date | null;
  vendorReviewByAt: Date | null;
}

export interface PageQuery<TStatus extends string> {
  q?: string | undefined;
  status: TStatus;
  page: number;
  limit: number;
}

export interface DisputeSummaryRow {
  openCases: number;
  openCasesAtDayStart: number;
  smallClaimsOpen: number;
  autoResolvePending: number;
  nextAutoResolveAt: Date | null;
  overdueRetrievals: number;
  frozenAmountMinor: number;
  frozenSubOrderCount: number;
  pendingRto: number;
  pendingRtoAtDayStart: number;
}

export interface DisputeEvidenceRow {
  disputeId: string;
  kind: DisputeEvidenceKind;
  externalUrl: string | null;
}

export interface TicketEvidenceRow {
  customerUserId: string;
  orderRef: string;
  media: SupportTicketMediaItem[];
}

export interface TicketMessageRow {
  customerUserId: string;
  orderRef: string;
  body: string;
  createdAt: Date;
}

export interface AuditInput {
  actorId: string | null;
  vendorId: string | null;
  action: string;
  resourceType: string;
  resourceId: string;
  beforeState: Record<string, unknown>;
  afterState: Record<string, unknown>;
}

export interface DecisionUpdate {
  status: DisputeStatus;
  approvedAmountMinor: number | null;
  decidedAt: Date;
  decidedByActor: DisputeDecisionActor;
  decidedByUserId: string | null;
  decisionNote: string | null;
  returnShipmentId: string | null;
  retrievalPickByAt?: Date | null;
}

export interface RtoAssessmentRow {
  id: string;
  status: RtoAssessmentStatus;
  deliveryAttempts: number;
  outboundFeeMinor: number;
  returnFeeMinor: number;
  customerChargeMinor: number | null;
  carrierCompensationMinor: number | null;
  note: string | null;
  assessedAt: Date | null;
  decideByAt: Date | null;
  createdAt: Date;
  shipmentId: string;
  trackingCode: string;
  carrierCode: string;
  shippingStatus: string;
  shipmentAttempts: { attemptNo: number; occurredAt: string; reason: string }[] | null;
  subOrderId: string;
  subOrderCode: string;
  subOrderEscrowStatus: string;
  orderId: string;
  orderCode: string;
  paymentMethod: string;
  vendorId: string;
  vendorName: string;
  customerId: string;
  customerName: string;
}

export interface CarrierCallRow {
  id: string;
  rtoAssessmentId: string | null;
  calledAt: Date;
  outcome: CarrierCallOutcome;
  durationSeconds: number;
  note: string | null;
  source: CarrierCallSource;
}

export interface NewCarrierCall {
  shipmentId: string;
  rtoAssessmentId: string;
  carrierCode: string;
  calledAt: Date;
  outcome: CarrierCallOutcome;
  note: string | null;
}

export interface RtoAssessmentUpdate {
  status: RtoAssessmentStatus;
  customerChargeMinor: number | null;
  carrierCompensationMinor: number | null;
  note: string | null;
  assessedAt: Date;
  assessedByActor: 'USER' | 'SYSTEM_CRON';
  assessedByUserId: string | null;
}

/** `ILIKE` metacharacters in user input are literals, not wildcards. */
function escapeLike(value: string): string {
  return value.replace(/[\\%_]/g, (char) => `\\${char}`);
}

/** `SUM` over a `bigint` comes back from `pg` as a numeric string. */
function toMinor(value: string | number | null | undefined): number {
  if (value === null || value === undefined) return 0;
  const parsed = typeof value === 'number' ? value : Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
}

function toDate(value: string | Date | null | undefined): Date | null {
  if (value === null || value === undefined) return null;
  const parsed = value instanceof Date ? value : new Date(value);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

const returnShipments = alias(shipments, 'return_shipment');

const CASE_COLUMNS = {
  id: disputes.id,
  disputeCode: disputes.disputeCode,
  status: disputes.status,
  reasonCode: disputes.reasonCode,
  claimedAmountMinor: disputes.claimedAmountMinor,
  approvedAmountMinor: disputes.approvedAmountMinor,
  isFastTrack: disputes.isFastTrack,
  isNearExpiryException: disputes.isNearExpiryException,
  autoResolveAt: disputes.autoResolveAt,
  description: disputes.description,
  createdAt: disputes.createdAt,
  decidedAt: disputes.decidedAt,
  decidedByActor: disputes.decidedByActor,
  decisionNote: disputes.decisionNote,
  refundId: refunds.id,
  refundCode: refunds.refundCode,
  refundStatus: refunds.status,
  refundDestinationType: refunds.refundDestinationType,
  refundIsReturnRequired: refunds.isReturnRequired,
  subOrderId: subOrders.id,
  subOrderCode: subOrders.subOrderCode,
  subOrderStatus: subOrders.status,
  escrowStatus: subOrders.escrowStatus,
  orderCode: orders.orderCode,
  customerId: users.id,
  customerName: users.fullName,
  vendorId: vendors.id,
  vendorName: vendors.name,
  returnShipmentId: returnShipments.id,
  returnTrackingCode: returnShipments.trackingCode,
  returnShippingStatus: returnShipments.shippingStatus,
  returnDeliveredAt: returnShipments.deliveredAt,
  returnReceivedAt: returnShipments.returnReceivedAt,
  decideByAt: disputes.decideByAt,
  retrievalPickByAt: disputes.retrievalPickByAt,
  vendorReviewByAt: disputes.vendorReviewByAt,
};

const RTO_COLUMNS = {
  id: rtoAssessments.id,
  status: rtoAssessments.status,
  deliveryAttempts: rtoAssessments.deliveryAttempts,
  outboundFeeMinor: rtoAssessments.outboundFeeMinor,
  returnFeeMinor: rtoAssessments.returnFeeMinor,
  customerChargeMinor: rtoAssessments.customerChargeMinor,
  carrierCompensationMinor: rtoAssessments.carrierCompensationMinor,
  note: rtoAssessments.note,
  assessedAt: rtoAssessments.assessedAt,
  decideByAt: rtoAssessments.decideByAt,
  createdAt: rtoAssessments.createdAt,
  shipmentId: shipments.id,
  trackingCode: shipments.trackingCode,
  carrierCode: shipments.carrierCode,
  shippingStatus: shipments.shippingStatus,
  shipmentAttempts: shipments.deliveryAttempts,
  subOrderId: subOrders.id,
  subOrderCode: subOrders.subOrderCode,
  subOrderEscrowStatus: subOrders.escrowStatus,
  orderId: orders.id,
  orderCode: orders.orderCode,
  paymentMethod: orders.selectedPaymentMethod,
  vendorId: vendors.id,
  vendorName: vendors.name,
  customerId: users.id,
  customerName: users.fullName,
};

/** The shipment is some dispute's return waybill, not a forward delivery. */

@Injectable()
export class DisputesRepository {
  // ── Cases ────────────────────────────────────────────────────────────────

  /** Cases of one status, oldest first: the case closest to its deadline is on top. */
  async findCasePage(
    query: PageQuery<DisputeStatus>,
    tx: Tx,
  ): Promise<{ rows: DisputeCaseRow[]; total: number }> {
    const conditions: SQL[] = [eq(disputes.status, query.status)];
    if (query.q !== undefined) {
      conditions.push(ilike(subOrders.subOrderCode, `%${escapeLike(query.q)}%`));
    }
    const where = and(...conditions);

    const rows = await this.caseSelect(tx)
      .where(where)
      .orderBy(asc(disputes.createdAt), asc(disputes.id))
      .limit(query.limit)
      .offset((query.page - 1) * query.limit);

    const totals = await tx
      .select({ total: count() })
      .from(disputes)
      .innerJoin(subOrders, eq(subOrders.id, disputes.subOrderId))
      .where(where);

    return { rows, total: totals[0]?.total ?? 0 };
  }

  /** One case by dispute id, whatever its status; `null` when absent. */
  async findCaseById(id: string, tx: Tx): Promise<DisputeCaseRow | null> {
    const rows = await this.caseSelect(tx).where(eq(disputes.id, id)).limit(1);
    return rows[0] ?? null;
  }

  /**
   * Row lock on one dispute before deciding it. `skipLocked` is for the job:
   * a case an officer is deciding right now is left to the officer.
   */
  async lockDispute(id: string, tx: Tx, skipLocked = false): Promise<boolean> {
    const rows = await tx
      .select({ id: disputes.id })
      .from(disputes)
      .where(eq(disputes.id, id))
      .for('update', skipLocked ? { skipLocked: true } : {});
    return rows.length > 0;
  }

  /**
   * Q52 fast refunds per customer in the rolling window, including the cases
   * themselves; the caller takes out the case being shown. One query a page.
   */
  async countFastRefundsByBuyer(
    buyerIds: string[],
    now: Date,
    tx: Tx,
  ): Promise<{ counts: Map<string, number>; counted: Set<string> }> {
    if (buyerIds.length === 0) return { counts: new Map(), counted: new Set() };
    const rows = await tx
      .select({ id: disputes.id, buyerId: disputes.buyerId })
      .from(disputes)
      .where(and(inArray(disputes.buyerId, buyerIds), fastRefundInWindow(now)));
    const counts = new Map<string, number>();
    for (const row of rows) counts.set(row.buyerId, (counts.get(row.buyerId) ?? 0) + 1);
    return { counts, counted: new Set(rows.map((row) => row.id)) };
  }

  /** The case goes back to the desk (DR-0057 B4): no decision on it any more. */
  async reopenCase(id: string, decideByAt: Date, now: Date, tx: Tx): Promise<void> {
    await tx
      .update(disputes)
      .set({
        status: 'PENDING',
        approvedAmountMinor: null,
        decidedAt: null,
        decidedByActor: null,
        decidedByUserId: null,
        decisionNote: null,
        decideByAt,
        retrievalPickByAt: null,
        vendorReviewByAt: null,
        updatedAt: now,
      })
      .where(eq(disputes.id, id));
  }

  async setVendorReviewDeadline(id: string, at: Date, tx: Tx): Promise<void> {
    await tx
      .update(disputes)
      .set({ vendorReviewByAt: at, updatedAt: new Date() })
      .where(eq(disputes.id, id));
  }

  /** The vendor (or the job for it) has the goods back: the case closes. */
  async closeRetrieval(id: string, now: Date, tx: Tx): Promise<void> {
    await tx
      .update(disputes)
      .set({ status: 'APPROVED_WITH_RETURN', updatedAt: now })
      .where(eq(disputes.id, id));
  }

  /** Cases still `PENDING` past their 7-day deadline (DR-0057 B7), oldest first. */
  async findDueDecisions(now: Date, limit: number, tx: Tx): Promise<string[]> {
    const rows = await tx
      .select({ id: disputes.id })
      .from(disputes)
      .where(
        and(
          eq(disputes.status, 'PENDING'),
          lte(disputes.decideByAt, now),
          refundFundedSql(disputes.subOrderId),
        ),
      )
      .orderBy(asc(disputes.decideByAt))
      .limit(limit);
    return rows.map((row) => row.id);
  }

  /** The open retrieval of a sub-order, if any. */
  async findRetrievingCaseId(subOrderId: string, tx: Tx): Promise<string | null> {
    const rows = await tx
      .select({ id: disputes.id })
      .from(disputes)
      .where(and(eq(disputes.subOrderId, subOrderId), eq(disputes.status, 'RETRIEVING')))
      .limit(1);
    return rows[0]?.id ?? null;
  }

  /**
   * Retrievals the job must move on (DR-0057 B5, B6): the courier never
   * picked up past `retrieval_pick_by_at`, the goods reached the vendor and
   * need a review deadline, or the vendor's review deadline passed.
   */
  async findRetrievalsToSweep(now: Date, limit: number, tx: Tx): Promise<string[]> {
    const rows = await tx
      .select({ id: disputes.id })
      .from(disputes)
      .innerJoin(shipments, eq(shipments.id, disputes.returnShipmentId))
      .where(
        and(
          eq(disputes.status, 'RETRIEVING'),
          or(
            and(
              eq(shipments.shippingStatus, 'READY_TO_PICK'),
              lte(disputes.retrievalPickByAt, now),
            ),
            and(eq(shipments.shippingStatus, 'DELIVERED'), isNull(disputes.vendorReviewByAt)),
            and(lte(disputes.vendorReviewByAt, now), refundFundedSql(disputes.subOrderId)),
          ),
        ),
      )
      .orderBy(asc(disputes.updatedAt))
      .limit(limit);
    return rows.map((row) => row.id);
  }

  async findShipmentById(id: string, tx: Tx): Promise<Shipment | null> {
    const rows = await tx.select().from(shipments).where(eq(shipments.id, id)).limit(1);
    return rows[0] ?? null;
  }

  async cancelShipment(shipmentId: string, now: Date, tx: Tx): Promise<void> {
    await tx
      .update(shipments)
      .set({ shippingStatus: 'CANCELLED', updatedAt: now })
      .where(eq(shipments.id, shipmentId));
  }

  async markShipmentReceived(
    shipmentId: string,
    condition: 'RESELLABLE' | 'DISCARDED' | 'MISMATCH',
    now: Date,
    tx: Tx,
  ): Promise<void> {
    await tx
      .update(shipments)
      .set({ returnReceivedAt: now, returnCondition: condition, updatedAt: now })
      .where(eq(shipments.id, shipmentId));
  }

  async updateDecision(id: string, update: DecisionUpdate, tx: Tx): Promise<void> {
    await tx
      .update(disputes)
      .set({ ...update, updatedAt: update.decidedAt })
      .where(eq(disputes.id, id));
  }

  /**
   * Evidence filed with the complaint. Rows that point at an uploaded media
   * asset carry no URL here: TODO(plan10-4f-media-evidence).
   */
  async findDisputeEvidence(disputeIds: string[], tx: Tx): Promise<DisputeEvidenceRow[]> {
    if (disputeIds.length === 0) return [];
    return tx
      .select({
        disputeId: disputeEvidence.disputeId,
        kind: disputeEvidence.kind,
        externalUrl: disputeEvidence.externalUrl,
      })
      .from(disputeEvidence)
      .where(inArray(disputeEvidence.disputeId, disputeIds))
      .orderBy(asc(disputeEvidence.createdAt));
  }

  /**
   * Customer-side media of tickets whose free-text `order_ref` equals one of
   * `orderRefs` (plan/10 §2.3: `order_ref` has no key). The caller matches the
   * customer too, so a ticket naming someone else's order is never shown.
   */
  async findTicketEvidence(orderRefs: string[], tx: Tx): Promise<TicketEvidenceRow[]> {
    if (orderRefs.length === 0) return [];

    return tx
      .select({
        customerUserId: supportTickets.customerUserId,
        orderRef: sql<string>`${supportTickets.orderRef}`,
        media: supportTicketMessages.media,
      })
      .from(supportTicketMessages)
      .innerJoin(supportTickets, eq(supportTickets.id, supportTicketMessages.ticketId))
      .where(
        and(
          inArray(supportTickets.orderRef, orderRefs),
          isNull(supportTickets.deletedAt),
          eq(supportTicketMessages.authorSide, 'CUSTOMER'),
        ),
      )
      .orderBy(asc(supportTicketMessages.createdAt));
  }

  /** Customer messages of tickets naming one of `orderRefs` ("Phản ánh từ Khách hàng"). */
  async findTicketMessages(orderRefs: string[], tx: Tx): Promise<TicketMessageRow[]> {
    if (orderRefs.length === 0) return [];

    return tx
      .select({
        customerUserId: supportTickets.customerUserId,
        orderRef: sql<string>`${supportTickets.orderRef}`,
        body: supportTicketMessages.body,
        createdAt: supportTicketMessages.createdAt,
      })
      .from(supportTicketMessages)
      .innerJoin(supportTickets, eq(supportTickets.id, supportTicketMessages.ticketId))
      .where(
        and(
          inArray(supportTickets.orderRef, orderRefs),
          isNull(supportTickets.deletedAt),
          eq(supportTicketMessages.authorSide, 'CUSTOMER'),
        ),
      )
      .orderBy(desc(supportTicketMessages.createdAt));
  }

  /**
   * The first forward shipment of a sub-order: the address pair a return
   * waybill swaps. A dispute's own return waybill never counts.
   */
  async findForwardShipment(subOrderId: string, tx: Tx): Promise<Shipment | null> {
    const rows = await tx
      .select()
      .from(shipments)
      .where(and(eq(shipments.subOrderId, subOrderId), eq(shipments.direction, 'FORWARD')))
      .orderBy(asc(shipments.createdAt))
      .limit(1);
    return rows[0] ?? null;
  }

  /**
   * "Vận đơn thu hồi": a new shipment from the customer back to the vendor,
   * same carrier, no COD, `direction = 'RETURN'` (migration 0051) so the
   * carrier events never move the sub-order along the forward path.
   */
  async insertReturnShipment(forward: Shipment, trackingCode: string, tx: Tx): Promise<Shipment> {
    const [created] = await tx
      .insert(shipments)
      .values({
        subOrderId: forward.subOrderId,
        orderId: forward.orderId,
        vendorId: forward.vendorId,
        carrierCode: forward.carrierCode,
        trackingCode,
        direction: 'RETURN',
        shippingStatus: 'READY_TO_PICK',
        codAmountMinor: 0,
        // DR-0057 C3: one leg at the forward tariff until the carrier quotes its own.
        shippingFeeMinor: forward.shippingFeeMinor,
        weightGrams: forward.weightGrams,
        senderAddressSnapshot: forward.recipientAddressSnapshot,
        recipientAddressSnapshot: forward.senderAddressSnapshot,
        carrierNotes: 'Vận đơn thu hồi hàng theo phán quyết tranh chấp',
      })
      .returning();
    if (!created) throw new Error('Không thể tạo vận đơn thu hồi.');
    return created;
  }

  /** Fast-track cases due at `now`, oldest deadline first. */
  async findDueAutoResolve(now: Date, limit: number, tx: Tx): Promise<string[]> {
    const rows = await tx
      .select({ id: disputes.id })
      .from(disputes)
      .where(
        and(
          eq(disputes.status, 'PENDING'),
          eq(disputes.isFastTrack, true),
          lte(disputes.autoResolveAt, now),
          refundFundedSql(disputes.subOrderId),
        ),
      )
      .orderBy(asc(disputes.autoResolveAt))
      .limit(limit);
    return rows.map((row) => row.id);
  }

  /**
   * Open dispute refunds filed before step 4f have no `disputes` row. This
   * opens one per refund, never fast-track: the 2-hour promise was never
   * made to those customers. Idempotent through `uq_disputes_refund` and
   * `uq_disputes_open_sub_order`.
   */
  async openMissingDisputes(limit: number, tx: Tx): Promise<number> {
    const candidates = await tx
      .select({
        refundId: refunds.id,
        notes: refunds.notes,
        amountMinor: refunds.amountMinor,
        createdAt: refunds.createdAt,
        subOrderId: subOrders.id,
        subOrderCode: subOrders.subOrderCode,
        vendorId: subOrders.vendorId,
        buyerId: subOrders.buyerId,
      })
      .from(refunds)
      .innerJoin(subOrders, eq(subOrders.id, refunds.subOrderId))
      .where(
        and(
          inArray(refunds.reason, [...DISPUTE_REASONS]),
          inArray(refunds.status, ['PENDING', 'PROCESSING']),
          sql`${refunds.amountMinor} > 0`,
          notExists(
            tx
              .select({ one: sql`1` })
              .from(disputes)
              .where(eq(disputes.refundId, refunds.id)),
          ),
        ),
      )
      .orderBy(asc(refunds.createdAt))
      .limit(limit);

    if (candidates.length === 0) return 0;

    const inserted = await tx
      .insert(disputes)
      .values(
        candidates.map((row) => ({
          disputeCode: `DSP-${row.subOrderCode}-${row.refundId.slice(0, 8)}`,
          subOrderId: row.subOrderId,
          vendorId: row.vendorId,
          buyerId: row.buyerId,
          refundId: row.refundId,
          reasonCode: 'QUALITY_ISSUE' as const,
          description: row.notes,
          claimedAmountMinor: row.amountMinor,
          decideByAt: new Date(row.createdAt.getTime() + DISPUTE_DECIDE_WINDOW_MS),
          createdAt: row.createdAt,
        })),
      )
      .onConflictDoNothing()
      .returning({ id: disputes.id });
    return inserted.length;
  }

  // ── Overview ─────────────────────────────────────────────────────────────

  /**
   * The desk's headline numbers now and at `dayStart`. With `decided_at` and
   * `assessed_at` stored, "at day start" is exact: a row was open then if it
   * existed and had not been decided yet.
   */
  async findSummary(dayStart: Date, now: Date, tx: Tx): Promise<DisputeSummaryRow> {
    const at = sql`${dayStart.toISOString()}::timestamptz`;
    const overdueBefore = sql`${new Date(now.getTime() - RETRIEVAL_OVERDUE_MS).toISOString()}::timestamptz`;
    const isPending = sql`${disputes.status} = 'PENDING'`;

    const disputeRows = await tx
      .select({
        open: sql<number>`(COUNT(*) FILTER (WHERE ${isPending}))::int`,
        openAtDayStart: sql<number>`(COUNT(*) FILTER (WHERE ${disputes.createdAt} < ${at} AND (${isPending} OR ${disputes.decidedAt} >= ${at})))::int`,
        smallClaims: sql<number>`(COUNT(*) FILTER (WHERE ${isPending} AND ${disputes.claimedAmountMinor} <= ${SMALL_CLAIM_THRESHOLD_MINOR}))::int`,
        autoResolve: sql<number>`(COUNT(*) FILTER (WHERE ${isPending} AND ${disputes.isFastTrack}))::int`,
        nextAutoResolveAt: sql<
          string | null
        >`MIN(${disputes.autoResolveAt}) FILTER (WHERE ${isPending} AND ${disputes.isFastTrack})`,
      })
      .from(disputes);

    const retrievalRows = await tx
      .select({ overdue: sql<number>`COUNT(*)::int` })
      .from(disputes)
      .innerJoin(shipments, eq(shipments.id, disputes.returnShipmentId))
      .where(
        and(
          eq(disputes.status, 'RETRIEVING'),
          eq(shipments.shippingStatus, 'READY_TO_PICK'),
          sql`${disputes.decidedAt} < ${overdueBefore}`,
        ),
      );

    const escrowRows = await tx
      .select({
        amount: sql<string>`COALESCE(SUM(${subOrders.payableMinor}), 0)`,
        subOrders: sql<number>`COUNT(*)::int`,
      })
      .from(subOrders)
      .where(eq(subOrders.escrowStatus, 'FROZEN'));

    const isRtoPending = sql`${rtoAssessments.status} = 'PENDING'`;
    const rtoRows = await tx
      .select({
        pending: sql<number>`(COUNT(*) FILTER (WHERE ${isRtoPending}))::int`,
        pendingAtDayStart: sql<number>`(COUNT(*) FILTER (WHERE ${rtoAssessments.createdAt} < ${at} AND (${isRtoPending} OR ${rtoAssessments.assessedAt} >= ${at})))::int`,
      })
      .from(rtoAssessments);

    const dispute = disputeRows[0];
    const escrow = escrowRows[0];
    const rto = rtoRows[0];

    return {
      openCases: dispute?.open ?? 0,
      openCasesAtDayStart: dispute?.openAtDayStart ?? 0,
      smallClaimsOpen: dispute?.smallClaims ?? 0,
      autoResolvePending: dispute?.autoResolve ?? 0,
      nextAutoResolveAt: toDate(dispute?.nextAutoResolveAt),
      overdueRetrievals: retrievalRows[0]?.overdue ?? 0,
      frozenAmountMinor: toMinor(escrow?.amount),
      frozenSubOrderCount: escrow?.subOrders ?? 0,
      pendingRto: rto?.pending ?? 0,
      pendingRtoAtDayStart: rto?.pendingAtDayStart ?? 0,
    };
  }

  // ── RTO assessments ──────────────────────────────────────────────────────

  /**
   * Shipments back with the vendor (or on the way) that nobody assessed yet.
   * A dispute's return waybill is not an RTO.
   */
  async findRtoCandidates(limit: number, tx: Tx): Promise<Shipment[]> {
    return tx
      .select()
      .from(shipments)
      .where(
        and(
          inArray(shipments.shippingStatus, [...RTO_SHIPPING_STATUSES]),
          notExists(
            tx
              .select({ one: sql`1` })
              .from(rtoAssessments)
              .where(eq(rtoAssessments.shipmentId, shipments.id)),
          ),
          eq(shipments.direction, 'FORWARD'),
        ),
      )
      .orderBy(asc(shipments.updatedAt))
      .limit(limit);
  }

  /** `null` when another sweep opened it first (`uq_rto_assessments_shipment`). */
  async insertRtoAssessment(
    shipment: Shipment,
    values: {
      deliveryAttempts: number;
      outboundFeeMinor: number;
      returnFeeMinor: number;
      decideByAt: Date | null;
    },
    tx: Tx,
  ): Promise<string | null> {
    const rows = await tx
      .insert(rtoAssessments)
      .values({
        shipmentId: shipment.id,
        subOrderId: shipment.subOrderId,
        vendorId: shipment.vendorId,
        ...values,
      })
      .onConflictDoNothing()
      .returning({ id: rtoAssessments.id });
    return rows[0]?.id ?? null;
  }

  /**
   * Assessments still `PENDING` past their deadline. A row opened while the
   * parcel was still `RETURNING` has no `decide_by_at`; its clock starts when
   * the parcel reaches the vendor.
   */
  async findDueRtoVerdicts(now: Date, windowMs: number, limit: number, tx: Tx): Promise<string[]> {
    const due = new Date(now.getTime() - windowMs);
    const rows = await tx
      .select({ id: rtoAssessments.id })
      .from(rtoAssessments)
      .innerJoin(shipments, eq(shipments.id, rtoAssessments.shipmentId))
      .where(
        and(
          eq(rtoAssessments.status, 'PENDING'),
          eq(shipments.shippingStatus, 'RETURNED'),
          or(
            lte(rtoAssessments.decideByAt, now),
            and(isNull(rtoAssessments.decideByAt), lte(shipments.returnedAt, due)),
          ),
        ),
      )
      .orderBy(asc(rtoAssessments.createdAt))
      .limit(limit);
    return rows.map((row) => row.id);
  }

  async insertCarrierCalls(calls: NewCarrierCall[], tx: Tx): Promise<void> {
    if (calls.length === 0) return;
    await tx.insert(carrierCallLogs).values(
      calls.map((call) => ({
        shipmentId: call.shipmentId,
        rtoAssessmentId: call.rtoAssessmentId,
        carrierCode: call.carrierCode,
        source: 'MOCK_CARRIER' as const,
        calledAt: call.calledAt,
        outcome: call.outcome,
        durationSeconds: 0,
        note: call.note,
      })),
    );
  }

  async findRtoPage(
    query: PageQuery<RtoAssessmentStatus>,
    tx: Tx,
  ): Promise<{ rows: RtoAssessmentRow[]; total: number }> {
    const conditions: SQL[] = [eq(rtoAssessments.status, query.status)];
    if (query.q !== undefined) {
      conditions.push(ilike(shipments.trackingCode, `%${escapeLike(query.q)}%`));
    }
    const where = and(...conditions);

    const rows = await this.rtoSelect(tx)
      .where(where)
      .orderBy(asc(rtoAssessments.createdAt), asc(rtoAssessments.id))
      .limit(query.limit)
      .offset((query.page - 1) * query.limit);

    const totals = await tx
      .select({ total: count() })
      .from(rtoAssessments)
      .innerJoin(shipments, eq(shipments.id, rtoAssessments.shipmentId))
      .where(where);

    return { rows, total: totals[0]?.total ?? 0 };
  }

  /** One assessment; `forUpdate` locks its row first, before a verdict. */
  async findRtoById(id: string, tx: Tx, forUpdate = false): Promise<RtoAssessmentRow | null> {
    if (forUpdate) {
      await tx
        .select({ id: rtoAssessments.id })
        .from(rtoAssessments)
        .where(eq(rtoAssessments.id, id))
        .for('update');
    }
    const rows = await this.rtoSelect(tx).where(eq(rtoAssessments.id, id)).limit(1);
    return rows[0] ?? null;
  }

  async findCarrierCalls(assessmentIds: string[], tx: Tx): Promise<CarrierCallRow[]> {
    if (assessmentIds.length === 0) return [];
    return tx
      .select({
        id: carrierCallLogs.id,
        rtoAssessmentId: carrierCallLogs.rtoAssessmentId,
        calledAt: carrierCallLogs.calledAt,
        outcome: carrierCallLogs.outcome,
        durationSeconds: carrierCallLogs.durationSeconds,
        note: carrierCallLogs.note,
        source: carrierCallLogs.source,
      })
      .from(carrierCallLogs)
      .where(inArray(carrierCallLogs.rtoAssessmentId, assessmentIds))
      .orderBy(desc(carrierCallLogs.calledAt));
  }

  async updateRtoAssessment(id: string, update: RtoAssessmentUpdate, tx: Tx): Promise<void> {
    await tx
      .update(rtoAssessments)
      .set({ ...update, updatedAt: update.assessedAt })
      .where(eq(rtoAssessments.id, id));
  }

  // ── Audit ────────────────────────────────────────────────────────────────

  async insertAudit(input: AuditInput, tx: Tx): Promise<void> {
    await tx.insert(auditLogs).values(input);
  }

  private caseSelect(tx: Tx) {
    return tx
      .select(CASE_COLUMNS)
      .from(disputes)
      .innerJoin(subOrders, eq(subOrders.id, disputes.subOrderId))
      .innerJoin(orders, eq(orders.id, subOrders.orderId))
      .innerJoin(users, eq(users.id, disputes.buyerId))
      .innerJoin(vendors, eq(vendors.id, disputes.vendorId))
      .leftJoin(refunds, eq(refunds.id, disputes.refundId))
      .leftJoin(returnShipments, eq(returnShipments.id, disputes.returnShipmentId))
      .$dynamic();
  }

  private rtoSelect(tx: Tx) {
    return tx
      .select(RTO_COLUMNS)
      .from(rtoAssessments)
      .innerJoin(shipments, eq(shipments.id, rtoAssessments.shipmentId))
      .innerJoin(subOrders, eq(subOrders.id, rtoAssessments.subOrderId))
      .innerJoin(orders, eq(orders.id, subOrders.orderId))
      .innerJoin(vendors, eq(vendors.id, rtoAssessments.vendorId))
      .innerJoin(users, eq(users.id, subOrders.buyerId))
      .$dynamic();
  }
}
