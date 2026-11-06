import { Inject, Injectable } from '@nestjs/common';

import type { PaginationMeta } from '@repo/shared-types';

import type { AuthContext } from '@/common/index.js';
import type { Tx } from '@/core/database/drizzle.module.js';
import { TransactionManager } from '@/core/database/transaction.manager.js';
import { FinancialLedgerService } from '@/modules/payments/index.js';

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

/** Escrow states in which a prepaid order's money still sits with the platform. */
const ESCROW_HELD: readonly string[] = ['HOLDING', 'FROZEN'];

/**
 * "Thẩm định chuyển hoàn" (Figma `395:17071`, plan/10 §2.3). Rows are opened
 * by `DisputesJob`; an officer rules who pays the round trip:
 *
 * - `CUSTOMER_FAULT`: outbound + return fee is charged to the customer. For a
 *   prepaid order whose money is still in escrow, the ledger moves that amount
 *   from escrow to shipping clearing, so the refund that follows is net of it
 *   (TODO(plan10-4d): the finance desk's RTO refund reads
 *   `customer_charge_minor`). A COD order paid nothing, so nothing is posted.
 * - `CARRIER_FAULT` ("Fake RTO"): the carrier owes the same amount; the
 *   ledger books it as a carrier receivable.
 *
 * Every posting goes through `FinancialLedgerService.appendFinancialEntry`
 * with a dedupe key per assessment, in the same transaction as the verdict.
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

  async assess(
    id: string,
    dto: RtoAssessmentDecisionDto,
    user: AuthContext,
  ): Promise<RtoAssessmentView> {
    return this.txManager.runAsAdmin(reasonFor('assess-rto', user), async (tx) => {
      const before = await this.repo.findRtoById(id, tx, true);
      if (before === null) throw new RtoAssessmentNotFoundError(id);
      if (before.status !== 'PENDING') throw new RtoAssessmentNotPendingError(id, before.status);

      const now = new Date();
      const feeMinor = before.outboundFeeMinor + before.returnFeeMinor;
      const isCustomerFault = dto.verdict === 'CUSTOMER_FAULT';

      const posted = await this.post(dto.verdict, before, feeMinor, tx);

      await this.repo.updateRtoAssessment(
        id,
        {
          status: dto.verdict,
          customerChargeMinor: isCustomerFault ? feeMinor : null,
          carrierCompensationMinor: isCustomerFault ? null : feeMinor,
          note: dto.note ?? null,
          assessedAt: now,
          assessedByUserId: user.id,
        },
        tx,
      );

      await this.repo.insertAudit(
        {
          actorId: user.id,
          vendorId: before.vendorId,
          action: RTO_AUDIT_ACTION,
          resourceType: 'RtoAssessment',
          resourceId: id,
          beforeState: { status: before.status },
          afterState: {
            status: dto.verdict,
            amountMinor: feeMinor,
            ledgerPosted: posted,
            note: dto.note ?? null,
          },
        },
        tx,
      );

      const after = await this.repo.findRtoById(id, tx);
      if (after === null) throw new RtoAssessmentNotFoundError(id);
      const [view] = await this.toViews([after], tx);
      if (view === undefined) throw new RtoAssessmentNotFoundError(id);
      return view;
    });
  }

  /** The two ledger lines of a verdict; `false` when there is nothing to post. */
  private async post(
    verdict: RtoVerdict,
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

    if (verdict === 'CUSTOMER_FAULT') {
      const isPrepaidInEscrow =
        row.paymentMethod !== 'COD' && ESCROW_HELD.includes(row.subOrderEscrowStatus);
      if (!isPrepaidInEscrow) return false;
      await this.ledger.appendFinancialEntry(tx, {
        ...common,
        direction: 'DEBIT',
        accountBucket: 'PLATFORM_ESCROW',
        description: `Khấu trừ cước 2 chiều RTO ${row.trackingCode} từ tiền hoàn của khách (lỗi khách hàng)`,
        dedupeKey: `RTO_CUSTOMER_CHARGE_DEBIT:RTO:${row.id}`,
      });
      await this.ledger.appendFinancialEntry(tx, {
        ...common,
        direction: 'CREDIT',
        accountBucket: 'PLATFORM_SHIPPING_CLEARING',
        description: `Cước 2 chiều RTO ${row.trackingCode} chuyển vào quỹ vận chuyển`,
        dedupeKey: `RTO_CUSTOMER_CHARGE_CREDIT:RTO:${row.id}`,
      });
      return true;
    }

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
