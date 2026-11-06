import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Inject,
  Post,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiBody, ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';

import { ApiProblemResponses } from '@/common/decorators/api-problem.decorator.js';
import { CurrentUser, type AuthContext } from '@/common/index.js';
import { CheckPolicies, PoliciesGuard } from '@/core/guards/index.js';

import { RequestBankChangeDto, VerifyBankChangeDto } from './dto/vendor-bank-account.dto.js';
import type { BankAccountView, PendingChangeView } from './vendor-bank-account.mapper.js';
import {
  PendingChangeViewResponseDto,
  VendorBankAccountActiveResponseDto,
  VendorBankAccountStateResponseDto,
} from './vendor-bank-account.response.js';
import {
  VendorBankAccountService,
  type VendorBankAccountState,
} from './vendor-bank-account.service.js';

const PROBLEMS = [
  HttpStatus.BAD_REQUEST,
  HttpStatus.UNAUTHORIZED,
  HttpStatus.FORBIDDEN,
  HttpStatus.CONFLICT,
  HttpStatus.UNPROCESSABLE_ENTITY,
  HttpStatus.TOO_MANY_REQUESTS,
  HttpStatus.INTERNAL_SERVER_ERROR,
] as const;

/**
 * The shop's payout account and the OTP-confirmed change of it (DR-0053).
 *
 * Reading is `read Vendor`, so an ADMIN or STAFF member sees the masked
 * account; the four writes are `manage Payout`, which is OWNER only — not
 * `update Vendor`, which would hand the destination of the money to ADMIN too.
 * There is one `change-request` per shop at a time, so no id is on the path.
 */
@ApiTags('Vendor Bank Account')
@ApiBearerAuth('access-token')
@UseGuards(PoliciesGuard)
@Controller({ path: 'vendor/bank-account', version: '1' })
export class VendorBankAccountController {
  constructor(
    @Inject(VendorBankAccountService) private readonly service: VendorBankAccountService,
  ) {}

  @Get()
  @CheckPolicies((ability) => ability.can('read', 'Vendor'))
  @ApiProblemResponses(...PROBLEMS)
  @ApiOperation({
    summary: 'Gian hàng xem tài khoản nhận tiền hiện tại và yêu cầu đổi đang chờ',
    description: 'Số tài khoản luôn bị che, chỉ còn 4 số cuối.',
  })
  @ApiResponse({
    type: VendorBankAccountStateResponseDto,
    status: 200,
    description: 'Tài khoản đang dùng và yêu cầu đang chờ (nếu có)',
  })
  async getBankAccount(@CurrentUser() user: AuthContext): Promise<VendorBankAccountState> {
    return this.service.getBankAccount(user);
  }

  @Post('change-request')
  @CheckPolicies((ability) => ability.can('manage', 'Payout'))
  @ApiProblemResponses(...PROBLEMS)
  @ApiOperation({
    summary: 'Chủ gian hàng yêu cầu đổi tài khoản nhận tiền',
    description:
      'Tạo yêu cầu chờ OTP (hiệu lực 15 phút) và gửi mã 6 số tới email của người thao tác. Tài khoản hiện tại vẫn được dùng cho đến khi xác thực. 409 nếu đã có yêu cầu đang chờ; 422 nếu tên chủ tài khoản không khớp pháp nhân/người đại diện.',
  })
  @ApiBody({ type: RequestBankChangeDto })
  @ApiResponse({
    type: PendingChangeViewResponseDto,
    status: 201,
    description: 'Yêu cầu đang chờ xác thực OTP',
  })
  async requestChange(
    @Body() dto: RequestBankChangeDto,
    @CurrentUser() user: AuthContext,
  ): Promise<PendingChangeView> {
    return this.service.requestChange(dto, user);
  }

  @Post('change-request/otp')
  @HttpCode(HttpStatus.OK)
  @CheckPolicies((ability) => ability.can('manage', 'Payout'))
  @ApiProblemResponses(...PROBLEMS)
  @ApiOperation({
    summary: 'Chủ gian hàng gửi lại mã OTP đổi tài khoản',
    description:
      'Cách nhau 60 giây (429, `secondsRemaining`); tối đa 5 lần gửi cho một yêu cầu (409).',
  })
  @ApiResponse({
    type: PendingChangeViewResponseDto,
    status: 200,
    description: 'Yêu cầu sau khi gửi lại mã',
  })
  async resendOtp(@CurrentUser() user: AuthContext): Promise<PendingChangeView> {
    return this.service.resendOtp(user);
  }

  @Post('change-request/verification')
  @HttpCode(HttpStatus.OK)
  @CheckPolicies((ability) => ability.can('manage', 'Payout'))
  @ApiProblemResponses(...PROBLEMS)
  @ApiOperation({
    summary: 'Chủ gian hàng xác thực OTP để đổi tài khoản nhận tiền',
    description:
      'Mã đúng thì tài khoản mới có hiệu lực ngay và tài khoản cũ chuyển sang SUPERSEDED. Mã sai hoặc hết hạn trả 400; sai quá 5 lần thì mã bị huỷ.',
  })
  @ApiBody({ type: VerifyBankChangeDto })
  @ApiResponse({
    type: VendorBankAccountActiveResponseDto,
    status: 200,
    description: 'Tài khoản đang dùng sau khi đổi',
  })
  async verify(
    @Body() dto: VerifyBankChangeDto,
    @CurrentUser() user: AuthContext,
  ): Promise<{ active: BankAccountView }> {
    return this.service.verifyChange(dto.otp, user);
  }

  @Delete('change-request')
  @HttpCode(HttpStatus.NO_CONTENT)
  @CheckPolicies((ability) => ability.can('manage', 'Payout'))
  @ApiProblemResponses(...PROBLEMS)
  @ApiOperation({
    summary: 'Chủ gian hàng hủy yêu cầu đổi tài khoản đang chờ',
    description: 'Vô hiệu mã đã gửi. Không có yêu cầu đang chờ thì vẫn trả 204.',
  })
  @ApiResponse({ status: 204, description: 'Đã hủy (hoặc không có gì để hủy)' })
  async cancel(@CurrentUser() user: AuthContext): Promise<void> {
    await this.service.cancelChange(user);
  }
}
