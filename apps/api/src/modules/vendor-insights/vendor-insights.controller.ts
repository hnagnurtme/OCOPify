import { Controller, Get, Inject, Query, UseGuards } from '@nestjs/common';
import { ApiQuery } from '@nestjs/swagger';

import { CurrentUser, type AuthContext } from '@/common/index.js';
import { CheckPolicies, PoliciesGuard } from '@/core/guards/index.js';

import { QueryVendorInsightsOverviewDto } from './dto/index.js';
import { ApiVendorInsights, ApiVendorInsightsOverview } from './vendor-insights.openapi.js';
import type { VendorInsightsOverview } from './vendor-insights.response.js';
import { VendorInsightsService } from './vendor-insights.service.js';

@ApiVendorInsights()
@UseGuards(PoliciesGuard)
@CheckPolicies((ability) => ability.can('manage', 'Order'))
@Controller({ path: 'vendor/insights', version: '1' })
export class VendorInsightsController {
  constructor(@Inject(VendorInsightsService) private readonly service: VendorInsightsService) {}

  @Get('overview')
  @ApiVendorInsightsOverview()
  @ApiQuery({ type: QueryVendorInsightsOverviewDto })
  async getOverview(
    @Query() query: QueryVendorInsightsOverviewDto,
    @CurrentUser() user: AuthContext,
  ): Promise<VendorInsightsOverview> {
    return this.service.getOverview(query, user);
  }
}
