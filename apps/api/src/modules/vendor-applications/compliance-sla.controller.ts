import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Inject,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiBody, ApiOperation, ApiParam, ApiQuery, ApiTags } from '@nestjs/swagger';

import { CurrentUser, type AuthContext } from '@/common/index.js';
import { CheckPolicies, PoliciesGuard } from '@/core/guards/index.js';

import {
  ApiComplianceReviewersResponse,
  ApiEscalationResponse,
  ApiSlaBacklogResponse,
  ApiSlaStatsResponse,
  ApiTriageResponse,
} from './compliance-sla.openapi.js';
import type { ComplianceReviewerRow } from './compliance-sla.repository.js';
import {
  ComplianceSlaService,
  type EscalationResult,
  type SlaBacklogItem,
  type SlaBacklogPage,
  type SlaBacklogStats,
} from './compliance-sla.service.js';
import {
  EscalateApplicationsDto,
  QuerySlaBacklogDto,
  TriageApplicationDto,
} from './dto/compliance-sla.dto.js';

@ApiTags('compliance')
@ApiBearerAuth()
@UseGuards(PoliciesGuard)
/*
 * Compliance desk (DR-0043, DR-0044): `ComplianceDesk` is held by the
 * compliance staff and, through `manage all`, by the full platform admin —
 * never by a gian hàng member, so a type-level check on it is safe (DR-0018).
 */
@CheckPolicies((ability) => ability.can('manage', 'ComplianceDesk'))
@Controller({ path: 'compliance', version: '1' })
export class ComplianceSlaController {
  constructor(@Inject(ComplianceSlaService) private readonly slaService: ComplianceSlaService) {}

  @Get('sla-backlog')
  @ApiOperation({ summary: 'Bàn Kiểm duyệt đọc hồ sơ quá hạn SLA 24 giờ' })
  @ApiQuery({ type: QuerySlaBacklogDto })
  @ApiSlaBacklogResponse()
  getBacklog(@Query() query: QuerySlaBacklogDto): Promise<SlaBacklogPage> {
    return this.slaService.getBacklog(query);
  }

  @Get('sla-backlog/stats')
  @ApiOperation({ summary: 'Bàn Kiểm duyệt đọc bốn con số của màn SLA' })
  @ApiSlaStatsResponse()
  getStats(): Promise<SlaBacklogStats> {
    return this.slaService.getStats();
  }

  @Get('reviewers')
  @ApiOperation({ summary: 'Danh sách chuyên viên nhận được hồ sơ' })
  @ApiComplianceReviewersResponse()
  listReviewers(): Promise<ComplianceReviewerRow[]> {
    return this.slaService.listReviewers();
  }

  /*
   * A batch action, not a resource: `200` with what happened to each id, the
   * same shape whether the reviewer picked one hồ sơ or a page of them.
   */
  @Post('applications/escalation')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Leo thang nhiều hồ sơ lên Quản trị tổng (Q48)' })
  @ApiBody({ type: EscalateApplicationsDto })
  @ApiEscalationResponse()
  escalate(
    @Body() dto: EscalateApplicationsDto,
    @CurrentUser() user: AuthContext,
  ): Promise<EscalationResult> {
    return this.slaService.escalate(dto.applicationIds, user.id);
  }

  @Patch('applications/:id/triage')
  @ApiParam({ name: 'id', type: String, required: true, format: 'uuid' })
  @ApiOperation({ summary: 'Phân công chuyên viên, mức độ, tạm giữ của một hồ sơ' })
  @ApiBody({ type: TriageApplicationDto })
  @ApiTriageResponse()
  triage(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: TriageApplicationDto,
    @CurrentUser() user: AuthContext,
  ): Promise<SlaBacklogItem> {
    return this.slaService.triage(id, dto, user.id);
  }
}
