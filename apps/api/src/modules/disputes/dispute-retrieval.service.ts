import { Inject, Injectable } from '@nestjs/common';

import type { Tx } from '@/core/database/drizzle.module.js';
import { TransactionManager } from '@/core/database/transaction.manager.js';
import { releaseReservations } from '@/modules/logistics/index.js';
import { FinancialLedgerService, RefundService } from '@/modules/payments/index.js';

import {
  DISPUTE_AUDIT_ACTION,
  DISPUTE_DECIDE_WINDOW_MS,
  RETRIEVAL_AUDIT_ACTION,
  SYSTEM_RETRIEVAL_NOT_PICKED_NOTE,
  SYSTEM_VENDOR_REVIEW_NOTE,
  VENDOR_REVIEW_WINDOW_MS,
} from './disputes.constants.js';
import { DisputesRepository, type DisputeCaseRow } from './disputes.repository.js';
import {
  DisputeCaseNotFoundError,
  DisputeRetrievalNotArrivedError,
  DisputeRetrievalNotFoundError,
} from './errors/disputes.errors.js';
import { postRetrievalDebt } from './retrieval-debt.js';

/** What the vendor found in the retrieved parcel (DR-0057 B3, B4). */
export type RetrievalCondition = 'RESELLABLE' | 'DISCARDED' | 'MISMATCH';

/** The vendor confirming, or the job confirming for a silent vendor (B5). */
export type RetrievalActor = { kind: 'VENDOR'; userId: string } | { kind: 'SYSTEM_CRON' };

const SYSTEM_REASON = 'dispute-desk:retrieval:SYSTEM_CRON';

/**
 * The second half of "Duyệt & Thu hồi hàng" (DR-0057 §B). The desk approved
 * and a courier went to fetch the goods; the refund is still open. It settles
 * here, when the goods are back with the vendor:
 *
 * - `RESELLABLE` / `DISCARDED`: the refund pays out, the sub-order closes as
 *   `RETURNED`, and resellable goods go back into stock.
 * - `MISMATCH`: the goods are not what the buyer described; the case returns
 *   to the desk with the money still frozen.
 *
 * The job also closes retrievals nobody moves: no pickup within 48 hours
 * rejects the case (B6); no vendor answer within 48 hours of arrival confirms
 * it as `DISCARDED` (B5).
 */
@Injectable()
export class DisputeRetrievalService {
  constructor(
    @Inject(DisputesRepository) private readonly repo: DisputesRepository,
    @Inject(TransactionManager) private readonly txManager: TransactionManager,
    @Inject(RefundService) private readonly refunds: RefundService,
    @Inject(FinancialLedgerService) private readonly ledger: FinancialLedgerService,
  ) {}

  /** `true` when the sub-order has a retrieval waiting for the vendor. */
  async hasOpenRetrieval(subOrderId: string): Promise<boolean> {
    return this.txManager.runAsAdmin(SYSTEM_REASON, async (tx) => {
      return (await this.repo.findRetrievingCaseId(subOrderId, tx)) !== null;
    });
  }

  async receive(
    subOrderId: string,
    condition: RetrievalCondition,
    actor: RetrievalActor,
    note: string | null,
  ): Promise<void> {
    await this.txManager.runAsAdmin(`dispute-desk:retrieval:${actorLabel(actor)}`, async (tx) => {
      const id = await this.repo.findRetrievingCaseId(subOrderId, tx);
      if (id === null) throw new DisputeRetrievalNotFoundError(subOrderId);
      if (!(await this.repo.lockDispute(id, tx))) throw new DisputeCaseNotFoundError(id);
      const row = await this.repo.findCaseById(id, tx);
      if (row?.status !== 'RETRIEVING') throw new DisputeRetrievalNotFoundError(subOrderId);
      await this.receiveInTx(tx, row, condition, actor, note, new Date());
    });
  }

  /** One job step for a retrieval; `false` when nothing was due any more. */
  async sweep(id: string, now: Date): Promise<boolean> {
    return this.txManager.runAsAdmin(SYSTEM_REASON, async (tx) => {
      if (!(await this.repo.lockDispute(id, tx, true))) return false;
      const row = await this.repo.findCaseById(id, tx);
      if (row?.status !== 'RETRIEVING') return false;

      if (
        row.returnShippingStatus === 'READY_TO_PICK' &&
        row.retrievalPickByAt !== null &&
        row.retrievalPickByAt <= now
      ) {
        await this.rejectUnpicked(tx, row, now);
        return true;
      }

      if (row.returnShippingStatus === 'DELIVERED' && row.vendorReviewByAt === null) {
        const arrived = row.returnDeliveredAt ?? now;
        await this.repo.setVendorReviewDeadline(
          row.id,
          new Date(arrived.getTime() + VENDOR_REVIEW_WINDOW_MS),
          tx,
        );
        return true;
      }

      if (
        row.returnShippingStatus === 'DELIVERED' &&
        row.vendorReviewByAt !== null &&
        row.vendorReviewByAt <= now
      ) {
        await this.receiveInTx(
          tx,
          row,
          'DISCARDED',
          { kind: 'SYSTEM_CRON' },
          SYSTEM_VENDOR_REVIEW_NOTE,
          now,
        );
        return true;
      }
      return false;
    });
  }

  private async receiveInTx(
    tx: Tx,
    row: DisputeCaseRow,
    condition: RetrievalCondition,
    actor: RetrievalActor,
    note: string | null,
    now: Date,
  ): Promise<void> {
    if (row.returnShipmentId === null || row.returnShippingStatus !== 'DELIVERED') {
      throw new DisputeRetrievalNotArrivedError(row.id, row.returnShippingStatus);
    }

    await this.repo.markShipmentReceived(row.returnShipmentId, condition, now, tx);

    if (condition === 'MISMATCH') {
      await this.repo.reopenCase(
        row.id,
        new Date(now.getTime() + DISPUTE_DECIDE_WINDOW_MS),
        now,
        tx,
      );
    } else {
      await releaseReservations(tx, row.subOrderId, {
        restock: condition === 'RESELLABLE',
        reason: condition === 'RESELLABLE' ? 'DISPUTE_RETURNED' : 'DISPUTE_DISCARDED',
        now,
      });
      await this.refunds.resolveDisputeInTx(tx, row.refundId ?? '', {
        approved: true,
        returnGoods: true,
        ...(note === null ? {} : { notes: note }),
      });
      await this.repo.closeRetrieval(row.id, now, tx);
      await postRetrievalDebt(tx, this.ledger, this.repo, row.returnShipmentId);
    }

    await this.repo.insertAudit(
      {
        actorId: actor.kind === 'VENDOR' ? actor.userId : null,
        vendorId: row.vendorId,
        action: RETRIEVAL_AUDIT_ACTION,
        resourceType: 'Dispute',
        resourceId: row.id,
        beforeState: { status: row.status, refundStatus: row.refundStatus },
        afterState: {
          status: condition === 'MISMATCH' ? 'PENDING' : 'APPROVED_WITH_RETURN',
          condition,
          actor: actor.kind,
          returnShipmentId: row.returnShipmentId,
          note,
        },
      },
      tx,
    );
  }

  /** B6: the buyer never handed the goods over; the claim falls and the vendor is paid. */
  private async rejectUnpicked(tx: Tx, row: DisputeCaseRow, now: Date): Promise<void> {
    await this.refunds.resolveDisputeInTx(tx, row.refundId ?? '', {
      approved: false,
      notes: SYSTEM_RETRIEVAL_NOT_PICKED_NOTE,
    });
    if (row.returnShipmentId !== null)
      await this.repo.cancelShipment(row.returnShipmentId, now, tx);
    await this.repo.updateDecision(
      row.id,
      {
        status: 'REJECTED',
        approvedAmountMinor: null,
        decidedAt: now,
        decidedByActor: 'SYSTEM_CRON',
        decidedByUserId: null,
        decisionNote: SYSTEM_RETRIEVAL_NOT_PICKED_NOTE,
        returnShipmentId: row.returnShipmentId,
      },
      tx,
    );
    await this.repo.insertAudit(
      {
        actorId: null,
        vendorId: row.vendorId,
        action: DISPUTE_AUDIT_ACTION,
        resourceType: 'Dispute',
        resourceId: row.id,
        beforeState: { status: row.status, refundStatus: row.refundStatus },
        afterState: {
          status: 'REJECTED',
          actor: 'SYSTEM_CRON',
          note: SYSTEM_RETRIEVAL_NOT_PICKED_NOTE,
        },
      },
      tx,
    );
    // resolveDisputeInTx already told the buyer (ORDER_DISPUTE_REJECTED).
  }
}

function actorLabel(actor: RetrievalActor): string {
  return actor.kind === 'VENDOR' ? `vendor:${actor.userId}` : 'SYSTEM_CRON';
}
