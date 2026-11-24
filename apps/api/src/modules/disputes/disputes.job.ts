import {
  Inject,
  Injectable,
  Logger,
  type OnModuleDestroy,
  type OnModuleInit,
} from '@nestjs/common';

import { TransactionManager } from '@/core/database/transaction.manager.js';
import { RefundService } from '@/modules/payments/index.js';

import { DisputeRetrievalService } from './dispute-retrieval.service.js';
import {
  AUTO_RESOLVE_JOB_FIRST_DELAY_MS,
  AUTO_RESOLVE_JOB_INTERVAL_MS,
  DISPUTE_AUDIT_ACTION,
  JOB_BATCH_SIZE,
  RTO_DECIDE_WINDOW_MS,
  RTO_RETURN_FEE_RATIO_BPS,
  SMALL_CLAIM_THRESHOLD_MINOR,
  SYSTEM_CRON_DECISION_NOTE,
  SYSTEM_DECIDE_DEADLINE_NOTE,
  SYSTEM_RTO_VERDICT_NOTE,
  type DisputeDecision,
} from './disputes.constants.js';
import { callsFromAttempts } from './disputes.mappers.js';
import { DisputesRepository, type DisputeCaseRow } from './disputes.repository.js';
import { DisputesService } from './disputes.service.js';
import { RtoAssessmentsService } from './rto-assessments.service.js';

export interface DisputeSweepResult {
  disputesOpened: number;
  rtoOpened: number;
  autoResolved: number;
  rtoAutoRuled: number;
  retrievalsMoved: number;
  autoDecided: number;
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
    @Inject(RtoAssessmentsService) private readonly rto: RtoAssessmentsService,
    @Inject(DisputeRetrievalService) private readonly retrievals: DisputeRetrievalService,
    @Inject(DisputesService) private readonly desk: DisputesService,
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
    const result: DisputeSweepResult = {
      disputesOpened: 0,
      rtoOpened: 0,
      autoResolved: 0,
      rtoAutoRuled: 0,
      retrievalsMoved: 0,
      autoDecided: 0,
    };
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

      const dueRto = await this.txManager.runAsAdmin(SYSTEM_REASON, (tx) =>
        this.repo.findDueRtoVerdicts(now, RTO_DECIDE_WINDOW_MS, JOB_BATCH_SIZE, tx),
      );
      for (const id of dueRto) {
        try {
          if (await this.autoRuleRto(id, now)) result.rtoAutoRuled++;
        } catch (error: unknown) {
          this.logger.error({ rtoAssessmentId: id, err: error }, 'Auto-ruling of an RTO failed');
        }
      }

      const retrievals = await this.txManager.runAsAdmin(SYSTEM_REASON, (tx) =>
        this.repo.findRetrievalsToSweep(now, JOB_BATCH_SIZE, tx),
      );
      for (const id of retrievals) {
        try {
          if (await this.retrievals.sweep(id, now)) result.retrievalsMoved++;
        } catch (error: unknown) {
          this.logger.error({ disputeId: id, err: error }, 'Retrieval sweep step failed');
        }
      }

      const overdue = await this.txManager.runAsAdmin(SYSTEM_REASON, (tx) =>
        this.repo.findDueDecisions(now, JOB_BATCH_SIZE, tx),
      );
      for (const id of overdue) {
        try {
          if (await this.autoDecide(id, now)) result.autoDecided++;
        } catch (error: unknown) {
          this.logger.error({ disputeId: id, err: error }, 'Seven-day auto-approval failed');
        }
      }

      if (
        result.disputesOpened +
          result.rtoOpened +
          result.autoResolved +
          result.rtoAutoRuled +
          result.retrievalsMoved +
          result.autoDecided >
        0
      ) {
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
   * Spec 7.1 / DR-0057 B7: a case still undecided seven days after it opened
   * approves itself by the same rule an officer follows — up to 150.000đ the
   * buyer keeps the goods, above it a courier fetches them. A case the vendor
   * sent back as "not matching" already has its goods back and just settles.
   */
  async autoDecide(id: string, now: Date): Promise<boolean> {
    return this.txManager.runAsAdmin(SYSTEM_REASON, async (tx) => {
      if (!(await this.repo.lockDispute(id, tx, true))) return false;
      const row = await this.repo.findCaseById(id, tx);
      if (
        row?.status !== 'PENDING' ||
        row.decideByAt === null ||
        row.decideByAt > now ||
        row.refundId === null ||
        !OPEN_REFUND_STATUSES.includes(row.refundStatus ?? '')
      ) {
        return false;
      }

      const decision = autoDecisionFor(row);
      const outcome = await this.desk.applyDecision(
        tx,
        row,
        decision,
        SYSTEM_DECIDE_DEADLINE_NOTE,
        now,
      );
      await this.repo.updateDecision(
        id,
        {
          status: outcome.status,
          approvedAmountMinor: row.claimedAmountMinor,
          decidedAt: now,
          decidedByActor: 'SYSTEM_CRON',
          decidedByUserId: null,
          decisionNote: SYSTEM_DECIDE_DEADLINE_NOTE,
          returnShipmentId: outcome.returnShipmentId,
          retrievalPickByAt: outcome.retrievalPickByAt,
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
            status: outcome.status,
            decision,
            actor: 'SYSTEM_CRON',
            refundId: row.refundId,
            returnShipmentId: outcome.returnShipmentId,
          },
        },
        tx,
      );
      return true;
    });
  }

  /**
   * DR-0057 A4: three days after the parcel reached the vendor with no ruling,
   * the system rules customer fault. Re-reads under the lock: an officer may
   * have ruled since the candidate list was read.
   */
  async autoRuleRto(id: string, now: Date): Promise<boolean> {
    return this.txManager.runAsAdmin(SYSTEM_REASON, async (tx) => {
      const row = await this.repo.findRtoById(id, tx, true);
      if (row?.status !== 'PENDING' || row.shippingStatus !== 'RETURNED') return false;
      if (row.decideByAt !== null && row.decideByAt > now) return false;
      await this.rto.applyVerdict(
        tx,
        row,
        'CUSTOMER_FAULT',
        { kind: 'SYSTEM_CRON' },
        SYSTEM_RTO_VERDICT_NOTE,
      );
      return true;
    });
  }

  /**
   * One assessment per returned shipment. Fees: outbound is the shipment's
   * fee; the return leg is half of it (spec 7.2, DR-0057 A5) until the carrier
   * reports its own. TODO(plan10-4f-return-fee): take GHN's `Fee`.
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
            returnFeeMinor: Math.floor(
              (shipment.shippingFeeMinor * RTO_RETURN_FEE_RATIO_BPS) / 10_000,
            ),
            decideByAt:
              shipment.returnedAt === null
                ? null
                : new Date(shipment.returnedAt.getTime() + RTO_DECIDE_WINDOW_MS),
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

/** The officer's rule, applied by the job at the 7-day deadline (spec 7.1). */
export function autoDecisionFor(
  row: Pick<DisputeCaseRow, 'claimedAmountMinor' | 'returnReceivedAt'>,
): DisputeDecision {
  if (row.returnReceivedAt !== null) return 'APPROVE_WITH_RETURN';
  return row.claimedAmountMinor <= SMALL_CLAIM_THRESHOLD_MINOR
    ? 'APPROVE_CUSTOMER_DISPOSES'
    : 'APPROVE_WITH_RETURN';
}
