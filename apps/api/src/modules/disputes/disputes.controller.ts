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

import {
  ApiDecideDisputeCase,
  ApiDisputeDesk,
  ApiDisputeSummary,
  ApiListDisputeCases,
} from './disputes.openapi.js';
import type { DisputeCase, DisputeSummary } from './disputes.response.js';
import { DisputesService, type DisputeCasePage } from './disputes.service.js';
import { DisputeDecisionDto, QueryDisputeCasesDto } from './dto/index.js';

/**
 * Cán bộ Phân xử (`plan/10-platform-staff-roles.md` §2.3, DR-0046).
 *
 * `DisputeDesk` is held only by the dispute desk and by the general admin
 * through `manage all` (DR-0043): no shop OWNER answers yes at type level,
 * unlike `Order` or `Payout` (DR-0018 trap).
 *
 * The older `logistics/refunds/:id/resolve` stays for the shipper simulator.
 */
@ApiDisputeDesk()
@UseGuards(PoliciesGuard)
@CheckPolicies((ability) => ability.can('manage', 'DisputeDesk'))
@Controller({ path: 'disputes', version: '1' })
export class DisputesController {
  constructor(@Inject(DisputesService) private readonly service: DisputesService) {}

  @Get('summary')
  @ApiDisputeSummary()
  async getSummary(@CurrentUser() user: AuthContext): Promise<DisputeSummary> {
    return this.service.getSummary(user);
  }

  @Get('cases')
  @ApiListDisputeCases()
  @ApiQuery({ type: QueryDisputeCasesDto })
  async listCases(
    @Query() query: QueryDisputeCasesDto,
    @CurrentUser() user: AuthContext,
  ): Promise<DisputeCasePage> {
    return this.service.listCases(query, user);
  }

  @Post('cases/:id/decision')
  @HttpCode(HttpStatus.OK)
  @ApiDecideDisputeCase()
  async decide(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() body: DisputeDecisionDto,
    @CurrentUser() user: AuthContext,
  ): Promise<DisputeCase> {
    return this.service.decide(id, body, user);
  }
}
