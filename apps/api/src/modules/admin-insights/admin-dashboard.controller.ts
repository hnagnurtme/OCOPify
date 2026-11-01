import { Controller, Get, Inject, Query, UseGuards } from '@nestjs/common';
import { ApiQuery } from '@nestjs/swagger';

import { CurrentUser, type AuthContext } from '@/common/index.js';
import { CheckPolicies, PoliciesGuard } from '@/core/guards/index.js';

import {
  ApiAdminDashboard,
  ApiDashboardAccounting,
  ApiDashboardRevenueSeries,
  ApiDashboardSummary,
} from './admin-insights.openapi.js';
import type {
  DashboardAccounting,
  DashboardRevenueSeries,
  DashboardSummary,
} from './admin-insights.response.js';
import { AdminInsightsService } from './admin-insights.service.js';
import {
  QueryDashboardAccountingDto,
  QueryDashboardRevenueSeriesDto,
  QueryDashboardSummaryDto,
} from './dto/index.js';

/**
 * "Tổng quan" of the platform admin (`plan/09-platform-admin.md` §3.1).
 * `manage all` is the one question only PLATFORM_ADMIN answers yes to
 * (DR-0041), so a customer or a shop OWNER gets 403 on the whole class.
 */
@ApiAdminDashboard()
@UseGuards(PoliciesGuard)
@CheckPolicies((ability) => ability.can('manage', 'all'))
@Controller({ path: 'admin/dashboard', version: '1' })
export class AdminDashboardController {
  constructor(@Inject(AdminInsightsService) private readonly service: AdminInsightsService) {}

  @Get('summary')
  @ApiDashboardSummary()
  @ApiQuery({ type: QueryDashboardSummaryDto })
  async getSummary(
    @Query() query: QueryDashboardSummaryDto,
    @CurrentUser() user: AuthContext,
  ): Promise<DashboardSummary> {
    return this.service.getSummary(query, user);
  }

  @Get('revenue-series')
  @ApiDashboardRevenueSeries()
  @ApiQuery({ type: QueryDashboardRevenueSeriesDto })
  async getRevenueSeries(
    @Query() query: QueryDashboardRevenueSeriesDto,
    @CurrentUser() user: AuthContext,
  ): Promise<DashboardRevenueSeries> {
    return this.service.getRevenueSeries(query, user);
  }

  @Get('accounting')
  @ApiDashboardAccounting()
  @ApiQuery({ type: QueryDashboardAccountingDto })
  async getAccounting(
    @Query() query: QueryDashboardAccountingDto,
    @CurrentUser() user: AuthContext,
  ): Promise<DashboardAccounting> {
    return this.service.getAccounting(query, user);
  }
}
