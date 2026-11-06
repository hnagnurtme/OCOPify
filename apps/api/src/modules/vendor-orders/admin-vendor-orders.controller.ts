import { Controller, Get, Inject, Param, ParseUUIDPipe, Query, UseGuards } from '@nestjs/common';
import { ApiParam, ApiQuery, ApiTags, ApiBearerAuth } from '@nestjs/swagger';

import { CurrentUser, type AuthContext } from '@/common/index.js';
import { CheckPolicies, PoliciesGuard } from '@/core/guards/index.js';

import { QueryVendorOrdersDto } from './dto/index.js';
import type { VendorOrderStats } from './vendor-orders.response.js';
import { VendorOrdersService, type VendorOrderListResult } from './vendor-orders.service.js';

/**
 * Read-only view of one shop's order desk for a platform admin.
 *
 * The vendor routes take the shop from the session; here the admin names it in
 * the path, which is safe only because the policy is `manage all`. The service
 * is reused whole with a context pointing at that shop, so the query, the
 * vendor-mode transaction and the RLS scope are the ones the shop itself gets.
 */
@ApiTags('Admin Vendors')
@ApiBearerAuth('access-token')
@UseGuards(PoliciesGuard)
@CheckPolicies((ability) => ability.can('manage', 'all'))
@Controller({ path: 'admin/vendors/:vendorId/orders', version: '1' })
export class AdminVendorOrdersController {
  constructor(@Inject(VendorOrdersService) private readonly service: VendorOrdersService) {}

  @Get()
  @ApiParam({ name: 'vendorId', type: String, format: 'uuid' })
  @ApiQuery({ type: QueryVendorOrdersDto })
  async listOrders(
    @Param('vendorId', ParseUUIDPipe) vendorId: string,
    @Query() query: QueryVendorOrdersDto,
    @CurrentUser() user: AuthContext,
  ): Promise<VendorOrderListResult> {
    return this.service.listOrders(query, { ...user, activeVendorId: vendorId });
  }

  @Get('stats')
  @ApiParam({ name: 'vendorId', type: String, format: 'uuid' })
  async getStats(
    @Param('vendorId', ParseUUIDPipe) vendorId: string,
    @CurrentUser() user: AuthContext,
  ): Promise<VendorOrderStats> {
    return this.service.getStats({ ...user, activeVendorId: vendorId });
  }
}
