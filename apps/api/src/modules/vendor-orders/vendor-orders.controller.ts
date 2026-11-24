import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Inject,
  Param,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiBody, ApiParam, ApiQuery } from '@nestjs/swagger';

import { CurrentUser, type AuthContext } from '@/common/index.js';
import { CheckPolicies, PoliciesGuard } from '@/core/guards/index.js';

import {
  HandoverSubOrderDto,
  QueryVendorOrdersDto,
  ReturnReceiptDto,
  ReviewVendorCancelDto,
} from './dto/index.js';
import {
  ApiConfirmVendorOrder,
  ApiGetVendorOrder,
  ApiGetVendorOrderStats,
  ApiHandOverVendorOrder,
  ApiListVendorOrders,
  ApiPackVendorOrder,
  ApiReceiveVendorOrderReturn,
  ApiReviewVendorOrderCancellation,
  ApiVendorOrders,
} from './vendor-orders.openapi.js';
import type { VendorOrderDetail, VendorOrderStats } from './vendor-orders.response.js';
import { VendorOrdersService, type VendorOrderListResult } from './vendor-orders.service.js';

/**
 * The cooperative's order desk.
 *
 * `can('manage', 'Order')` asked without a subject is a type-level question:
 * true for every ACTIVE shop membership (`ability.ts:80`), false for a
 * `CUSTOMER`, who holds only `create Order` and `read Order { customerId }`.
 * A `PLATFORM_ADMIN` passes through `manage all`; the service still refuses
 * unless the session carries an active shop, so this is not a side door into
 * another cooperative's orders.
 *
 * Route order is load-bearing: `stats` is declared before `:subOrderCode`, or
 * Express matches the literal path as a sub-order code and the stats endpoint
 * answers 404 (plan/08 §4.1).
 */
@ApiVendorOrders()
@UseGuards(PoliciesGuard)
@CheckPolicies((ability) => ability.can('manage', 'Order'))
@Controller({ path: 'vendor/orders', version: '1' })
export class VendorOrdersController {
  constructor(@Inject(VendorOrdersService) private readonly service: VendorOrdersService) {}

  @Get()
  @ApiListVendorOrders()
  @ApiQuery({ type: QueryVendorOrdersDto })
  async listOrders(
    @Query() query: QueryVendorOrdersDto,
    @CurrentUser() user: AuthContext,
  ): Promise<VendorOrderListResult> {
    return this.service.listOrders(query, user);
  }

  @Get('stats')
  @ApiGetVendorOrderStats()
  async getStats(@CurrentUser() user: AuthContext): Promise<VendorOrderStats> {
    return this.service.getStats(user);
  }

  @Get(':subOrderCode')
  @ApiGetVendorOrder()
  @ApiParam({ name: 'subOrderCode', type: String, required: true })
  async getOrder(
    @Param('subOrderCode') subOrderCode: string,
    @CurrentUser() user: AuthContext,
  ): Promise<VendorOrderDetail> {
    return this.service.getOrder(subOrderCode, user);
  }

  /*
   * The four steps are `POST` on a sub-resource named after the act, not a
   * `PATCH` carrying a target status: "confirmation" is something a shop
   * creates, and a client that may write `status` directly is a client that may
   * write a status the state machine forbids (rule 06 §B4).
   */
  @Post(':subOrderCode/confirmation')
  @HttpCode(HttpStatus.OK)
  @ApiConfirmVendorOrder()
  @ApiParam({ name: 'subOrderCode', type: String, required: true })
  async confirmOrder(
    @Param('subOrderCode') subOrderCode: string,
    @CurrentUser() user: AuthContext,
  ): Promise<VendorOrderDetail> {
    return this.service.confirmOrder(subOrderCode, user);
  }

  @Post(':subOrderCode/packing')
  @HttpCode(HttpStatus.OK)
  @ApiPackVendorOrder()
  @ApiParam({ name: 'subOrderCode', type: String, required: true })
  async startPacking(
    @Param('subOrderCode') subOrderCode: string,
    @CurrentUser() user: AuthContext,
  ): Promise<VendorOrderDetail> {
    return this.service.startPacking(subOrderCode, user);
  }

  @Post(':subOrderCode/handover')
  @HttpCode(HttpStatus.OK)
  @ApiHandOverVendorOrder()
  @ApiBody({ type: HandoverSubOrderDto })
  @ApiParam({ name: 'subOrderCode', type: String, required: true })
  async handOver(
    @Param('subOrderCode') subOrderCode: string,
    @Body() dto: HandoverSubOrderDto,
    @CurrentUser() user: AuthContext,
  ): Promise<VendorOrderDetail> {
    return this.service.handOver(subOrderCode, dto, user);
  }

  @Post(':subOrderCode/cancel-review')
  @HttpCode(HttpStatus.OK)
  @ApiReviewVendorOrderCancellation()
  @ApiBody({ type: ReviewVendorCancelDto })
  @ApiParam({ name: 'subOrderCode', type: String, required: true })
  async reviewCancellation(
    @Param('subOrderCode') subOrderCode: string,
    @Body() dto: ReviewVendorCancelDto,
    @CurrentUser() user: AuthContext,
  ): Promise<VendorOrderDetail> {
    return this.service.reviewCancellation(subOrderCode, dto, user);
  }

  @Post(':subOrderCode/return-receipt')
  @HttpCode(HttpStatus.OK)
  @ApiReceiveVendorOrderReturn()
  @ApiBody({ type: ReturnReceiptDto })
  @ApiParam({ name: 'subOrderCode', type: String, required: true })
  async receiveReturn(
    @Param('subOrderCode') subOrderCode: string,
    @Body() dto: ReturnReceiptDto,
    @CurrentUser() user: AuthContext,
  ): Promise<VendorOrderDetail> {
    return this.service.receiveReturn(subOrderCode, dto, user);
  }
}
