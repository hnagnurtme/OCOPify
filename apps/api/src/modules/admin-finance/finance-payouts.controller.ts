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
  CancelPayoutBatchDto,
  CreatePayoutBatchDto,
  PayoutApprovalDto,
  QueryPayoutBatchesDto,
} from './dto/index.js';
import {
  FinanceFileResponseDto,
  PayoutBatchDetailResponseDto,
  PayoutBatchPageResponseDto,
  PayoutStatementResponseDto,
  type FinanceFile,
  type PayoutBatchDetail,
  type PayoutStatement,
} from './finance-payouts.response.js';
import { FinancePayoutsService, type PayoutBatchPage } from './finance-payouts.service.js';

/**
 * Kế toán Sàn — "Đối soát & Chi trả" (step 4c of `plan/10`, DR-0045 §7).
 * `FinanceDesk` at class level, like every finance controller.
 */
@ApiFinanceDesk()
@UseGuards(PoliciesGuard)
@CheckPolicies((ability) => ability.can('manage', 'FinanceDesk'))
@Controller({ path: 'finance/payout-batches', version: '1' })
export class FinancePayoutsController {
  constructor(@Inject(FinancePayoutsService) private readonly service: FinancePayoutsService) {}

  @Get()
  @ApiQuery({ type: QueryPayoutBatchesDto })
  @ApiFinanceRead({
    summary: 'Danh sách kỳ chi trả',
    description:
      'Mới nhất trước theo ngày kết thúc kỳ; lọc `status`. Kèm số đã chi và số dòng còn mở.',
    type: PayoutBatchPageResponseDto,
  })
  async listBatches(@Query() query: QueryPayoutBatchesDto): Promise<PayoutBatchPage> {
    return this.service.listBatches(query);
  }

  @Post()
  @ApiFinanceWrite({
    summary: 'Lập kỳ chi trả từ các đơn con đủ điều kiện',
    description:
      'Gom mọi đơn con `DELIVERED` giao trong kỳ (ngày `Asia/Ho_Chi_Minh`, gồm hai đầu), đã qua 72 giờ tạm giữ, ký quỹ `HOLDING` (không phong tỏa), tiền đã về (trả trước có `paid_at`, COD đã thu và đối soát `SETTLED`), không còn hoàn tiền mở và chưa nằm trong kỳ nào. Mỗi gian hàng một dòng, tài khoản thụ hưởng chụp từ hồ sơ đăng ký đã duyệt (Q47). Đơn con được chuyển `payout_status = PROCESSING` để bộ giải ngân tự động bỏ qua. 409 khi không có đơn nào hoặc kỳ trùng ngày với một kỳ còn sống.',
    type: PayoutBatchDetailResponseDto,
    body: CreatePayoutBatchDto,
    status: 201,
  })
  async createBatch(
    @Body() body: CreatePayoutBatchDto,
    @CurrentUser() user: AuthContext,
  ): Promise<PayoutBatchDetail> {
    return this.service.createBatch(body, user.id);
  }

  @Get(':id')
  @ApiFinanceRead({
    summary: 'Chi tiết kỳ chi trả và các dòng theo gian hàng',
    description: 'Số tài khoản thụ hưởng được che, chỉ hiện đủ trong tệp xuất.',
    type: PayoutBatchDetailResponseDto,
  })
  async getBatch(@Param('id', new ParseUUIDPipe()) id: string): Promise<PayoutBatchDetail> {
    return this.service.getBatch(id);
  }

  @Post(':id/lock')
  @HttpCode(HttpStatus.OK)
  @ApiFinanceWrite({
    summary: 'Khoá số liệu kỳ chi trả',
    description:
      '`DRAFT → PENDING_APPROVAL`, ghi người và lúc khoá. Sau khi khoá mới duyệt chi được.',
    type: PayoutBatchDetailResponseDto,
  })
  async lockBatch(
    @Param('id', new ParseUUIDPipe()) id: string,
    @CurrentUser() user: AuthContext,
  ): Promise<PayoutBatchDetail> {
    return this.service.lockBatch(id, user.id);
  }

  @Post(':id/approval')
  @HttpCode(HttpStatus.OK)
  @ApiFinanceWrite({
    summary: 'Duyệt chi một hoặc nhiều dòng của kỳ',
    description:
      '`APPROVE` ("Xác nhận & Chuyển tiền"): mỗi dòng nhận mã lệnh chi, từng đơn con được giải phóng ký quỹ và ghi bút toán chi trả qua `FinancialLedgerService` (như bộ giải ngân tự động), `payout_status = PAID`. `HOLD`: tạm giữ dòng kèm ghi chú. Tất cả hoặc không: 409 khi một dòng đã đóng, thiếu tài khoản thụ hưởng, hoặc có đơn con bị phong tỏa sau khi lập kỳ.',
    type: PayoutBatchDetailResponseDto,
    body: PayoutApprovalDto,
  })
  async decide(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() body: PayoutApprovalDto,
    @CurrentUser() user: AuthContext,
  ): Promise<PayoutBatchDetail> {
    return this.service.decide(id, body, user.id);
  }

  @Post(':id/cancellation')
  @HttpCode(HttpStatus.OK)
  @ApiFinanceWrite({
    summary: 'Huỷ kỳ chi trả chưa chi dòng nào',
    description:
      'Xoá các dòng và sao kê của kỳ, trả đơn con về `payout_status = HOLDING` để kỳ sau gom lại. Ghi chú bắt buộc.',
    type: PayoutBatchDetailResponseDto,
    body: CancelPayoutBatchDto,
  })
  async cancelBatch(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() body: CancelPayoutBatchDto,
    @CurrentUser() user: AuthContext,
  ): Promise<PayoutBatchDetail> {
    return this.service.cancelBatch(id, body, user.id);
  }

  @Get(':id/export')
  @ApiFinanceRead({
    summary: 'Xuất Excel danh sách chi trả của kỳ',
    description:
      'Tệp `.xlsx` (base64 trong JSON) gồm đủ số tài khoản thụ hưởng, để nhập cổng ngân hàng.',
    type: FinanceFileResponseDto,
  })
  async exportBatch(@Param('id', new ParseUUIDPipe()) id: string): Promise<FinanceFile> {
    return this.service.exportBatch(id);
  }

  @Get(':id/items/:itemId/statement')
  @ApiFinanceRead({
    summary: 'Sao kê một dòng chi trả theo đơn con',
    description: 'Giá trị hàng, tỷ lệ phí thật của từng đơn con (Q56), phí và thực nhận.',
    type: PayoutStatementResponseDto,
  })
  async getStatement(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Param('itemId', new ParseUUIDPipe()) itemId: string,
  ): Promise<PayoutStatement> {
    return this.service.getStatement(id, itemId);
  }

  @Get(':id/items/:itemId/statement/export')
  @ApiFinanceRead({
    summary: 'Xuất Excel sao kê một dòng chi trả',
    description: 'Tệp `.xlsx` (base64 trong JSON). Bản PDF chưa có.',
    type: FinanceFileResponseDto,
  })
  async exportStatement(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Param('itemId', new ParseUUIDPipe()) itemId: string,
  ): Promise<FinanceFile> {
    return this.service.exportStatement(id, itemId);
  }
}
