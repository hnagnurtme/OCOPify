import { Controller, Get, Inject, Param, ParseUUIDPipe, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiParam, ApiQuery, ApiTags } from '@nestjs/swagger';

import { CurrentUser, type AuthContext } from '@/common/index.js';
import { CheckPolicies, PoliciesGuard } from '@/core/guards/index.js';

import { QueryFinanceSummaryDto, QueryRevenueSeriesDto } from './dto/index.js';
import { type VendorFinanceSummary, type VendorRevenueSeries } from './vendor-finance.mapper.js';
import { VendorFinanceService } from './vendor-finance.service.js';

/**
 * Read-only money view of one shop for a platform admin. Same reuse as
 * `AdminVendorOrdersController`: the service gets a context pointing at the
 * named shop, and `manage all` is what lets it past the `Payout` check.
 */
@ApiTags('Admin Vendors')
@ApiBearerAuth('access-token')
@UseGuards(PoliciesGuard)
@CheckPolicies((ability) => ability.can('manage', 'all'))
@Controller({ path: 'admin/vendors/:vendorId/finance', version: '1' })
export class AdminVendorFinanceController {
  constructor(@Inject(VendorFinanceService) private readonly service: VendorFinanceService) {}

  @Get('summary')
  @ApiParam({ name: 'vendorId', type: String, format: 'uuid' })
  @ApiQuery({ type: QueryFinanceSummaryDto })
  async getSummary(
    @Param('vendorId', ParseUUIDPipe) vendorId: string,
    @Query() query: QueryFinanceSummaryDto,
    @CurrentUser() user: AuthContext,
  ): Promise<VendorFinanceSummary> {
    return this.service.getSummary(query, { ...user, activeVendorId: vendorId });
  }

  @Get('revenue-series')
  @ApiParam({ name: 'vendorId', type: String, format: 'uuid' })
  @ApiQuery({ type: QueryRevenueSeriesDto })
  async getRevenueSeries(
    @Param('vendorId', ParseUUIDPipe) vendorId: string,
    @Query() query: QueryRevenueSeriesDto,
    @CurrentUser() user: AuthContext,
  ): Promise<VendorRevenueSeries> {
    return this.service.getRevenueSeries(query, { ...user, activeVendorId: vendorId });
  }
}
