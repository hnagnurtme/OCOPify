import {
  Inject,
  Injectable,
  Logger,
  type OnModuleDestroy,
  type OnModuleInit,
} from '@nestjs/common';

import { TransactionManager } from '@/core/database/transaction.manager.js';
import { RefundService } from '@/modules/payments/index.js';

import {
  AUTO_RESOLVE_JOB_FIRST_DELAY_MS,
  AUTO_RESOLVE_JOB_INTERVAL_MS,
  DISPUTE_AUDIT_ACTION,
  JOB_BATCH_SIZE,
  SYSTEM_CRON_DECISION_NOTE,
} from './disputes.constants.js';
import { callsFromAttempts } from './disputes.mappers.js';
import { DisputesRepository } from './disputes.repository.js';

export interface DisputeSweepResult {
  disputesOpened: number;
  rtoOpened: number;
  autoResolved: number;
}

const OPEN_REFUND_STATUSES: readonly string[] = ['PENDING', 'PROCESSING'];
const SYSTEM_REASON = 'dispute-desk:job:SYSTEM_CRON';

/**
 * The dispute desk's periodic job (Q51), on the same `setInterval` pattern as
 * `OrderExpirationWorker`. Every ten minutes:
 *
 * 1. opens a `disputes` row for open dispute refunds filed before step 4f;
 * 2. opens an `rto_assessments` row (and its mock-carrier call log, Q53) for
 *    each shipment that came back;
 * 3. refunds every fast-track case whose two hours are up, as `SYSTEM_CRON`.
 *
 * Each case is its own transaction, locked `FOR UPDATE SKIP LOCKED`, so a
 * second API instance or an officer deciding the same case never doubles it.
 */
@Injectable()
export class DisputesJob implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(DisputesJob.name);
  private timer: ReturnType<typeof setInterval> | null = null;
  private firstRun: ReturnType<typeof setTimeout> | null = null;
  private isSweeping = false;

  constructor(
    @Inject(DisputesRepository) private readonly repo: DisputesRepository,
    @Inject(TransactionManager) private readonly txManager: TransactionManager,
    @Inject(RefundService) private readonly refunds: RefundService,
  ) {}

  onModuleInit(): void {
    this.firstRun = setTimeout(() => {
      void this.sweep();
    }, AUTO_RESOLVE_JOB_FIRST_DELAY_MS);
    this.firstRun.unref();
    this.timer = setInterval(() => {
      void this.sweep();
    }, AUTO_RESOLVE_JOB_INTERVAL_MS);
    this.timer.unref();
  }

  onModuleDestroy(): void {
    if (this.firstRun !== null) clearTimeout(this.firstRun);
    if (this.timer !== null) clearInterval(this.timer);
    this.firstRun = null;
    this.timer = null;
  }

  async sweep(now: Date = new Date()): Promise<DisputeSweepResult> {
    const result: DisputeSweepResult = { disputesOpened: 0, rtoOpened: 0, autoResolved: 0 };
    if (this.isSweeping) return result;
    this.isSweeping = true;

    try {
      result.disputesOpened = await this.txManager.runAsAdmin(SYSTEM_REASON, (tx) =>
        this.repo.openMissingDisputes(JOB_BATCH_SIZE, tx),
      );
      result.rtoOpened = await this.openRtoAssessments();

      const due = await this.txManager.runAsAdmin(SYSTEM_REASON, (tx) =>
        this.repo.findDueAutoResolve(now, JOB_BATCH_SIZE, tx),
      );
      for (const id of due) {
        try {
          if (await this.autoResolve(id, now)) result.autoResolved++;
        } catch (error: unknown) {
          this.logger.error({ disputeId: id, err: error }, 'Auto-refund of a dispute failed');
        }
      }

      if (result.disputesOpened + result.rtoOpened + result.autoResolved > 0) {
        this.logger.log(result, 'Dispute desk sweep');
      }
    } catch (error: unknown) {
      this.logger.error({ err: error }, 'Dispute desk sweep failed');
    } finally {
      this.isSweeping = false;
    }

    return result;
  }

  /**
   * Refunds one fast-track case (Q51). Re-reads it under the lock: an officer
   * may have ruled since the candidate list was read. `false` when skipped.
   * TODO(Q51): the 2-hour delay and the job interval are business rules.
   */
  async autoResolve(id: string, now: Date): Promise<boolean> {
    return this.txManager.runAsAdmin(SYSTEM_REASON, async (tx) => {
      if (!(await this.repo.lockDispute(id, tx, true))) return false;
      const row = await this.repo.findCaseById(id, tx);
      if (
        row?.status !== 'PENDING' ||
        !row.isFastTrack ||
        row.autoResolveAt === null ||
        row.autoResolveAt > now ||
        row.refundId === null ||
        !OPEN_REFUND_STATUSES.includes(row.refundStatus ?? '')
      ) {
        return false;
      }

      await this.refunds.resolveDisputeInTx(tx, row.refundId, {
        approved: true,
        returnGoods: false,
        notes: SYSTEM_CRON_DECISION_NOTE,
      });

      const decidedAt = new Date();
      await this.repo.updateDecision(
        id,
        {
          status: 'APPROVED_NO_RETURN',
          approvedAmountMinor: row.claimedAmountMinor,
          decidedAt,
          decidedByActor: 'SYSTEM_CRON',
          decidedByUserId: null,
          decisionNote: SYSTEM_CRON_DECISION_NOTE,
          returnShipmentId: null,
        },
        tx,
      );

      await this.repo.insertAudit(
        {
          actorId: null,
          vendorId: row.vendorId,
          action: DISPUTE_AUDIT_ACTION,
          resourceType: 'Dispute',
          resourceId: id,
          beforeState: { status: row.status, refundStatus: row.refundStatus },
          afterState: {
            status: 'APPROVED_NO_RETURN',
            decision: 'APPROVE_CUSTOMER_DISPOSES',
            actor: 'SYSTEM_CRON',
            refundId: row.refundId,
          },
        },
        tx,
      );
      return true;
    });
  }

  /**
   * One assessment per returned shipment. Fees: outbound is the shipment's
   * fee; the carrier's return-leg tariff is not stored anywhere, so the
   * return leg is taken equal to it. TODO(plan10-4f-return-fee).
   * Calls come from the mock carrier's failed attempts. TODO(Q53).
   */
  private async openRtoAssessments(): Promise<number> {
    return this.txManager.runAsAdmin(SYSTEM_REASON, async (tx) => {
      const candidates = await this.repo.findRtoCandidates(JOB_BATCH_SIZE, tx);
      let opened = 0;
      for (const shipment of candidates) {
        const attempts = shipment.deliveryAttempts ?? [];
        const assessmentId = await this.repo.insertRtoAssessment(
          shipment,
          {
            deliveryAttempts: attempts.length,
            outboundFeeMinor: shipment.shippingFeeMinor,
            returnFeeMinor: shipment.shippingFeeMinor,
          },
          tx,
        );
        if (assessmentId === null) continue;
        await this.repo.insertCarrierCalls(
          callsFromAttempts(attempts).map((call) => ({
            ...call,
            shipmentId: shipment.id,
            rtoAssessmentId: assessmentId,
            carrierCode: shipment.carrierCode,
          })),
          tx,
        );
        opened++;
      }
      return opened;
    });
  }
}
