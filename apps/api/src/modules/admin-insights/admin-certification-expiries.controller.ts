import { Controller, Get, Inject, Query, UseGuards } from '@nestjs/common';
import { ApiQuery } from '@nestjs/swagger';

import { CurrentUser, type AuthContext } from '@/common/index.js';
import { CheckPolicies, PoliciesGuard } from '@/core/guards/index.js';

import {
  ApiAdminCertificationExpiries,
  ApiCertificationExpiryStats,
  ApiListCertificationExpiries,
} from './admin-insights.openapi.js';
import type { CertificationExpiryStats } from './admin-insights.response.js';
import { AdminInsightsService, type CertificationExpiryPage } from './admin-insights.service.js';
import { QueryCertificationExpiriesDto } from './dto/index.js';

/** "Giám sát chứng nhận hết hạn" (`plan/09-platform-admin.md` §3.7). */
@ApiAdminCertificationExpiries()
@UseGuards(PoliciesGuard)
/*
 * Compliance desk (DR-0043): `ComplianceDesk` is held by the compliance staff
 * and, through `manage all`, by the full platform admin — never by a gian hàng
 * member, so a type-level check on it is safe (DR-0018).
 */
@CheckPolicies((ability) => ability.can('manage', 'ComplianceDesk'))
@Controller({ path: 'admin/certification-expiries', version: '1' })
export class AdminCertificationExpiriesController {
  constructor(@Inject(AdminInsightsService) private readonly service: AdminInsightsService) {}

  @Get('stats')
  @ApiCertificationExpiryStats()
  async getStats(@CurrentUser() user: AuthContext): Promise<CertificationExpiryStats> {
    return this.service.getCertificationExpiryStats(user);
  }

  @Get()
  @ApiListCertificationExpiries()
  @ApiQuery({ type: QueryCertificationExpiriesDto })
  async list(
    @Query() query: QueryCertificationExpiriesDto,
    @CurrentUser() user: AuthContext,
  ): Promise<CertificationExpiryPage> {
    return this.service.listCertificationExpiries(query, user);
  }
}
