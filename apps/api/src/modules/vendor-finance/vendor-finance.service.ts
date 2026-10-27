import { subject } from '@casl/ability';
import { Inject, Injectable } from '@nestjs/common';

import { defineAbilityFor, type PaginationMeta } from '@repo/shared-types';

import type { AuthContext } from '@/common/index.js';
import { TransactionManager } from '@/core/database/transaction.manager.js';

import {
  type QueryFinanceSummaryDto,
  type QueryLedgerDto,
  type QueryPayoutsDto,
  type QueryRevenueSeriesDto,
} from './dto/index.js';
import {
  VendorFinanceContextRequiredError,
  VendorFinanceForbiddenError,
} from './errors/vendor-finance.errors.js';
import {
  toVendorLedgerEntry,
  toVendorPayout,
  type VendorFinanceSummary,
  type VendorLedgerEntryView,
  type VendorPayout,
  type VendorRevenueSeries,
} from './vendor-finance.mapper.js';
import { VendorFinanceRepository, type Period } from './vendor-finance.repository.js';

export interface VendorPayoutPage {
  items: VendorPayout[];
  meta: PaginationMeta & { totalAmountMinor: number };
}

export interface VendorLedgerPage {
  items: VendorLedgerEntryView[];
  meta: PaginationMeta;
}

/** Every amount on this surface is in Vietnamese đồng minor units. */
const CURRENCY_CODE = 'VND';

/**
 * 72 hours, restated from `ESCROW_HOLD_DURATION_MS`
 * (`apps/api/src/modules/payments/escrow/escrow-scheduler.service.ts:18`),
 * which is module-private and belongs to the `contract` lane. Exporting it
 * from there is the right fix and is that lane's call; until then this constant
 * carries the reference so the drift is visible rather than silent.
 */
const ESCROW_HOLD_HOURS = 72;

const DEFAULT_PERIOD_DAYS = 30;
const MS_PER_DAY = 24 * 60 * 60 * 1000;

/**
 * "Doanh số & Đối soát" — read-only, by construction.
 *
 * `vendor_ledger_entries_access_policy` lets the `vendor` branch read and
 * gives `WITH CHECK` to `admin` alone, so a write method here would be refused
 * by Postgres. The module has none, including the withdrawal request Figma
 * does not draw and the data model cannot express
 * (`plan/08-vendor-orders-finance-dashboard.md` §4.2, §7).
 */
@Injectable()
export class VendorFinanceService {
  constructor(
    @Inject(VendorFinanceRepository) private readonly repo: VendorFinanceRepository,
    @Inject(TransactionManager) private readonly txManager: TransactionManager,
  ) {}

  async getSummary(dto: QueryFinanceSummaryDto, user: AuthContext): Promise<VendorFinanceSummary> {
    const vendorId = this.requirePayoutAccess(user);
    const period = resolvePeriod(dto.from, dto.to);

    return this.txManager.runInVendorContext(vendorId, async (tx) => {
      const [availableBalanceMinor, heldEarningsMinor, totals, periodPaidOutMinor] =
        await Promise.all([
          this.repo.findCurrentBalanceMinor(vendorId, tx),
          this.repo.sumHeldEarningsMinor(vendorId, tx),
          this.repo.sumPeriodTotals(vendorId, period, tx),
          this.repo.sumPayoutAmountMinor(vendorId, period, tx),
        ]);

      return {
        currencyCode: CURRENCY_CODE,
        period: toPeriodView(period),
        availableBalanceMinor,
        heldEarningsMinor,
        periodRevenueMinor: totals.revenueMinor,
        periodCommissionMinor: totals.commissionMinor,
        periodNetEarningMinor: totals.netEarningMinor,
        periodSubOrderCount: totals.subOrderCount,
        periodPaidOutMinor,
        payoutPolicy: {
          holdHours: ESCROW_HOLD_HOURS,
          requiresCodReconciliation: true,
          pausedByDispute: true,
        },
      };
    });
  }

  async getRevenueSeries(
    dto: QueryRevenueSeriesDto,
    user: AuthContext,
  ): Promise<VendorRevenueSeries> {
    const vendorId = this.requirePayoutAccess(user);
    const period = resolvePeriod(dto.from, dto.to);

    return this.txManager.runInVendorContext(vendorId, async (tx) => {
      const points = await this.repo.findRevenueSeries(vendorId, period, dto.granularity, tx);

      return {
        currencyCode: CURRENCY_CODE,
        period: toPeriodView(period),
        granularity: dto.granularity,
        points,
      };
    });
  }

  async listPayouts(dto: QueryPayoutsDto, user: AuthContext): Promise<VendorPayoutPage> {
    const vendorId = this.requirePayoutAccess(user);
    const period = resolvePeriod(dto.from, dto.to);

    return this.txManager.runInVendorContext(vendorId, async (tx) => {
      const { items, total, totalAmountMinor } = await this.repo.findPayouts(
        vendorId,
        { page: dto.page, limit: dto.limit, period },
        tx,
      );

      return {
        items: items.map(toVendorPayout),
        meta: { ...toPageMeta(dto.page, dto.limit, total), totalAmountMinor },
      };
    });
  }

  async listLedger(dto: QueryLedgerDto, user: AuthContext): Promise<VendorLedgerPage> {
    const vendorId = this.requirePayoutAccess(user);
    const period = resolvePeriod(dto.from, dto.to);

    return this.txManager.runInVendorContext(vendorId, async (tx) => {
      const { items, total } = await this.repo.findLedger(
        vendorId,
        {
          page: dto.page,
          limit: dto.limit,
          period,
          ...(dto.entryType === undefined ? {} : { entryType: dto.entryType }),
        },
        tx,
      );

      return {
        items: items.map(toVendorLedgerEntry),
        meta: toPageMeta(dto.page, dto.limit, total),
      };
    });
  }

  /**
   * Layer 2 of three (`PoliciesGuard` is layer 1, RLS is layer 3).
   *
   * The guard asks `can('manage', 'Payout')` with a string subject, and CASL
   * drops every condition when the subject is a string — so it proves the role
   * carries a payout rule, not that the rule points at this shop. The question
   * is asked again here against the shop the session is actually bound to.
   */
  private requirePayoutAccess(user: AuthContext): string {
    const vendorId = user.activeVendorId;
    if (vendorId === undefined || vendorId === '') throw new VendorFinanceContextRequiredError();

    const ability = defineAbilityFor(user);
    const allowed = ability.can('manage', subject('Payout', { id: vendorId, vendorId }));
    if (!allowed) throw new VendorFinanceForbiddenError();

    return vendorId;
  }
}

/**
 * A half-open window `[from, to)`. Both ends default to the last thirty days,
 * which is what the four KPI tiles and the chart show when the page opens with
 * no filter in the URL.
 */
function resolvePeriod(from: string | undefined, to: string | undefined): Period {
  const end = to === undefined ? new Date() : new Date(to);
  const start =
    from === undefined
      ? new Date(end.getTime() - DEFAULT_PERIOD_DAYS * MS_PER_DAY)
      : new Date(from);

  return start.getTime() <= end.getTime() ? { from: start, to: end } : { from: end, to: start };
}

function toPeriodView(period: Period): { from: string; to: string } {
  return { from: period.from.toISOString(), to: period.to.toISOString() };
}

function toPageMeta(page: number, limit: number, total: number): PaginationMeta {
  return { page, limit, total, totalPages: total === 0 ? 0 : Math.ceil(total / limit) };
}
