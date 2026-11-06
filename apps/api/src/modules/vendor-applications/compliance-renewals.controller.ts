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
import { ApiBearerAuth, ApiBody, ApiOperation, ApiParam, ApiQuery, ApiTags } from '@nestjs/swagger';

import { CurrentUser, type AuthContext } from '@/common/index.js';
import { CheckPolicies, PoliciesGuard } from '@/core/guards/index.js';

import { ApiRenewalDetailResponse, ApiRenewalListResponse } from './compliance-renewals.openapi.js';
import {
  ComplianceRenewalsService,
  type RenewalDetail,
  type RenewalPage,
} from './compliance-renewals.service.js';
import { QueryRenewalsDto, RenewalDecisionDto } from './dto/compliance-renewals.dto.js';

@ApiTags('compliance')
@ApiBearerAuth()
@UseGuards(PoliciesGuard)
/*
 * Compliance desk (DR-0043, DR-0044): `ComplianceDesk` is held by the
 * compliance staff and, through `manage all`, by the full platform admin —
 * never by a gian hàng member, so a type-level check on it is safe (DR-0018).
 */
@CheckPolicies((ability) => ability.can('manage', 'ComplianceDesk'))
@Controller({ path: 'compliance/renewals', version: '1' })
export class ComplianceRenewalsController {
  constructor(
    @Inject(ComplianceRenewalsService) private readonly renewals: ComplianceRenewalsService,
  ) {}

  @Get()
  @ApiOperation({ summary: 'Bàn Kiểm duyệt đọc hàng chờ chứng nhận OCOP (gia hạn và khai mới)' })
  @ApiQuery({ type: QueryRenewalsDto })
  @ApiRenewalListResponse()
  list(@Query() query: QueryRenewalsDto): Promise<RenewalPage> {
    return this.renewals.listRenewals(query);
  }

  @Get(':id')
  @ApiParam({ name: 'id', type: String, required: true, format: 'uuid' })
  @ApiOperation({
    summary: 'Chứng nhận cũ (nếu có), bản gia hạn hoặc khai mới và sản phẩm bị ảnh hưởng',
  })
  @ApiRenewalDetailResponse('Đối chiếu bản cũ và bản gia hạn')
  get(@Param('id', ParseUUIDPipe) id: string): Promise<RenewalDetail> {
    return this.renewals.getRenewal(id);
  }

  @Post(':id/info-request')
  @ApiParam({ name: 'id', type: String, required: true, format: 'uuid' })
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Yêu cầu gian hàng bổ sung hồ sơ gia hạn (NEED_INFO)' })
  @ApiBody({ type: RenewalDecisionDto })
  @ApiRenewalDetailResponse('Hồ sơ gia hạn sau khi chuyển NEED_INFO')
  requestInfo(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: RenewalDecisionDto,
    @CurrentUser() user: AuthContext,
  ): Promise<RenewalDetail> {
    return this.renewals.requestInfo(id, dto.note, user.id);
  }

  @Post(':id/rejection')
  @ApiParam({ name: 'id', type: String, required: true, format: 'uuid' })
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Từ chối hồ sơ gia hạn chứng nhận' })
  @ApiBody({ type: RenewalDecisionDto })
  @ApiRenewalDetailResponse('Hồ sơ gia hạn sau khi bị từ chối')
  reject(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: RenewalDecisionDto,
    @CurrentUser() user: AuthContext,
  ): Promise<RenewalDetail> {
    return this.renewals.reject(id, dto.note, user.id);
  }
}
