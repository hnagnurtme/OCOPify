import { Controller, Get, Inject, Query, UseGuards } from '@nestjs/common';
import { ApiQuery } from '@nestjs/swagger';

import { CheckPolicies, PoliciesGuard } from '@/core/guards/index.js';

import {
  ApiEscrowFlow,
  ApiFinanceDesk,
  ApiFinanceSummary,
  ApiListEscrow,
  ApiListFinanceRefunds,
} from './admin-finance.openapi.js';
import type { EscrowFlow, FinanceSummary } from './admin-finance.response.js';
import {
  AdminFinanceService,
  type EscrowPage,
  type FinanceRefundPage,
} from './admin-finance.service.js';
import {
  QueryEscrowFlowDto,
  QueryEscrowListDto,
  QueryFinanceRefundsDto,
  QueryFinanceSummaryDto,
} from './dto/index.js';

/**
 * Kế toán Sàn (`plan/10-platform-staff-roles.md` §2.2, DR-0045). Read-only.
 *
 * `FinanceDesk` is a subject no vendor or customer holds, so asking it at the
 * type level is safe (DR-0043 "Vì sao" 1); `Payout` would let every OWNER in.
 * The general admin passes through `manage all`.
 */
@ApiFinanceDesk()
@UseGuards(PoliciesGuard)
@CheckPolicies((ability) => ability.can('manage', 'FinanceDesk'))
@Controller({ path: 'finance', version: '1' })
export class FinanceDeskController {
  constructor(@Inject(AdminFinanceService) private readonly service: AdminFinanceService) {}

  @Get('summary')
  @ApiFinanceSummary()
  @ApiQuery({ type: QueryFinanceSummaryDto })
  async getSummary(@Query() query: QueryFinanceSummaryDto): Promise<FinanceSummary> {
    return this.service.getSummary(query);
  }

  @Get('escrow-flow')
  @ApiEscrowFlow()
  @ApiQuery({ type: QueryEscrowFlowDto })
  async getEscrowFlow(@Query() query: QueryEscrowFlowDto): Promise<EscrowFlow> {
    return this.service.getEscrowFlow(query);
  }

  @Get('escrow')
  @ApiListEscrow()
  @ApiQuery({ type: QueryEscrowListDto })
  async listEscrow(@Query() query: QueryEscrowListDto): Promise<EscrowPage> {
    return this.service.listEscrow(query);
  }

  @Get('refunds')
  @ApiListFinanceRefunds()
  @ApiQuery({ type: QueryFinanceRefundsDto })
  async listRefunds(@Query() query: QueryFinanceRefundsDto): Promise<FinanceRefundPage> {
    return this.service.listRefunds(query);
  }
}
