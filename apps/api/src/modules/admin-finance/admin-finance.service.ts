import { Inject, Injectable } from '@nestjs/common';

import type { PaginationMeta } from '@repo/shared-types';

import { TransactionManager } from '@/core/database/transaction.manager.js';

import {
  ESCROW_HOLD_MS,
  CURRENCY_CODE,
  DEFAULT_PERIOD_DAYS,
  FINANCE_AUDIT_ACTIONS,
  FINANCE_TIME_ZONE,
  FINANCE_UTC_OFFSET_MS,
  MAX_PERIOD_DAYS,
  MS_PER_DAY,
  RECENT_ACTIVITY_LIMIT,
  type RefundWaitingStep,
} from './admin-finance.constants.js';
import {
  AdminFinanceRepository,
  type ActivityDbRow,
  type EscrowDbRow,
  type FlowDbRow,
  type Period,
  type RefundDbRow,
} from './admin-finance.repository.js';
import type {
  EscrowFlow,
  EscrowFlowPoint,
  EscrowRow,
  FinanceActivity,
  FinanceRefundRow,
  FinanceSummary,
} from './admin-finance.response.js';
import type {
  QueryEscrowFlowDto,
  QueryEscrowListDto,
  QueryFinanceRefundsDto,
  QueryFinanceSummaryDto,
} from './dto/index.js';
import { FinancePeriodTooLongError } from './errors/admin-finance.errors.js';

export interface EscrowPage {
  items: EscrowRow[];
  meta: PaginationMeta;
}

export interface FinanceRefundPage {
  items: FinanceRefundRow[];
  meta: PaginationMeta;
}

/**
 * The finance desk — read-only, by construction (DR-0045). The controller
 * carries `can('manage', 'FinanceDesk')` at class level; every read here runs
 * inside `runAsAdmin`, whose `admin` RLS branch lets it see across shops (Q44).
 */
@Injectable()
export class AdminFinanceService {
  constructor(
    @Inject(AdminFinanceRepository) private readonly repo: AdminFinanceRepository,
    @Inject(TransactionManager) private readonly txManager: TransactionManager,
  ) {}

  async getSummary(dto: QueryFinanceSummaryDto): Promise<FinanceSummary> {
    const period = resolvePeriod(dto.from, dto.to, new Date());
    const previous = previousPeriodOf(period);

    return this.txManager.runAsAdmin('finance:summary', async (tx) => {
      const current = await this.repo.findPeriodTotals(period, tx);
      const before = await this.repo.findPeriodTotals(previous, tx);
      const escrow = await this.repo.findEscrowBalance(tx);
      const payoutForecast = await this.repo.findPayoutForecast(
        new Date(Date.now() - ESCROW_HOLD_MS),
        tx,
      );
      const queue = await this.repo.findQueue(tx);
      const activity = await this.repo.findRecentEscrowActivity(RECENT_ACTIVITY_LIMIT, tx);

      return {
        currencyCode: CURRENCY_CODE,
        period: toPeriodView(period),
        previousPeriod: toPeriodView(previous),
        current,
        previous: before,
        escrow,
        payoutForecast,
        queue,
        recentActivity: activity.map(toActivity),
      };
    });
  }

  async getEscrowFlow(dto: QueryEscrowFlowDto): Promise<EscrowFlow> {
    const { period, days } = lastDaysOf(dto.days, new Date());

    const rows = await this.txManager.runAsAdmin('finance:escrow-flow', (tx) =>
      this.repo.findEscrowFlow(period, tx),
    );

    return {
      currencyCode: CURRENCY_CODE,
      timeZone: FINANCE_TIME_ZONE,
      days: dto.days,
      points: densify(days, rows),
    };
  }

  async listEscrow(dto: QueryEscrowListDto): Promise<EscrowPage> {
    const { rows, total } = await this.txManager.runAsAdmin('finance:list-escrow', (tx) =>
      this.repo.findEscrowPage(
        {
          q: dto.q,
          escrowStatus: dto.escrowStatus,
          payoutStatus: dto.payoutStatus,
          page: dto.page,
          limit: dto.limit,
        },
        tx,
      ),
    );

    return { items: rows.map(toEscrowRow), meta: toPageMeta(dto.page, dto.limit, total) };
  }

  async listRefunds(dto: QueryFinanceRefundsDto): Promise<FinanceRefundPage> {
    const { rows, total } = await this.txManager.runAsAdmin('finance:list-refunds', (tx) =>
      this.repo.findRefundPage(
        { q: dto.q, reason: dto.reason, status: dto.status, page: dto.page, limit: dto.limit },
        tx,
      ),
    );

    return { items: rows.map(toRefundRow), meta: toPageMeta(dto.page, dto.limit, total) };
  }
}

/**
 * A half-open window `[from, to)`. Defaults to the last thirty days ending
 * now; a reversed pair is swapped rather than refused, like `admin/dashboard`.
 */
export function resolvePeriod(from: string | undefined, to: string | undefined, now: Date): Period {
  const end = to === undefined ? now : new Date(to);
  const start =
    from === undefined
      ? new Date(end.getTime() - DEFAULT_PERIOD_DAYS * MS_PER_DAY)
      : new Date(from);
  const period =
    start.getTime() <= end.getTime() ? { from: start, to: end } : { from: end, to: start };

  if (period.to.getTime() - period.from.getTime() > MAX_PERIOD_DAYS * MS_PER_DAY) {
    throw new FinancePeriodTooLongError(MAX_PERIOD_DAYS);
  }

  return period;
}

/** The window of equal length that ends exactly where `period` starts. */
export function previousPeriodOf(period: Period): Period {
  const span = period.to.getTime() - period.from.getTime();
  return { from: new Date(period.from.getTime() - span), to: period.from };
}

/**
 * The last `count` Vietnamese calendar days, today included, as the window
 * `[00:00 of the first, 00:00 of tomorrow)` and the list of `YYYY-MM-DD`.
 */
export function lastDaysOf(count: number, now: Date): { period: Period; days: string[] } {
  const local = new Date(now.getTime() + FINANCE_UTC_OFFSET_MS);
  const tomorrowLocal = Date.UTC(
    local.getUTCFullYear(),
    local.getUTCMonth(),
    local.getUTCDate() + 1,
  );
  const firstLocal = tomorrowLocal - count * MS_PER_DAY;

  const days: string[] = [];
  for (let at = firstLocal; at < tomorrowLocal; at += MS_PER_DAY) {
    days.push(new Date(at).toISOString().slice(0, 10));
  }

  return {
    period: {
      from: new Date(firstLocal - FINANCE_UTC_OFFSET_MS),
      to: new Date(tomorrowLocal - FINANCE_UTC_OFFSET_MS),
    },
    days,
  };
}

/** One point per day: a quiet day reads as zero, not as a gap. */
export function densify(days: readonly string[], rows: readonly FlowDbRow[]): EscrowFlowPoint[] {
  const byDay = new Map(rows.map((row) => [row.day, row]));
  return days.map((day) => ({
    day,
    inflowMinor: byDay.get(day)?.inflowMinor ?? 0,
    releasedMinor: byDay.get(day)?.releasedMinor ?? 0,
  }));
}

function toActivity(row: ActivityDbRow): FinanceActivity {
  return {
    id: row.id,
    entryType: row.entryType,
    direction: row.direction,
    amountMinor: row.amountMinor,
    occurredAt: row.occurredAt.toISOString(),
    subOrderCode: row.subOrderCode,
    vendor:
      row.vendorId === null || row.vendorName === null
        ? null
        : { id: row.vendorId, name: row.vendorName },
  };
}

export function toEscrowRow(row: EscrowDbRow): EscrowRow {
  return {
    subOrderId: row.subOrderId,
    subOrderCode: row.subOrderCode,
    orderCode: row.orderCode,
    vendor: { id: row.vendorId, name: row.vendorName },
    payableMinor: row.payableMinor,
    status: row.status,
    escrowStatus: row.escrowStatus,
    payoutStatus: row.payoutStatus,
    deliveredAt: row.deliveredAt?.toISOString() ?? null,
    escrowReleaseAt: row.escrowReleaseAt?.toISOString() ?? null,
    ...holdOf(row),
  };
}

/**
 * Q50: a `FROZEN` escrow is the desk's when the desk's latest hold audit is a
 * freeze; otherwise a dispute or refund froze it.
 */
export function holdOf(row: {
  escrowStatus: string;
  holdAction: string | null;
  holdReason: string | null;
}): Pick<EscrowRow, 'holdSource' | 'holdReason'> {
  if (row.escrowStatus !== 'FROZEN') return { holdSource: null, holdReason: null };
  if (row.holdAction === FINANCE_AUDIT_ACTIONS.ESCROW_FROZEN) {
    return { holdSource: 'FINANCE', holdReason: row.holdReason };
  }
  return { holdSource: 'OTHER', holdReason: null };
}

/** Names the step that holds an open refund, so the desk knows who has to act. */
export function refundWaitingStep(
  row: Pick<RefundDbRow, 'status' | 'reason' | 'disputeStatus' | 'returnShippingStatus'>,
): RefundWaitingStep | null {
  if (row.status !== 'PENDING' && row.status !== 'PROCESSING') return null;
  if (row.disputeStatus === 'PENDING') return 'DISPUTE_DECISION';
  if (row.disputeStatus === 'RETRIEVING') {
    if (row.returnShippingStatus === 'READY_TO_PICK') return 'RETURN_PICKUP';
    return row.returnShippingStatus === 'DELIVERED' ? 'VENDOR_RECEIPT' : 'RETURN_TRANSIT';
  }
  return row.disputeStatus === null && row.reason === 'RTO_RETURNED' ? 'RTO_VERDICT' : null;
}

export function toRefundRow(row: RefundDbRow): FinanceRefundRow {
  return {
    id: row.id,
    refundCode: row.refundCode,
    orderCode: row.orderCode,
    subOrderCode: row.subOrderCode,
    vendor:
      row.vendorId === null || row.vendorName === null
        ? null
        : { id: row.vendorId, name: row.vendorName },
    amountMinor: row.amountMinor,
    reason: row.reason,
    status: row.status,
    waitingOn: refundWaitingStep(row),
    isReturnRequired: row.isReturnRequired,
    destinationType: row.destinationType,
    notes: row.notes,
    createdAt: row.createdAt.toISOString(),
    processedAt: row.processedAt?.toISOString() ?? null,
    refundScope: row.refundScope,
    prorataBasisMinor: row.prorataBasisMinor,
    vendorBorneMinor: row.vendorBorneMinor,
    platformBorneMinor: row.platformBorneMinor,
    commissionRateBps: row.commissionRateBps,
    subOrderPayableMinor: row.subOrderPayableMinor,
  };
}

function toPeriodView(period: Period): { from: string; to: string } {
  return { from: period.from.toISOString(), to: period.to.toISOString() };
}

export function toPageMeta(page: number, limit: number, total: number): PaginationMeta {
  return { page, limit, total, totalPages: total === 0 ? 0 : Math.ceil(total / limit) };
}
