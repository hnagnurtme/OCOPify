import { Injectable } from '@nestjs/common';
import { and, asc, count, eq, ilike, inArray, isNull, sql, type SQL } from 'drizzle-orm';

import { type Tx } from '@/core/database/drizzle.module.js';
import {
  auditLogs,
  orders,
  refunds,
  shipments,
  subOrders,
  supportTicketMessages,
  supportTickets,
  users,
  vendors,
  type RefundDestinationType,
  type RefundStatus,
  type SupportTicketMediaItem,
} from '@/core/database/schema/index.js';

import {
  DISPUTE_REASONS,
  OPEN_DISPUTE_STATUSES,
  RTO_SHIPPING_STATUSES,
  SMALL_CLAIM_THRESHOLD_MINOR,
  type DisputeReason,
} from './disputes.constants.js';

/**
 * Every read of the dispute desk, plus its one audit write. It runs inside
 * `txManager.runAsAdmin`, so the `admin` RLS branch is what lets it see across
 * shops (DR-0043 §4). Refund state is never written here: decisions go through
 * `RefundService.resolveDispute` (DR-0046 §3).
 */

export interface DisputeCaseRow {
  id: string;
  refundCode: string;
  reason: DisputeReason;
  status: RefundStatus;
  amountMinor: number;
  isReturnRequired: boolean;
  refundDestinationType: RefundDestinationType;
  notes: string | null;
  createdAt: Date;
  processedAt: Date | null;
  orderId: string;
  orderCode: string;
  subOrderId: string | null;
  subOrderCode: string | null;
  subOrderStatus: string | null;
  escrowStatus: string | null;
  customerId: string;
  customerName: string;
  vendorId: string | null;
  vendorName: string | null;
}

export interface DisputeCaseQuery {
  q?: string | undefined;
  page: number;
  limit: number;
}

export interface DisputeSummaryRow {
  openCases: number;
  openCasesAtDayStart: number;
  smallClaimsOpen: number;
  frozenAmountMinor: number;
  frozenSubOrderCount: number;
  pendingRto: number;
  pendingRtoAtDayStart: number;
}

export interface TicketEvidenceRow {
  customerUserId: string;
  orderRef: string;
  media: SupportTicketMediaItem[];
}

export interface DecisionAuditInput {
  actorId: string;
  vendorId: string | null;
  refundId: string;
  beforeState: Record<string, unknown>;
  afterState: Record<string, unknown>;
  action: string;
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

const IS_DISPUTE = inArray(refunds.reason, [...DISPUTE_REASONS]);
const IS_OPEN = inArray(refunds.status, [...OPEN_DISPUTE_STATUSES]);

const CASE_COLUMNS = {
  id: refunds.id,
  refundCode: refunds.refundCode,
  reason: sql<DisputeReason>`${refunds.reason}`,
  status: refunds.status,
  amountMinor: refunds.amountMinor,
  isReturnRequired: refunds.isReturnRequired,
  refundDestinationType: refunds.refundDestinationType,
  notes: refunds.notes,
  createdAt: refunds.createdAt,
  processedAt: refunds.processedAt,
  orderId: orders.id,
  orderCode: orders.orderCode,
  subOrderId: subOrders.id,
  subOrderCode: subOrders.subOrderCode,
  subOrderStatus: subOrders.status,
  escrowStatus: subOrders.escrowStatus,
  customerId: users.id,
  customerName: users.fullName,
  vendorId: vendors.id,
  vendorName: vendors.name,
};

@Injectable()
export class DisputesRepository {
  /** Open cases, oldest first: the case closest to its deadline is on top. */
  async findOpenCasePage(
    query: DisputeCaseQuery,
    tx: Tx,
  ): Promise<{ rows: DisputeCaseRow[]; total: number }> {
    const conditions: SQL[] = [IS_DISPUTE, IS_OPEN];
    if (query.q !== undefined) {
      conditions.push(ilike(subOrders.subOrderCode, `%${escapeLike(query.q)}%`));
    }
    const where = and(...conditions);

    const rows = await tx
      .select(CASE_COLUMNS)
      .from(refunds)
      .innerJoin(orders, eq(orders.id, refunds.orderId))
      .innerJoin(users, eq(users.id, refunds.buyerId))
      .leftJoin(subOrders, eq(subOrders.id, refunds.subOrderId))
      .leftJoin(vendors, eq(vendors.id, refunds.vendorId))
      .where(where)
      .orderBy(asc(refunds.createdAt), asc(refunds.id))
      .limit(query.limit)
      .offset((query.page - 1) * query.limit);

    const totals = await tx
      .select({ total: count() })
      .from(refunds)
      .leftJoin(subOrders, eq(subOrders.id, refunds.subOrderId))
      .where(where);

    return { rows, total: totals[0]?.total ?? 0 };
  }

  /** One case by refund id, whatever its status or reason; `null` when absent. */
  async findCaseById(id: string, tx: Tx): Promise<DisputeCaseRow | null> {
    const rows = await tx
      .select(CASE_COLUMNS)
      .from(refunds)
      .innerJoin(orders, eq(orders.id, refunds.orderId))
      .innerJoin(users, eq(users.id, refunds.buyerId))
      .leftJoin(subOrders, eq(subOrders.id, refunds.subOrderId))
      .leftJoin(vendors, eq(vendors.id, refunds.vendorId))
      .where(eq(refunds.id, id))
      .limit(1);

    return rows[0] ?? null;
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

  /**
   * The desk's headline numbers now and at `dayStart`. "At day start" is
   * rebuilt without a state history (DR-0046 §2, TODO(plan10-3f)): a case was
   * open then if it existed and had not yet been closed, a closure dated by
   * `processed_at`, else `updated_at`.
   */
  async findSummary(dayStart: Date, tx: Tx): Promise<DisputeSummaryRow> {
    const at = sql`${dayStart.toISOString()}::timestamptz`;
    const closedAt = sql`COALESCE(${refunds.processedAt}, ${refunds.updatedAt})`;

    const refundRows = await tx
      .select({
        open: sql<number>`(COUNT(*) FILTER (WHERE ${IS_OPEN}))::int`,
        openAtDayStart: sql<number>`(COUNT(*) FILTER (WHERE ${refunds.createdAt} < ${at} AND (${IS_OPEN} OR ${closedAt} >= ${at})))::int`,
        smallClaims: sql<number>`(COUNT(*) FILTER (WHERE ${IS_OPEN} AND ${refunds.amountMinor} <= ${SMALL_CLAIM_THRESHOLD_MINOR}))::int`,
      })
      .from(refunds)
      .where(IS_DISPUTE);

    const escrowRows = await tx
      .select({
        amount: sql<string>`COALESCE(SUM(${subOrders.payableMinor}), 0)`,
        subOrders: sql<number>`COUNT(*)::int`,
      })
      .from(subOrders)
      .where(eq(subOrders.escrowStatus, 'FROZEN'));

    const rtoRows = await tx
      .select({
        pending: sql<number>`COUNT(*)::int`,
        pendingAtDayStart: sql<number>`(COUNT(*) FILTER (WHERE ${shipments.updatedAt} < ${at}))::int`,
      })
      .from(shipments)
      .where(inArray(shipments.shippingStatus, [...RTO_SHIPPING_STATUSES]));

    const refund = refundRows[0];
    const escrow = escrowRows[0];
    const rto = rtoRows[0];

    return {
      openCases: refund?.open ?? 0,
      openCasesAtDayStart: refund?.openAtDayStart ?? 0,
      smallClaimsOpen: refund?.smallClaims ?? 0,
      frozenAmountMinor: toMinor(escrow?.amount),
      frozenSubOrderCount: escrow?.subOrders ?? 0,
      pendingRto: rto?.pending ?? 0,
      pendingRtoAtDayStart: rto?.pendingAtDayStart ?? 0,
    };
  }

  async insertDecisionAudit(input: DecisionAuditInput, tx: Tx): Promise<void> {
    await tx.insert(auditLogs).values({
      actorId: input.actorId,
      vendorId: input.vendorId,
      action: input.action,
      resourceType: 'Refund',
      resourceId: input.refundId,
      beforeState: input.beforeState,
      afterState: input.afterState,
    });
  }
}
