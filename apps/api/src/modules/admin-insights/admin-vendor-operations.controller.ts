import { Controller, Get, Inject, Query, UseGuards } from '@nestjs/common';
import { ApiQuery } from '@nestjs/swagger';

import { CurrentUser, type AuthContext } from '@/common/index.js';
import { CheckPolicies, PoliciesGuard } from '@/core/guards/index.js';

import {
  ApiAdminVendorOperations,
  ApiListVendorOperations,
  ApiVendorOperationsStats,
} from './admin-insights.openapi.js';
import type { VendorOperationsStats } from './admin-insights.response.js';
import { AdminInsightsService, type VendorOperationsPage } from './admin-insights.service.js';
import { QueryVendorOperationsDto, QueryVendorOperationsStatsDto } from './dto/index.js';

/**
 * "Kiểm soát vận hành" (`plan/09-platform-admin.md` §3.3). Read-only: the
 * suspension endpoints live in `modules/vendors`, not here.
 *
 * Route order is load-bearing only if a `:id` route is ever added; `stats` is
 * declared first so it cannot be shadowed.
 */
@ApiAdminVendorOperations()
@UseGuards(PoliciesGuard)
@CheckPolicies((ability) => ability.can('manage', 'all'))
@Controller({ path: 'admin/vendor-operations', version: '1' })
export class AdminVendorOperationsController {
  constructor(@Inject(AdminInsightsService) private readonly service: AdminInsightsService) {}

  @Get('stats')
  @ApiVendorOperationsStats()
  @ApiQuery({ type: QueryVendorOperationsStatsDto })
  async getStats(
    @Query() query: QueryVendorOperationsStatsDto,
    @CurrentUser() user: AuthContext,
  ): Promise<VendorOperationsStats> {
    return this.service.getVendorOperationsStats(query, user);
  }

  @Get()
  @ApiListVendorOperations()
  @ApiQuery({ type: QueryVendorOperationsDto })
  async list(
    @Query() query: QueryVendorOperationsDto,
    @CurrentUser() user: AuthContext,
  ): Promise<VendorOperationsPage> {
    return this.service.listVendorOperations(query, user);
  }
}
