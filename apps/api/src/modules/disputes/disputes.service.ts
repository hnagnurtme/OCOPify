import { Inject, Injectable, Logger } from '@nestjs/common';

import type { PaginationMeta } from '@repo/shared-types';

import type { AuthContext } from '@/common/index.js';
import { TransactionManager } from '@/core/database/transaction.manager.js';
import { RefundService } from '@/modules/payments/index.js';

import {
  CURRENCY_CODE,
  DISPUTE_AUDIT_ACTION,
  DISPUTE_REASONS,
  DISPUTE_UTC_OFFSET_MS,
  MS_PER_DAY,
  OPEN_DISPUTE_STATUSES,
  SMALL_CLAIM_THRESHOLD_MINOR,
} from './disputes.constants.js';
import {
  DisputesRepository,
  type DisputeCaseRow,
  type TicketEvidenceRow,
} from './disputes.repository.js';
import type { DisputeCase, DisputeEvidence, DisputeSummary } from './disputes.response.js';
import type { DisputeDecisionDto, QueryDisputeCasesDto } from './dto/index.js';
import {
  DisputeCaseNotFoundError,
  DisputeCaseNotOpenError,
  DisputeDecisionMismatchError,
} from './errors/disputes.errors.js';

export interface DisputeCasePage {
  items: DisputeCase[];
  meta: PaginationMeta;
}

/**
 * Cán bộ Phân xử (`plan/10-platform-staff-roles.md` §2.3, DR-0046). The
 * controller asks `manage DisputeDesk` at class level (layer 1); every read
 * runs in `runAsAdmin` (layer 3, DR-0043 §4). The only write is through
 * `RefundService.resolveDispute`, reached via the `payments` module export.
 */
@Injectable()
export class DisputesService {
  private readonly logger = new Logger(DisputesService.name);

  constructor(
    @Inject(DisputesRepository) private readonly repo: DisputesRepository,
    @Inject(TransactionManager) private readonly txManager: TransactionManager,
    @Inject(RefundService) private readonly refunds: RefundService,
  ) {}

  async getSummary(user: AuthContext, now: Date = new Date()): Promise<DisputeSummary> {
    const dayStart = startOfVietnamDay(now);
    const row = await this.txManager.runAsAdmin(reasonFor('summary', user), (tx) =>
      this.repo.findSummary(dayStart, tx),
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
    };
  }

  async listCases(dto: QueryDisputeCasesDto, user: AuthContext): Promise<DisputeCasePage> {
    return this.txManager.runAsAdmin(reasonFor('list-cases', user), async (tx) => {
      const { rows, total } = await this.repo.findOpenCasePage(
        { q: dto.q, page: dto.page, limit: dto.limit },
        tx,
      );
      const evidence = await this.repo.findTicketEvidence(orderRefsOf(rows), tx);

      return {
        items: rows.map((row) => toDisputeCase(row, evidenceFor(row, evidence))),
        meta: toPageMeta(dto.page, dto.limit, total),
      };
    });
  }

  /**
   * Applies one of the three Figma buttons through the existing
   * `resolveDispute`, then writes the audit row `RefundService` does not.
   *
   * The audit insert is a second transaction: `resolveDispute` opens its own
   * and takes no `tx`. A failed insert is logged, not rethrown — the refund is
   * already committed and a 500 would invite a second click.
   * TODO(plan10-4f): one transaction once `RefundService` accepts a `tx`.
   */
  async decide(id: string, dto: DisputeDecisionDto, user: AuthContext): Promise<DisputeCase> {
    const before = await this.txManager.runAsAdmin(reasonFor('decide', user), (tx) =>
      this.repo.findCaseById(id, tx),
    );
    if (before === null) throw new DisputeCaseNotFoundError(id);
    assertDecidable(before, dto);

    await this.refunds.resolveDispute(id, {
      approved: dto.decision !== 'REJECT',
      ...(dto.notes === undefined ? {} : { notes: dto.notes }),
    });

    const { after, evidence } = await this.txManager.runAsAdmin(
      reasonFor('decide', user),
      async (tx) => {
        const row = await this.repo.findCaseById(id, tx);
        if (row === null) throw new DisputeCaseNotFoundError(id);
        return { after: row, evidence: await this.repo.findTicketEvidence(orderRefsOf([row]), tx) };
      },
    );

    // Own transaction: a failed insert aborts the transaction it runs in, and
    // must not take the read above down with it.
    try {
      await this.txManager.runAsAdmin(reasonFor('decide-audit', user), (tx) =>
        this.repo.insertDecisionAudit(
          {
            actorId: user.id,
            vendorId: after.vendorId,
            refundId: id,
            action: DISPUTE_AUDIT_ACTION,
            beforeState: { status: before.status, escrowStatus: before.escrowStatus },
            afterState: {
              status: after.status,
              escrowStatus: after.escrowStatus,
              decision: dto.decision,
              notes: dto.notes ?? null,
            },
          },
          tx,
        ),
      );
    } catch (error: unknown) {
      this.logger.error(
        { refundId: id, err: error },
        'Dispute decision committed but its audit row was not written',
      );
    }

    return toDisputeCase(after, evidenceFor(after, evidence));
  }
}

function reasonFor(task: string, user: AuthContext): string {
  return `dispute-desk:${task}:${user.id}`;
}

/** Throws unless the case is open, is a dispute, and the button fits its return flag. */
export function assertDecidable(row: DisputeCaseRow, dto: DisputeDecisionDto): void {
  const isOpen = (OPEN_DISPUTE_STATUSES as readonly string[]).includes(row.status);
  const isDispute = (DISPUTE_REASONS as readonly string[]).includes(row.reason);
  if (!isOpen || !isDispute) throw new DisputeCaseNotOpenError(row.id, row.status, row.reason);

  if (
    (dto.decision === 'APPROVE_CUSTOMER_DISPOSES' && row.isReturnRequired) ||
    (dto.decision === 'APPROVE_WITH_RETURN' && !row.isReturnRequired)
  ) {
    throw new DisputeDecisionMismatchError(row.id, dto.decision, row.isReturnRequired);
  }
}

/** Midnight in `Asia/Ho_Chi_Minh` of the day `now` falls in, as an instant. */
export function startOfVietnamDay(now: Date): Date {
  const local = now.getTime() + DISPUTE_UTC_OFFSET_MS;
  return new Date(local - (local % MS_PER_DAY) - DISPUTE_UTC_OFFSET_MS);
}

function orderRefsOf(rows: DisputeCaseRow[]): string[] {
  const refs = new Set<string>();
  for (const row of rows) {
    refs.add(row.orderCode);
    if (row.subOrderCode !== null) refs.add(row.subOrderCode);
  }
  return [...refs];
}

/** Media of tickets naming this case's sub-order or order, filed by the same customer. */
export function evidenceFor(row: DisputeCaseRow, tickets: TicketEvidenceRow[]): DisputeEvidence[] {
  const refs = new Set([row.orderCode, ...(row.subOrderCode === null ? [] : [row.subOrderCode])]);
  return tickets
    .filter((ticket) => ticket.customerUserId === row.customerId && refs.has(ticket.orderRef))
    .flatMap((ticket) => ticket.media.map((item) => ({ type: item.type, url: item.url })));
}

export function toDisputeCase(row: DisputeCaseRow, evidence: DisputeEvidence[]): DisputeCase {
  return {
    id: row.id,
    refundCode: row.refundCode,
    reason: row.reason,
    status: row.status,
    amountMinor: row.amountMinor,
    currencyCode: CURRENCY_CODE,
    isReturnRequired: row.isReturnRequired,
    refundDestinationType: row.refundDestinationType,
    customerNote: row.notes,
    createdAt: row.createdAt.toISOString(),
    processedAt: row.processedAt?.toISOString() ?? null,
    isSmallClaim: row.amountMinor <= SMALL_CLAIM_THRESHOLD_MINOR,
    subOrder:
      row.subOrderId === null ||
      row.subOrderCode === null ||
      row.subOrderStatus === null ||
      row.escrowStatus === null
        ? null
        : {
            id: row.subOrderId,
            code: row.subOrderCode,
            status: row.subOrderStatus,
            escrowStatus: row.escrowStatus,
          },
    orderCode: row.orderCode,
    customer: { id: row.customerId, fullName: row.customerName },
    vendor:
      row.vendorId === null || row.vendorName === null
        ? null
        : { id: row.vendorId, name: row.vendorName },
    evidence,
  };
}

function toPageMeta(page: number, limit: number, total: number): PaginationMeta {
  return { page, limit, total, totalPages: total === 0 ? 0 : Math.ceil(total / limit) };
}
