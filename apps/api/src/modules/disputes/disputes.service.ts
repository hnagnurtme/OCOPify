import { randomInt } from 'node:crypto';

import { Inject, Injectable } from '@nestjs/common';

import type { PaginationMeta } from '@repo/shared-types';

import type { AuthContext } from '@/common/index.js';
import type { Tx } from '@/core/database/drizzle.module.js';
import type { DisputeStatus } from '@/core/database/schema/index.js';
import { TransactionManager } from '@/core/database/transaction.manager.js';
import { RefundService } from '@/modules/payments/index.js';

import {
  CURRENCY_CODE,
  DISPUTE_AUDIT_ACTION,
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
  DisputeCaseNotFoundError,
  DisputeCaseNotOpenError,
  DisputeRefundMissingError,
  DisputeReturnShipmentMissingError,
} from './errors/disputes.errors.js';

export interface DisputeCasePage {
  items: DisputeCase[];
  meta: PaginationMeta;
}

const OPEN_REFUND_STATUSES: readonly string[] = ['PENDING', 'PROCESSING'];

/** What each Figma button does to the dispute row (DR-0046 §6). */
const DECISION_STATUS: Record<DisputeDecision, DisputeStatus> = {
  APPROVE_CUSTOMER_DISPOSES: 'APPROVED_NO_RETURN',
  // The return waybill is created in the same transaction, so the case moves
  // straight past APPROVED_WITH_RETURN to RETRIEVING.
  APPROVE_WITH_RETURN: 'RETRIEVING',
  REJECT: 'REJECTED',
};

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
      let returnShipmentId: string | null = null;

      if (dto.decision === 'APPROVE_WITH_RETURN') {
        const forward = await this.repo.findForwardShipment(before.subOrderId, tx);
        if (forward === null) throw new DisputeReturnShipmentMissingError(id, before.subOrderId);
        const created = await this.repo.insertReturnShipment(
          forward,
          returnTrackingCode(forward.trackingCode),
          tx,
        );
        returnShipmentId = created.id;
      }

      await this.refunds.resolveDisputeInTx(tx, refundId, {
        approved: dto.decision !== 'REJECT',
        returnGoods: dto.decision === 'APPROVE_WITH_RETURN',
        ...(dto.notes === undefined ? {} : { notes: dto.notes }),
      });

      const status = DECISION_STATUS[dto.decision];
      await this.repo.updateDecision(
        id,
        {
          status,
          approvedAmountMinor: dto.decision === 'REJECT' ? null : before.claimedAmountMinor,
          decidedAt: now,
          decidedByActor: 'USER',
          decidedByUserId: user.id,
          decisionNote: dto.notes ?? null,
          returnShipmentId,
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
            status,
            decision: dto.decision,
            notes: dto.notes ?? null,
            refundId,
            returnShipmentId,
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
