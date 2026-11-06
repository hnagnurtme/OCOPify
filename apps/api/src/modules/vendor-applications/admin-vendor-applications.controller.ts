import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Inject,
  Param,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiBody, ApiOperation, ApiQuery, ApiTags } from '@nestjs/swagger';

import { CurrentUser, type AuthContext } from '@/common/index.js';
import type { Vendor, VendorApplicationEvent } from '@/core/database/schema/index.js';
import { CheckPolicies, PoliciesGuard } from '@/core/guards/index.js';

import {
  NeedInfoVendorApplicationDto,
  QueryVendorApplicationsDto,
  RejectVendorApplicationDto,
} from './dto/index.js';
import { VendorApplicationReviewService } from './vendor-application-review.service.js';
import type { MappedApplication } from './vendor-application.mapper.js';
import {
  ApiApplicationAcceptResponse,
  ApiApplicationDetailResponse,
  ApiApplicationListResponse,
  ApiApplicationQueueStatsResponse,
  ApiApplicationResponse,
} from './vendor-applications.openapi.js';
import type { AdminQueueStats } from './vendor-applications.repository.js';

interface AdminApplicationDetailsResponse extends MappedApplication {
  events: VendorApplicationEvent[];
}

interface AdminAcceptApplicationResponse {
  application: MappedApplication;
  vendor: Vendor;
}

interface AdminListApplicationsResponse {
  items: MappedApplication[];
  meta: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
}

@ApiTags('admin/vendor-applications')
@ApiBearerAuth()
@UseGuards(PoliciesGuard)
/*
 * Compliance desk (DR-0043): `ComplianceDesk` is held by the compliance staff
 * and, through `manage all`, by the full platform admin — never by a gian hàng
 * member, so a type-level check on it is safe (DR-0018).
 */
@CheckPolicies((ability) => ability.can('manage', 'ComplianceDesk'))
@Controller({ path: 'admin/vendor-applications', version: '1' })
export class AdminVendorApplicationsController {
  constructor(
    @Inject(VendorApplicationReviewService)
    private readonly reviewService: VendorApplicationReviewService,
  ) {}

  @Get()
  @ApiOperation({ summary: 'Admin tìm kiếm và lọc danh sách hồ sơ đăng ký vendor' })
  @ApiQuery({ type: QueryVendorApplicationsDto })
  @ApiApplicationListResponse('Danh sách hồ sơ, phân trang')
  listApplications(
    @Query() query: QueryVendorApplicationsDto,
  ): Promise<AdminListApplicationsResponse> {
    return this.reviewService.listApplications(query);
  }

  /*
   * Declared before `:id`, or the parameter route swallows the literal and
   * `/stats` arrives as a hồ sơ id that does not exist.
   */
  @Get('stats')
  @ApiOperation({ summary: 'Admin đọc số hồ sơ chờ thẩm định, quá hạn và đã xử lý hôm nay' })
  @ApiApplicationQueueStatsResponse('Ba con số của hàng đợi thẩm định')
  getQueueStats(): Promise<AdminQueueStats> {
    return this.reviewService.getQueueStats();
  }

  @Get(':id')
  @ApiOperation({ summary: 'Admin xem chi tiết hồ sơ (kèm CCCD gốc và signed URLs)' })
  @ApiApplicationDetailResponse('Chi tiết hồ sơ kèm lịch sử xử lý')
  getApplicationDetails(@Param('id') id: string): Promise<AdminApplicationDetailsResponse> {
    return this.reviewService.getApplicationDetails(id);
  }

  @Post(':id/request-info')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Admin yêu cầu ứng viên bổ sung thông tin hoặc chứng từ' })
  @ApiApplicationResponse('Hồ sơ đã chuyển sang NEED_INFO')
  @ApiBody({ type: NeedInfoVendorApplicationDto })
  requestInfo(
    @Param('id') id: string,
    @CurrentUser() admin: AuthContext,
    @Body() dto: NeedInfoVendorApplicationDto,
  ): Promise<MappedApplication> {
    return this.reviewService.requestInfo(id, admin.id, dto);
  }

  @Post(':id/reject')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Admin từ chối hồ sơ kèm lý do' })
  @ApiApplicationResponse('Hồ sơ đã bị từ chối')
  @ApiBody({ type: RejectVendorApplicationDto })
  rejectApplication(
    @Param('id') id: string,
    @CurrentUser() admin: AuthContext,
    @Body() dto: RejectVendorApplicationDto,
  ): Promise<MappedApplication> {
    return this.reviewService.rejectApplication(id, admin.id, dto);
  }

  @Post(':id/accept')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Admin phê duyệt hồ sơ và kích hoạt Vendor + Owner ReBAC' })
  @ApiApplicationAcceptResponse('Hồ sơ đã duyệt và gian hàng đã được tạo')
  acceptApplication(
    @Param('id') id: string,
    @CurrentUser() admin: AuthContext,
  ): Promise<AdminAcceptApplicationResponse> {
    return this.reviewService.acceptApplication(id, admin.id);
  }
}
