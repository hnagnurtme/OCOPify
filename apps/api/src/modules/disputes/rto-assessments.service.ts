import { Inject, Injectable } from '@nestjs/common';

import type { PaginationMeta } from '@repo/shared-types';

import type { AuthContext } from '@/common/index.js';
import type { Tx } from '@/core/database/drizzle.module.js';
import { TransactionManager } from '@/core/database/transaction.manager.js';
import { FinancialLedgerService, settleRtoRefund } from '@/modules/payments/index.js';

import { RTO_AUDIT_ACTION, type RtoVerdict } from './disputes.constants.js';
import { orderRefsOf, toPageMeta, toRtoView } from './disputes.mappers.js';
import { DisputesRepository, type RtoAssessmentRow } from './disputes.repository.js';
import type { RtoAssessmentView } from './disputes.response.js';
import type { QueryRtoAssessmentsDto, RtoAssessmentDecisionDto } from './dto/index.js';
import {
  RtoAssessmentNotFoundError,
  RtoAssessmentNotPendingError,
} from './errors/disputes.errors.js';

export interface RtoAssessmentPage {
  items: RtoAssessmentView[];
  meta: PaginationMeta;
}

/** Who rules: an officer, or the job once the three days are up (DR-0057 A4). */
export type RtoVerdictActor = { kind: 'USER'; userId: string } | { kind: 'SYSTEM_CRON' };

/**
 * "Thẩm định chuyển hoàn" (Figma `395:17071`, plan/10 §2.3, DR-0057 §A). Rows
 * are opened by `DisputesJob`; an officer — or the job, three days after the
 * parcel reached the vendor — rules who pays the round trip, and the same
 * transaction settles the money:
 *
 * - `CUSTOMER_FAULT`: a prepaid parcel's RTO refund pays the payable minus
 *   outbound + return legs; the legs move from escrow to shipping clearing
 *   (`settleRtoRefund`). A COD parcel has no money at the platform: the fee
 *   is uncollectible and the platform bears it (A6); the audit row says how much.
 * - `CARRIER_FAULT` (a failed delivery the courier made up): the buyer gets everything back and the
 *   carrier owes the fee, booked as a carrier receivable.
 *
 * The vendor never bears an RTO fee (spec 7.2).
 */
@Injectable()
export class RtoAssessmentsService {
  constructor(
    @Inject(DisputesRepository) private readonly repo: DisputesRepository,
    @Inject(TransactionManager) private readonly txManager: TransactionManager,
    @Inject(FinancialLedgerService) private readonly ledger: FinancialLedgerService,
  ) {}

  async list(dto: QueryRtoAssessmentsDto, user: AuthContext): Promise<RtoAssessmentPage> {
    return this.txManager.runAsAdmin(reasonFor('list-rto', user), async (tx) => {
      const { rows, total } = await this.repo.findRtoPage(
        { q: dto.q, status: dto.status, page: dto.page, limit: dto.limit },
        tx,
      );
      return {
        items: await this.toViews(rows, tx),
        meta: toPageMeta(dto.page, dto.limit, total),
      };
    });
  }

  /** One parcel in any status, for its own page. */
  async get(id: string, user: AuthContext): Promise<RtoAssessmentView> {
    return this.txManager.runAsAdmin(reasonFor('get-rto', user), async (tx) => {
      const row = await this.repo.findRtoById(id, tx);
      const [view] = row === null ? [] : await this.toViews([row], tx);
      if (view === undefined) throw new RtoAssessmentNotFoundError(id);
      return view;
    });
  }

  async assess(
    id: string,
    dto: RtoAssessmentDecisionDto,
    user: AuthContext,
  ): Promise<RtoAssessmentView> {
    return this.txManager.runAsAdmin(reasonFor('assess-rto', user), async (tx) => {
      const before = await this.repo.findRtoById(id, tx, true);
      if (before === null) throw new RtoAssessmentNotFoundError(id);
      if (before.status !== 'PENDING') throw new RtoAssessmentNotPendingError(id, before.status);

      await this.applyVerdict(
        tx,
        before,
        dto.verdict,
        { kind: 'USER', userId: user.id },
        dto.note ?? null,
      );

      const after = await this.repo.findRtoById(id, tx);
      if (after === null) throw new RtoAssessmentNotFoundError(id);
      const [view] = await this.toViews([after], tx);
      if (view === undefined) throw new RtoAssessmentNotFoundError(id);
      return view;
    });
  }

  /**
   * Rules a `PENDING` assessment the caller has locked, settling the RTO
   * refund and the ledger in the caller's transaction.
   */
  async applyVerdict(
    tx: Tx,
    before: RtoAssessmentRow,
    verdict: RtoVerdict,
    actor: RtoVerdictActor,
    note: string | null,
  ): Promise<void> {
    const now = new Date();
    const feeMinor = before.outboundFeeMinor + before.returnFeeMinor;
    const isCustomerFault = verdict === 'CUSTOMER_FAULT';

    const settlement = await settleRtoRefund(tx, this.ledger, {
      subOrderId: before.subOrderId,
      verdict,
      feeMinor,
      now,
    });
    const posted = isCustomerFault
      ? false
      : await this.postCarrierCompensation(before, feeMinor, tx);
    const chargedMinor = isCustomerFault ? (settlement?.chargedMinor ?? 0) : null;

    await this.repo.updateRtoAssessment(
      before.id,
      {
        status: verdict,
        customerChargeMinor: chargedMinor,
        carrierCompensationMinor: isCustomerFault ? null : feeMinor,
        note,
        assessedAt: now,
        assessedByActor: actor.kind,
        assessedByUserId: actor.kind === 'USER' ? actor.userId : null,
      },
      tx,
    );

    await this.repo.insertAudit(
      {
        actorId: actor.kind === 'USER' ? actor.userId : null,
        vendorId: before.vendorId,
        action: RTO_AUDIT_ACTION,
        resourceType: 'RtoAssessment',
        resourceId: before.id,
        beforeState: { status: before.status },
        afterState: {
          status: verdict,
          actor: actor.kind,
          amountMinor: feeMinor,
          ledgerPosted: posted,
          refundId: settlement?.refundId ?? null,
          refundedMinor: settlement?.refundedMinor ?? null,
          customerChargeMinor: chargedMinor,
          platformBorneFeeMinor: isCustomerFault ? feeMinor - (chargedMinor ?? 0) : null,
          note,
        },
      },
      tx,
    );
  }

  /** The carrier receivable of a `CARRIER_FAULT` verdict; `false` when there is nothing to post. */
  private async postCarrierCompensation(
    row: RtoAssessmentRow,
    amountMinor: number,
    tx: Tx,
  ): Promise<boolean> {
    if (amountMinor <= 0) return false;
    const common = {
      entryType: 'SHIPPING_CLEARING' as const,
      amountMinor,
      orderId: row.orderId,
      subOrderId: row.subOrderId,
      vendorId: row.vendorId,
      buyerId: row.customerId,
    };
    await this.ledger.appendFinancialEntry(tx, {
      ...common,
      direction: 'DEBIT',
      accountBucket: 'CARRIER_RECEIVABLE',
      description: `ĐVVC ${row.carrierCode} đền bù cước RTO ${row.trackingCode} (lỗi bưu tá)`,
      dedupeKey: `RTO_CARRIER_COMPENSATION_DEBIT:RTO:${row.id}`,
    });
    await this.ledger.appendFinancialEntry(tx, {
      ...common,
      direction: 'CREDIT',
      accountBucket: 'PLATFORM_SHIPPING_CLEARING',
      description: `Ghi nhận khoản đền bù cước RTO ${row.trackingCode} của ĐVVC`,
      dedupeKey: `RTO_CARRIER_COMPENSATION_CREDIT:RTO:${row.id}`,
    });
    return true;
  }

  private async toViews(rows: RtoAssessmentRow[], tx: Tx): Promise<RtoAssessmentView[]> {
    const calls = await this.repo.findCarrierCalls(
      rows.map((row) => row.id),
      tx,
    );
    const messages = await this.repo.findTicketMessages(orderRefsOf(rows), tx);
    return rows.map((row) => toRtoView(row, calls, messages));
  }
}

function reasonFor(task: string, user: AuthContext): string {
  return `dispute-desk:${task}:${user.id}`;
}
