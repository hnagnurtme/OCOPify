import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Inject,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiQuery } from '@nestjs/swagger';

import { CurrentUser, type AuthContext } from '@/common/index.js';
import { CheckPolicies, PoliciesGuard } from '@/core/guards/index.js';

import { ApiFinanceDesk, ApiFinanceRead, ApiFinanceWrite } from './admin-finance.openapi.js';
import {
  EscrowRowResponseDto,
  FinanceRefundRowResponseDto,
  type EscrowRow,
  type FinanceRefundRow,
} from './admin-finance.response.js';
import {
  CreateShippingAdjustmentDto,
  EscrowHoldDto,
  QueryRtoChargesDto,
  QueryShippingAdjustmentsDto,
  RefundAllocationDto,
  ShippingAdjustmentNoteDto,
} from './dto/index.js';
import {
  RtoChargePageResponseDto,
  RtoChargeResponseDto,
  ShippingAdjustmentPageResponseDto,
  ShippingAdjustmentResponseDto,
  type RtoChargeRow,
  type ShippingAdjustmentRow,
} from './finance-operations.response.js';
import {
  FinanceOperationsService,
  type RtoChargePage,
  type ShippingAdjustmentPage,
} from './finance-operations.service.js';

/**
 * Kế toán Sàn — escrow freeze (Q50) and step 4d of `plan/10` (DR-0045 §5–§6).
 * Same class-level policy as the read controller: `FinanceDesk`, which no
 * vendor holds; the general admin passes through `manage all`.
 */
@ApiFinanceDesk()
@UseGuards(PoliciesGuard)
@CheckPolicies((ability) => ability.can('manage', 'FinanceDesk'))
@Controller({ path: 'finance', version: '1' })
export class FinanceOperationsController {
  constructor(
    @Inject(FinanceOperationsService) private readonly service: FinanceOperationsService,
  ) {}

  @Post('escrow/:subOrderId/freeze')
  @HttpCode(HttpStatus.OK)
  @ApiFinanceWrite({
    summary: 'Phong tỏa ký quỹ của một đơn con',
    description:
      'Q50: `escrow_status` `HOLDING → FROZEN`, kèm lý do ghi vào `audit_logs` (`FINANCE_ESCROW_FROZEN`). Đơn con đóng băng không được giải ngân, kể cả khi đã nằm trong kỳ chi trả. 409 khi ký quỹ không đang tạm giữ hoặc đơn chưa có tiền.',
    type: EscrowRowResponseDto,
    body: EscrowHoldDto,
  })
  async freezeEscrow(
    @Param('subOrderId', new ParseUUIDPipe()) subOrderId: string,
    @Body() body: EscrowHoldDto,
    @CurrentUser() user: AuthContext,
  ): Promise<EscrowRow> {
    return this.service.freezeEscrow(subOrderId, body.reason, user.id);
  }

  @Post('escrow/:subOrderId/unfreeze')
  @HttpCode(HttpStatus.OK)
  @ApiFinanceWrite({
    summary: 'Mở phong tỏa ký quỹ do bàn kế toán đặt',
    description:
      'Chỉ mở được khi lần phong tỏa gần nhất là của bàn kế toán và đơn con không còn hoàn tiền hoặc tranh chấp mở. Ký quỹ đóng băng do tranh chấp thuộc bàn phân xử. Ghi `FINANCE_ESCROW_UNFROZEN` kèm lý do.',
    type: EscrowRowResponseDto,
    body: EscrowHoldDto,
  })
  async unfreezeEscrow(
    @Param('subOrderId', new ParseUUIDPipe()) subOrderId: string,
    @Body() body: EscrowHoldDto,
    @CurrentUser() user: AuthContext,
  ): Promise<EscrowRow> {
    return this.service.unfreezeEscrow(subOrderId, body.reason, user.id);
  }

  @Post('refunds/:id/allocation')
  @HttpCode(HttpStatus.OK)
  @ApiFinanceWrite({
    summary: 'Phân loại và phân bổ pro-rata một khoản hoàn tiền',
    description:
      'Ghi `refund_scope` và phần gian hàng/sàn chịu. Gốc pro-rata là `payable_minor` của đơn con; sàn chịu `floor(amount × commission_rate_bps / 10000)`, gian hàng chịu phần còn lại (DR-0045 §5). Không chuyển tiền: hoàn tiền vẫn do `RefundService` thực hiện. 409 khi hoàn tiền không gắn đơn con, đã thất bại, hoặc đã chi xong và đã phân bổ.',
    type: FinanceRefundRowResponseDto,
    body: RefundAllocationDto,
  })
  async allocateRefund(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() body: RefundAllocationDto,
    @CurrentUser() user: AuthContext,
  ): Promise<FinanceRefundRow> {
    return this.service.allocateRefund(id, body.refundScope, user.id);
  }

  @Get('rto-charges')
  @ApiQuery({ type: QueryRtoChargesDto })
  @ApiFinanceRead({
    summary: 'Danh sách kiện chuyển hoàn và công nợ chiều về',
    description:
      'Mỗi dòng một vận đơn `RETURNED`, kèm thẩm định chuyển hoàn (nếu có) và bút toán `SHIPPING_DEBT_RETURN` đã ghi. `recorded` lọc đã/chưa ghi nợ.',
    type: RtoChargePageResponseDto,
  })
  async listRtoCharges(@Query() query: QueryRtoChargesDto): Promise<RtoChargePage> {
    return this.service.listRtoCharges(query);
  }

  @Post('rto-charges/:shipmentId/debt')
  @HttpCode(HttpStatus.OK)
  @ApiFinanceWrite({
    summary: 'Ghi nhận công nợ cước chuyển hoàn cho gian hàng',
    description:
      'Ghi một bút toán sổ phụ gian hàng `SHIPPING_DEBT_RETURN` DEBIT qua `FinancialLedgerService` (khoá chống trùng theo vận đơn). Số tiền là cước chiều về đã thẩm định, hoặc cước chiều đi khi chưa thẩm định. 409 khi lỗi thuộc ĐVVC hoặc khách đã chịu phí, hoặc đã ghi.',
    type: RtoChargeResponseDto,
  })
  async recordRtoDebt(
    @Param('shipmentId', new ParseUUIDPipe()) shipmentId: string,
    @CurrentUser() user: AuthContext,
  ): Promise<RtoChargeRow> {
    return this.service.recordRtoDebt(shipmentId, user.id);
  }

  @Get('shipping-adjustments')
  @ApiQuery({ type: QueryShippingAdjustmentsDto })
  @ApiFinanceRead({
    summary: 'Danh sách chênh lệch khối lượng/kích thước vận chuyển',
    description: 'Tìm theo mã vận đơn, mã đơn con, tên gian hàng; lọc `status`. Mới nhất trước.',
    type: ShippingAdjustmentPageResponseDto,
  })
  async listShippingAdjustments(
    @Query() query: QueryShippingAdjustmentsDto,
  ): Promise<ShippingAdjustmentPage> {
    return this.service.listShippingAdjustments(query);
  }

  @Post('shipping-adjustments')
  @ApiFinanceWrite({
    summary: 'Ghi nhận chênh lệch cước của một kiện',
    description:
      'Khối lượng và phí khai báo đọc từ vận đơn; client chỉ gửi số đo và phí thực tế của ĐVVC. Một kiện một bản ghi.',
    type: ShippingAdjustmentResponseDto,
    body: CreateShippingAdjustmentDto,
    status: 201,
  })
  async createShippingAdjustment(
    @Body() body: CreateShippingAdjustmentDto,
    @CurrentUser() user: AuthContext,
  ): Promise<ShippingAdjustmentRow> {
    return this.service.createShippingAdjustment(body, user.id);
  }

  @Post('shipping-adjustments/:id/deduction')
  @HttpCode(HttpStatus.OK)
  @ApiFinanceWrite({
    summary: 'Khấu trừ chênh lệch cước vào công nợ gian hàng',
    description:
      'Chuyển `DEDUCTED` và ghi `SHIPPING_DEBT_WEIGHT` DEBIT vào sổ phụ gian hàng qua `FinancialLedgerService`. Chỉ khi phí thực tế cao hơn phí khai báo.',
    type: ShippingAdjustmentResponseDto,
  })
  async deductShippingAdjustment(
    @Param('id', new ParseUUIDPipe()) id: string,
    @CurrentUser() user: AuthContext,
  ): Promise<ShippingAdjustmentRow> {
    return this.service.deductShippingAdjustment(id, user.id);
  }

  @Post('shipping-adjustments/:id/dispute')
  @HttpCode(HttpStatus.OK)
  @ApiFinanceWrite({
    summary: 'Mở khiếu nại chênh lệch cước với ĐVVC',
    description: '`PENDING → DISPUTED`, ghi chú bắt buộc.',
    type: ShippingAdjustmentResponseDto,
    body: ShippingAdjustmentNoteDto,
  })
  async disputeShippingAdjustment(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() body: ShippingAdjustmentNoteDto,
    @CurrentUser() user: AuthContext,
  ): Promise<ShippingAdjustmentRow> {
    return this.service.disputeShippingAdjustment(id, body.note, user.id);
  }

  @Post('shipping-adjustments/:id/waiver')
  @HttpCode(HttpStatus.OK)
  @ApiFinanceWrite({
    summary: 'Miễn trừ chênh lệch cước',
    description: 'Không ai bị trừ tiền; lý do nằm trong `audit_logs`.',
    type: ShippingAdjustmentResponseDto,
    body: ShippingAdjustmentNoteDto,
  })
  async waiveShippingAdjustment(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() body: ShippingAdjustmentNoteDto,
    @CurrentUser() user: AuthContext,
  ): Promise<ShippingAdjustmentRow> {
    return this.service.waiveShippingAdjustment(id, body.note, user.id);
  }
}
