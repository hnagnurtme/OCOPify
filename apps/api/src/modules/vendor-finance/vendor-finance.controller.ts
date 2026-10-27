import { Controller, Get, Inject, Query, UseGuards } from '@nestjs/common';
import { ApiQuery } from '@nestjs/swagger';

import { CurrentUser, type AuthContext } from '@/common/index.js';
import { CheckPolicies, PoliciesGuard } from '@/core/guards/index.js';

import {
  QueryFinanceSummaryDto,
  QueryLedgerDto,
  QueryPayoutsDto,
  QueryRevenueSeriesDto,
} from './dto/index.js';
import { type VendorFinanceSummary, type VendorRevenueSeries } from './vendor-finance.mapper.js';
import {
  ApiVendorFinance,
  ApiVendorFinanceSummary,
  ApiVendorLedger,
  ApiVendorPayouts,
  ApiVendorRevenueSeries,
} from './vendor-finance.openapi.js';
import {
  VendorFinanceService,
  type VendorLedgerPage,
  type VendorPayoutPage,
} from './vendor-finance.service.js';

/**
 * "Doanh số & Đối soát" for one shop — four endpoints, all `GET`.
 *
 * `can('manage', 'Payout')` is OWNER only (`ability.ts:89`): the money of the
 * cooperative is not the daily product work every ACTIVE member does, and a
 * STAFF session therefore gets a 403 on this whole controller. The guard is
 * layer 1 and only proves the role carries the rule — the service asks the
 * ownership question again with `subject('Payout', …)`, and RLS closes it
 * (`plan/08-vendor-orders-finance-dashboard.md` §4.2).
 *
 * There is no `payouts/:id`: a payout *is* a sub-order, so the detailed
 * statement of a row is `/vendor/orders/<subOrderCode>` (§3.2).
 */
@ApiVendorFinance()
@UseGuards(PoliciesGuard)
@CheckPolicies((ability) => ability.can('manage', 'Payout'))
@Controller({ path: 'vendor/finance', version: '1' })
export class VendorFinanceController {
  constructor(@Inject(VendorFinanceService) private readonly service: VendorFinanceService) {}

  @Get('summary')
  @ApiVendorFinanceSummary()
  @ApiQuery({ type: QueryFinanceSummaryDto })
  async getSummary(
    @Query() query: QueryFinanceSummaryDto,
    @CurrentUser() user: AuthContext,
  ): Promise<VendorFinanceSummary> {
    return this.service.getSummary(query, user);
  }

  @Get('revenue-series')
  @ApiVendorRevenueSeries()
  @ApiQuery({ type: QueryRevenueSeriesDto })
  async getRevenueSeries(
    @Query() query: QueryRevenueSeriesDto,
    @CurrentUser() user: AuthContext,
  ): Promise<VendorRevenueSeries> {
    return this.service.getRevenueSeries(query, user);
  }

  @Get('payouts')
  @ApiVendorPayouts()
  @ApiQuery({ type: QueryPayoutsDto })
  async listPayouts(
    @Query() query: QueryPayoutsDto,
    @CurrentUser() user: AuthContext,
  ): Promise<VendorPayoutPage> {
    return this.service.listPayouts(query, user);
  }

  @Get('ledger')
  @ApiVendorLedger()
  @ApiQuery({ type: QueryLedgerDto })
  async listLedger(
    @Query() query: QueryLedgerDto,
    @CurrentUser() user: AuthContext,
  ): Promise<VendorLedgerPage> {
    return this.service.listLedger(query, user);
  }
}
