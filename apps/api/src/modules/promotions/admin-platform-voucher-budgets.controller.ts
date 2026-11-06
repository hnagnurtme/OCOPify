import {
  Body,
  Controller,
  HttpCode,
  HttpStatus,
  Inject,
  Param,
  Put,
  UseGuards,
} from '@nestjs/common';
import { ApiBody, ApiParam } from '@nestjs/swagger';

import { CurrentUser, type AuthContext } from '@/common/index.js';
import { CheckPolicies, PoliciesGuard } from '@/core/guards/index.js';

import {
  ParseMonthPipe,
  UpsertPlatformVoucherBudgetDto,
} from './dto/platform-voucher-budget.dto.js';
import {
  ApiAdminPlatformVouchers,
  ApiPutPlatformVoucherBudget,
} from './platform-vouchers.openapi.js';
import {
  PlatformVouchersService,
  type PlatformVoucherBudgetView,
} from './platform-vouchers.service.js';

/**
 * The platform-wide promotion budget, one row per month (plan/09 Q35). Its own
 * resource rather than a field of a voucher: DR-0042 found one total card on
 * the Figma page and no budget field on any voucher modal.
 *
 * Class-level `manage all`, like `AdminPlatformVouchersController`: a customer
 * or a vendor OWNER gets 403 before any service code runs.
 */
@ApiAdminPlatformVouchers()
@UseGuards(PoliciesGuard)
@CheckPolicies((ability) => ability.can('manage', 'all'))
@Controller({ path: 'admin/platform-voucher-budgets', version: '1' })
export class AdminPlatformVoucherBudgetsController {
  constructor(@Inject(PlatformVouchersService) private readonly service: PlatformVouchersService) {}

  @Put(':month')
  @HttpCode(HttpStatus.OK)
  @ApiPutPlatformVoucherBudget()
  @ApiParam({
    name: 'month',
    type: String,
    required: true,
    description: 'YYYY-MM, theo giờ Việt Nam',
    example: '2026-11',
  })
  @ApiBody({ type: UpsertPlatformVoucherBudgetDto })
  async upsert(
    @Param('month', ParseMonthPipe) month: string,
    @Body() dto: UpsertPlatformVoucherBudgetDto,
    @CurrentUser() user: AuthContext,
  ): Promise<PlatformVoucherBudgetView> {
    return this.service.setBudget(month, dto.amountMinor, user.id);
  }
}
