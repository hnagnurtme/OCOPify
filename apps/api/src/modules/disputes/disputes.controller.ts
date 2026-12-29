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
  ApiAssessRto,
  ApiDecideDisputeCase,
  ApiDisputeDesk,
  ApiDisputeSummary,
  ApiGetDisputeCase,
  ApiGetRtoAssessment,
  ApiListDisputeCases,
  ApiListRtoAssessments,
} from './disputes.openapi.js';
import type { DisputeCase, DisputeSummary, RtoAssessmentView } from './disputes.response.js';
import { DisputesService, type DisputeCasePage } from './disputes.service.js';
import {
  DisputeDecisionDto,
  QueryDisputeCasesDto,
  QueryRtoAssessmentsDto,
  RtoAssessmentDecisionDto,
} from './dto/index.js';
import { RtoAssessmentsService, type RtoAssessmentPage } from './rto-assessments.service.js';

/**
 * Cán bộ Phân xử (`plan/10-platform-staff-roles.md` §2.3, DR-0046).
 *
 * `DisputeDesk` is held only by the dispute desk and by the general admin
 * through `manage all` (DR-0043): no shop OWNER answers yes at type level,
 * unlike `Order` or `Payout` (DR-0018 trap).
 *
 * The older `logistics/refunds/:id/resolve` stays for the shipper simulator,
 * but refuses a refund whose dispute is still waiting here.
 */
@ApiDisputeDesk()
@UseGuards(PoliciesGuard)
@CheckPolicies((ability) => ability.can('manage', 'DisputeDesk'))
@Controller({ path: 'disputes', version: '1' })
export class DisputesController {
  constructor(
    @Inject(DisputesService) private readonly service: DisputesService,
    @Inject(RtoAssessmentsService) private readonly rto: RtoAssessmentsService,
  ) {}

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

  @Get('cases/:id')
  @ApiGetDisputeCase()
  async getCase(
    @Param('id', new ParseUUIDPipe()) id: string,
    @CurrentUser() user: AuthContext,
  ): Promise<DisputeCase> {
    return this.service.getCase(id, user);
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

  @Get('returns')
  @ApiListRtoAssessments()
  @ApiQuery({ type: QueryRtoAssessmentsDto })
  async listReturns(
    @Query() query: QueryRtoAssessmentsDto,
    @CurrentUser() user: AuthContext,
  ): Promise<RtoAssessmentPage> {
    return this.rto.list(query, user);
  }

  @Get('returns/:id')
  @ApiGetRtoAssessment()
  async getReturn(
    @Param('id', new ParseUUIDPipe()) id: string,
    @CurrentUser() user: AuthContext,
  ): Promise<RtoAssessmentView> {
    return this.rto.get(id, user);
  }

  @Post('returns/:id/assessment')
  @HttpCode(HttpStatus.OK)
  @ApiAssessRto()
  async assessReturn(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() body: RtoAssessmentDecisionDto,
    @CurrentUser() user: AuthContext,
  ): Promise<RtoAssessmentView> {
    return this.rto.assess(id, body, user);
  }
}
