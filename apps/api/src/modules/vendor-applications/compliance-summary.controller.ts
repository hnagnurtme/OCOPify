import { Controller, Get, Inject, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';

import { CheckPolicies, PoliciesGuard } from '@/core/guards/index.js';

import { ApiComplianceSummaryResponse } from './compliance-summary.openapi.js';
import { ComplianceSummaryService, type ComplianceSummary } from './compliance-summary.service.js';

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
export class ComplianceSummaryController {
  constructor(
    @Inject(ComplianceSummaryService) private readonly summaryService: ComplianceSummaryService,
  ) {}

  @Get('summary')
  @ApiOperation({ summary: 'Bàn Kiểm duyệt đọc trang Tổng quan' })
  @ApiComplianceSummaryResponse()
  getSummary(): Promise<ComplianceSummary> {
    return this.summaryService.getSummary();
  }
}
