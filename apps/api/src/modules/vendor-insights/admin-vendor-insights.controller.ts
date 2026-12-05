import { Controller, Get, Inject, Param, ParseUUIDPipe, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiParam, ApiQuery, ApiTags } from '@nestjs/swagger';

import { CurrentUser, type AuthContext } from '@/common/index.js';
import { CheckPolicies, PoliciesGuard } from '@/core/guards/index.js';

import { QueryVendorInsightsOverviewDto } from './dto/index.js';
import { ApiVendorInsightsOverview } from './vendor-insights.openapi.js';
import type { VendorInsightsOverview } from './vendor-insights.response.js';
import { VendorInsightsService } from './vendor-insights.service.js';

/**
 * Symmetric admin read-only route for `VendorDashboardOverview` on
 * `/admin/vendors/:vendorId` (DR-0051, DR-0063).
 */
@ApiTags('Admin Vendors')
@ApiBearerAuth('access-token')
@UseGuards(PoliciesGuard)
@CheckPolicies((ability) => ability.can('manage', 'all'))
@Controller({ path: 'admin/vendors/:vendorId/insights', version: '1' })
export class AdminVendorInsightsController {
  constructor(@Inject(VendorInsightsService) private readonly service: VendorInsightsService) {}

  @Get('overview')
  @ApiVendorInsightsOverview()
  @ApiParam({ name: 'vendorId', type: String, format: 'uuid' })
  @ApiQuery({ type: QueryVendorInsightsOverviewDto })
  async getOverview(
    @Param('vendorId', ParseUUIDPipe) vendorId: string,
    @Query() query: QueryVendorInsightsOverviewDto,
    @CurrentUser() user: AuthContext,
  ): Promise<VendorInsightsOverview> {
    return this.service.getOverview(query, { ...user, activeVendorId: vendorId });
  }
}
