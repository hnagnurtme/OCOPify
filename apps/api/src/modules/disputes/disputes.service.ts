import { randomInt } from 'node:crypto';

import { Inject, Injectable } from '@nestjs/common';

import type { PaginationMeta } from '@repo/shared-types';

import type { AuthContext } from '@/common/index.js';
import type { Tx } from '@/core/database/drizzle.module.js';
import type { DisputeStatus } from '@/core/database/schema/index.js';
import { TransactionManager } from '@/core/database/transaction.manager.js';
import { FinancialLedgerService, RefundService } from '@/modules/payments/index.js';
import { insertOrderLifecycleNotification } from '@/modules/user-profile/index.js';

import {
  CURRENCY_CODE,
  DISPUTE_AUDIT_ACTION,
  RETRIEVAL_PICKUP_WINDOW_MS,
  SMALL_CLAIM_THRESHOLD_MINOR,
  type DisputeDecision,
} from './disputes.constants.js';
import {
  evidenceFor,
  orderRefsOf,
  startOfVietnamDay,
  toDisputeCase,
  toPageMeta,
} from './disputes.mappers.js';
import { DisputesRepository, type DisputeCaseRow } from './disputes.repository.js';
import type { DisputeCase, DisputeSummary } from './disputes.response.js';
import type { DisputeDecisionDto, QueryDisputeCasesDto } from './dto/index.js';
import {
  DisputeApprovedAmountTooHighError,
  DisputeCaseNotFoundError,
  DisputeCaseNotOpenError,
  DisputeRefundMissingError,
  DisputeReturnShipmentMissingError,
} from './errors/disputes.errors.js';
import { postRetrievalDebt } from './retrieval-debt.js';

export interface DisputeCasePage {
  items: DisputeCase[];
  meta: PaginationMeta;
}

const OPEN_REFUND_STATUSES: readonly string[] = ['PENDING', 'PROCESSING'];

/** Where a verdict leaves the case (DR-0046 §6, DR-0057 B2). */
export interface DecisionOutcome {
  status: DisputeStatus;
  returnShipmentId: string | null;
  retrievalPickByAt: Date | null;
}

/**
 * Cán bộ Phân xử (`plan/10-platform-staff-roles.md` §2.3, DR-0046). The
 * controller asks `manage DisputeDesk` at class level (layer 1); every read
 * and write runs in `runAsAdmin` (layer 3, DR-0043 §4). Money moves only
 * through `RefundService.resolveDisputeInTx`, in the same transaction as the
 * dispute row and its audit row.
 */
@Injectable()
export class DisputesService {
  constructor(
    @Inject(DisputesRepository) private readonly repo: DisputesRepository,
    @Inject(TransactionManager) private readonly txManager: TransactionManager,
    @Inject(RefundService) private readonly refunds: RefundService,
    @Inject(FinancialLedgerService) private readonly ledger: FinancialLedgerService,
  ) {}

  async getSummary(user: AuthContext, now: Date = new Date()): Promise<DisputeSummary> {
    const dayStart = startOfVietnamDay(now);
    const row = await this.txManager.runAsAdmin(reasonFor('summary', user), (tx) =>
      this.repo.findSummary(dayStart, now, tx),
    );

    return {
      currencyCode: CURRENCY_CODE,
      asOf: now.toISOString(),
      dayStartedAt: dayStart.toISOString(),
      smallClaimThresholdMinor: SMALL_CLAIM_THRESHOLD_MINOR,
      openCases: { current: row.openCases, yesterday: row.openCasesAtDayStart },
      frozenEscrow: {
        amountMinor: row.frozenAmountMinor,
        subOrderCount: row.frozenSubOrderCount,
      },
      pendingRto: { current: row.pendingRto, yesterday: row.pendingRtoAtDayStart },
      smallClaimsOpen: row.smallClaimsOpen,
      autoResolve: {
        pending: row.autoResolvePending,
        nextAt: row.nextAutoResolveAt?.toISOString() ?? null,
      },
      overdueRetrievals: row.overdueRetrievals,
    };
  }

  async listCases(dto: QueryDisputeCasesDto, user: AuthContext): Promise<DisputeCasePage> {
    return this.txManager.runAsAdmin(reasonFor('list-cases', user), async (tx) => {
      const { rows, total } = await this.repo.findCasePage(
        { q: dto.q, status: dto.status, page: dto.page, limit: dto.limit },
        tx,
      );
      return {
        items: await this.toCases(rows, tx),
        meta: toPageMeta(dto.page, dto.limit, total),
      };
    });
  }

  /** One case in any status, for its own page. */
  async getCase(id: string, user: AuthContext): Promise<DisputeCase> {
    return this.txManager.runAsAdmin(reasonFor('get-case', user), async (tx) => {
      const row = await this.repo.findCaseById(id, tx);
      const [view] = row === null ? [] : await this.toCases([row], tx);
      if (view === undefined) throw new DisputeCaseNotFoundError(id);
      return view;
    });
  }

  /**
   * One of the three Figma buttons, in one transaction: lock the case, move
   * the refund (`resolveDisputeInTx`, which posts the ledger), create the
   * return waybill when goods come back, stamp the dispute, write the audit.
   * Any failure rolls all of it back.
   */
  async decide(id: string, dto: DisputeDecisionDto, user: AuthContext): Promise<DisputeCase> {
    return this.txManager.runAsAdmin(reasonFor('decide', user), async (tx) => {
      if (!(await this.repo.lockDispute(id, tx))) throw new DisputeCaseNotFoundError(id);
      const before = await this.repo.findCaseById(id, tx);
      if (before === null) throw new DisputeCaseNotFoundError(id);
      assertDecidable(before);

      const now = new Date();
      const refundId = before.refundId ?? '';
      const approvedAmountMinor = dto.approvedAmountMinor ?? before.claimedAmountMinor;
      if (approvedAmountMinor > before.claimedAmountMinor) {
        throw new DisputeApprovedAmountTooHighError(
          id,
          approvedAmountMinor,
          before.claimedAmountMinor,
        );
      }
      const outcome = await this.applyDecision(
        tx,
        before,
        dto.decision,
        dto.notes,
        now,
        approvedAmountMinor,
      );

      await this.repo.updateDecision(
        id,
        {
          status: outcome.status,
          approvedAmountMinor: dto.decision === 'REJECT' ? null : approvedAmountMinor,
          decidedAt: now,
          decidedByActor: 'USER',
          decidedByUserId: user.id,
          decisionNote: dto.notes ?? null,
          returnShipmentId: outcome.returnShipmentId,
          retrievalPickByAt: outcome.retrievalPickByAt,
        },
        tx,
      );

      await this.repo.insertAudit(
        {
          actorId: user.id,
          vendorId: before.vendorId,
          action: DISPUTE_AUDIT_ACTION,
          resourceType: 'Dispute',
          resourceId: id,
          beforeState: {
            status: before.status,
            refundStatus: before.refundStatus,
            escrowStatus: before.escrowStatus,
          },
          afterState: {
            status: outcome.status,
            decision: dto.decision,
            notes: dto.notes ?? null,
            refundId,
            returnShipmentId: outcome.returnShipmentId,
          },
        },
        tx,
      );

      const after = await this.repo.findCaseById(id, tx);
      if (after === null) throw new DisputeCaseNotFoundError(id);
      const [view] = await this.toCases([after], tx);
      if (view === undefined) throw new DisputeCaseNotFoundError(id);
      return view;
    });
  }

  /**
   * Moves the money and the goods for one verdict, in the caller's
   * transaction. Shared by the desk and the 7-day auto-approval (B7).
   *
   * - "Duyệt & Thu hồi hàng": only the retrieval waybill is created and the
   *   refund stays open; it settles when the goods reach the vendor (B2, B3).
   * - A case the vendor sent back as "not matching" (B4) already has its goods
   *   at the vendor: approving it refunds at once and closes it as returned.
   */
  async applyDecision(
    tx: Tx,
    before: DisputeCaseRow,
    decision: DisputeDecision,
    notes: string | undefined,
    now: Date,
    approvedAmountMinor: number = before.claimedAmountMinor,
  ): Promise<DecisionOutcome> {
    const refundId = before.refundId ?? '';
    const goodsBack = before.returnReceivedAt !== null;

    if (decision === 'APPROVE_WITH_RETURN' && !goodsBack) {
      const forward = await this.repo.findForwardShipment(before.subOrderId, tx);
      if (forward === null)
        throw new DisputeReturnShipmentMissingError(before.id, before.subOrderId);
      const created = await this.repo.insertReturnShipment(
        forward,
        returnTrackingCode(forward.trackingCode),
        tx,
      );
      await this.refunds.markReturnRequiredInTx(tx, refundId);
      const retrievalPickByAt = new Date(now.getTime() + RETRIEVAL_PICKUP_WINDOW_MS);
      await insertOrderLifecycleNotification(tx, {
        userId: before.customerId,
        orderCode: before.orderCode,
        subOrderCode: before.subOrderCode,
        event: 'ORDER_DISPUTE_RETURN_REQUIRED',
        dueAt: retrievalPickByAt,
      });
      return { status: 'RETRIEVING', returnShipmentId: created.id, retrievalPickByAt };
    }

    const approved = decision !== 'REJECT';
    await this.refunds.resolveDisputeInTx(tx, refundId, {
      approved,
      returnGoods: goodsBack,
      ...(notes === undefined ? {} : { notes }),
      ...(decision === 'APPROVE_CUSTOMER_DISPOSES' &&
      approvedAmountMinor < before.claimedAmountMinor
        ? { amountMinor: approvedAmountMinor }
        : {}),
    });
    if (approved && goodsBack && before.returnShipmentId !== null) {
      await postRetrievalDebt(tx, this.ledger, this.repo, before.returnShipmentId);
    }
    return {
      status: !approved ? 'REJECTED' : goodsBack ? 'APPROVED_WITH_RETURN' : 'APPROVED_NO_RETURN',
      returnShipmentId: before.returnShipmentId,
      retrievalPickByAt: null,
    };
  }

  private async toCases(rows: DisputeCaseRow[], tx: Tx): Promise<DisputeCase[]> {
    const filed = await this.repo.findDisputeEvidence(
      rows.map((row) => row.id),
      tx,
    );
    const tickets = await this.repo.findTicketEvidence(orderRefsOf(rows), tx);
    const { counts, counted } = await this.repo.countFastRefundsByBuyer(
      [...new Set(rows.map((row) => row.customerId))],
      new Date(),
      tx,
    );

    return rows.map((row) => {
      // Q52: the case itself never uses its own quota.
      const quotaUsed = (counts.get(row.customerId) ?? 0) - (counted.has(row.id) ? 1 : 0);
      return toDisputeCase(row, evidenceFor(row, filed, tickets), quotaUsed);
    });
  }
}

function reasonFor(task: string, user: AuthContext): string {
  return `dispute-desk:${task}:${user.id}`;
}

/** Throws unless the case still waits for a verdict and has an open refund behind it. */
export function assertDecidable(row: DisputeCaseRow): void {
  if (row.status !== 'PENDING') throw new DisputeCaseNotOpenError(row.id, row.status);
  if (row.refundId === null || !OPEN_REFUND_STATUSES.includes(row.refundStatus ?? '')) {
    throw new DisputeRefundMissingError(row.id, row.refundStatus);
  }
}

/** "TH-<forward tracking>-1234": unique next to `uq_shipments_tracking_code`. */
export function returnTrackingCode(forwardTrackingCode: string): string {
  return `TH-${forwardTrackingCode}-${String(randomInt(1000, 9999))}`;
}
