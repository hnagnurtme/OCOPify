import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  UnauthorizedException,
  UseGuards,
} from '@nestjs/common';
import { ApiBody, ApiOperation, ApiTags } from '@nestjs/swagger';

import { CurrentUser, type AuthContext } from '@/common/index.js';
import * as schema from '@/core/database/schema/index.js';
import { CheckPolicies, PoliciesGuard } from '@/core/guards/index.js';
import {
  GenerateReconciliationDto,
  ListShipmentsQueryDto,
  ReviewCancelRequestDto,
  SettleReconciliationDto,
  UpdateShipmentStatusDto,
} from '@/modules/logistics/dto/logistics.dto.js';
import {
  CarrierReconciliationService,
  type ReconciliationDetail,
} from '@/modules/logistics/services/carrier-reconciliation.service.js';
import {
  MockCarrierService,
  type EnrichedShipment,
  type ReviewCancelResult,
} from '@/modules/logistics/services/mock-carrier.service.js';
import {
  EscrowSchedulerService,
  RefundService,
  RequestRefundDto,
  ResolveDisputeDto,
  type ProcessPayoutsResult,
} from '@/modules/payments/index.js';

/**
 * Admin and shipper-simulator surface. Every service behind it runs through
 * `txManager.runAsAdmin`, so RLS is not a backstop here — the class-level
 * policy is the only thing between a signed-in customer and another vendor's
 * sub-orders or the payout cycle (plan/08 §3.1).
 */
@ApiTags('Logistics & Mock Carrier')
@UseGuards(PoliciesGuard)
@CheckPolicies((ability) => ability.can('manage', 'all'))
@Controller('logistics')
export class LogisticsController {
  constructor(
    private readonly carrierService: MockCarrierService,
    private readonly reconciliationService: CarrierReconciliationService,
    private readonly escrowService: EscrowSchedulerService,
    private readonly refundService: RefundService,
  ) {}

  @Get('shipments')
  @ApiOperation({
    summary: 'Lấy danh sách các kiện hàng vận chuyển (Dành cho Shipper Simulator & Admin)',
  })
  async listShipments(@Query() query: ListShipmentsQueryDto): Promise<EnrichedShipment[]> {
    return this.carrierService.listShipments(query);
  }

  @Post('shipments/:id/status')
  @ApiOperation({ summary: 'Cập nhật trạng thái vận đơn & Giả lập thu tiền COD' })
  async updateShipmentStatus(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateShipmentStatusDto,
  ): Promise<schema.Shipment> {
    return this.carrierService.updateShipmentStatus(id, dto);
  }

  @Post('sub-orders/:id/confirm')
  @ApiOperation({ summary: 'HTX xác nhận đơn hàng (Dành cho Dev Simulator & Testing)' })
  async confirmSubOrder(@Param('id', ParseUUIDPipe) id: string): Promise<schema.SubOrder> {
    return this.carrierService.confirmSubOrder(id);
  }

  @Post('sub-orders/:id/cancel-review')
  @ApiOperation({ summary: 'HTX duyệt yêu cầu hủy đơn hàng (Đồng ý / Từ chối)' })
  @ApiBody({ type: ReviewCancelRequestDto })
  async reviewCancelRequest(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ReviewCancelRequestDto,
  ): Promise<ReviewCancelResult> {
    return this.carrierService.reviewCancelRequest(id, dto);
  }

  @Get('reconciliations')
  // Finance desk (DR-0043); overrides the class policy.
  @CheckPolicies((ability) => ability.can('manage', 'FinanceDesk'))
  @ApiOperation({ summary: 'Danh sách các đợt đối soát COD của hãng vận chuyển' })
  async listReconciliations(): Promise<schema.CarrierReconciliation[]> {
    return this.reconciliationService.listReconciliations();
  }

  @Get('reconciliations/:id')
  // Finance desk (DR-0043); overrides the class policy.
  @CheckPolicies((ability) => ability.can('manage', 'FinanceDesk'))
  @ApiOperation({ summary: 'Chi tiết đợt đối soát kèm danh sách vận đơn' })
  async getReconciliationDetail(
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<ReconciliationDetail> {
    return this.reconciliationService.getReconciliationDetail(id);
  }

  @Post('reconciliations/generate')
  // Finance desk (DR-0043); overrides the class policy.
  @CheckPolicies((ability) => ability.can('manage', 'FinanceDesk'))
  @ApiOperation({ summary: 'Tạo bảng kê đối soát COD tự động cho hãng vận chuyển' })
  async generateReconciliation(
    @Body() dto: GenerateReconciliationDto,
  ): Promise<schema.CarrierReconciliation> {
    return this.reconciliationService.generateCarrierReconciliationBatch(dto.carrierCode);
  }

  @Post('reconciliations/:id/settle')
  // Finance desk (DR-0043); overrides the class policy.
  @CheckPolicies((ability) => ability.can('manage', 'FinanceDesk'))
  @ApiOperation({ summary: 'Xác nhận hãng vận chuyển tất toán chuyển khoản tiền COD về Sàn' })
  async settleReconciliation(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: SettleReconciliationDto,
  ): Promise<schema.CarrierReconciliation> {
    return this.reconciliationService.settleCarrierReconciliation(id, dto);
  }

  @Post('escrow/run-payout-cycle')
  // Finance desk (DR-0043); overrides the class policy.
  @CheckPolicies((ability) => ability.can('manage', 'FinanceDesk'))
  @ApiOperation({
    summary:
      'Chạy chu kỳ 4-Gate: kiểm tra đã giao, đối soát COD, hết 72h hoặc khách xác nhận, rồi đặt đơn ELIGIBLE để vào kỳ chi trả (không giải ngân)',
  })
  async runPayoutCycle(
    @Query('bypassTimeLock') bypassTimeLock?: string,
  ): Promise<ProcessPayoutsResult> {
    return this.escrowService.processEligiblePayouts({
      bypassTimeLock: bypassTimeLock === 'true',
    });
  }

  @Get('refunds')
  @CheckPolicies((ability) => ability.can('read', 'Order'))
  @ApiOperation({ summary: 'Danh sách các yêu cầu khiếu nại / hoàn tiền' })
  async listRefunds(@CurrentUser() user?: AuthContext): Promise<schema.Refund[]> {
    return this.refundService.listRefunds(user?.id);
  }

  @Post('refunds/request')
  @CheckPolicies((ability) => ability.can('create', 'Order'))
  @ApiOperation({ summary: 'Khởi tạo yêu cầu hoàn tiền / trả hàng cho đơn con' })
  @ApiBody({ type: RequestRefundDto })
  async requestRefund(
    @CurrentUser() user: AuthContext | undefined,
    @Body() dto: RequestRefundDto,
  ): Promise<schema.Refund> {
    if (!user?.id) {
      throw new UnauthorizedException('Vui lòng đăng nhập để thực hiện yêu cầu hoàn tiền.');
    }
    return this.refundService.requestRefund(user.id, dto);
  }

  @Post('refunds/:id/resolve')
  // Dispute desk (DR-0043); overrides the class policy.
  @CheckPolicies((ability) => ability.can('manage', 'DisputeDesk'))
  @ApiOperation({ summary: 'Admin phân xử tranh chấp hoàn tiền (Chấp thuận / Từ chối)' })
  async resolveDispute(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ResolveDisputeDto,
  ): Promise<schema.Refund> {
    return this.refundService.resolveDispute(id, dto);
  }
}
