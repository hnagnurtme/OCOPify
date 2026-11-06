import {
  Body,
  Controller,
  Delete,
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
import {
  ApiBearerAuth,
  ApiBody,
  ApiOperation,
  ApiParam,
  ApiQuery,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';

import { ApiProblemResponses } from '@/common/decorators/api-problem.decorator.js';
import { CurrentUser, type AuthContext } from '@/common/index.js';
import { CheckPolicies, PoliciesGuard } from '@/core/guards/index.js';

import {
  QueryAdminVendorCertificationsDto,
  RejectVendorCertificationDto,
} from './dto/vendor-certification.dto.js';
import { type VendorCertification } from './vendor-certifications.mapper.js';
import {
  VendorCertificationPageResponseDto,
  VendorCertificationResponseDto,
} from './vendor-certifications.response.js';
import {
  VendorCertificationsService,
  type VendorCertificationListResult,
} from './vendor-certifications.service.js';

const PROBLEMS = [
  HttpStatus.BAD_REQUEST,
  HttpStatus.UNAUTHORIZED,
  HttpStatus.FORBIDDEN,
  HttpStatus.NOT_FOUND,
  HttpStatus.CONFLICT,
  HttpStatus.UNPROCESSABLE_ENTITY,
  HttpStatus.TOO_MANY_REQUESTS,
  HttpStatus.INTERNAL_SERVER_ERROR,
] as const;

/**
 * The platform's review queue for cooperative certificates.
 *
 * A new file rather than three more handlers on `AdminVendorsController`: that
 * controller belongs to the `contract` lane (`docs/ai/00-orchestration.md` §2).
 *
 * `manage ComplianceDesk`, held only by the compliance desk and the full
 * platform admin (DR-0043) — asking about `Vendor` instead would admit every
 * chairperson, because CASL drops the `{ id }` condition when a check names
 * only a type (DR-0018).
 */
@ApiTags('Admin Vendor Certifications')
@ApiBearerAuth('access-token')
@UseGuards(PoliciesGuard)
@CheckPolicies((ability) => ability.can('manage', 'ComplianceDesk'))
@Controller({ path: 'admin/vendor-certifications', version: '1' })
export class AdminVendorCertificationsController {
  constructor(
    @Inject(VendorCertificationsService) private readonly service: VendorCertificationsService,
  ) {}

  @Get()
  @ApiProblemResponses(...PROBLEMS)
  @ApiOperation({
    summary: 'Sàn tra cứu hàng chờ thẩm định chứng nhận',
    description: 'Không truyền `status` thì mặc định trả hồ sơ đang chờ (PENDING).',
  })
  @ApiResponse({
    type: VendorCertificationPageResponseDto,
    status: 200,
    description: 'Danh sách hồ sơ chứng nhận của mọi gian hàng',
  })
  @ApiQuery({ type: QueryAdminVendorCertificationsDto })
  async listCertifications(
    @Query() query: QueryAdminVendorCertificationsDto,
  ): Promise<VendorCertificationListResult> {
    return this.service.listForAdmin(query);
  }

  @Post(':id/verification')
  @HttpCode(HttpStatus.OK)
  @ApiProblemResponses(...PROBLEMS)
  @ApiOperation({
    summary: 'Sàn duyệt một hồ sơ chứng nhận',
    description:
      'Hạ `is_current` của bản cũ cùng loại rồi nâng bản mới, trong cùng một transaction.',
  })
  @ApiResponse({
    type: VendorCertificationResponseDto,
    status: 200,
    description: 'Hồ sơ đã duyệt',
  })
  @ApiParam({ name: 'id', type: String, required: true, format: 'uuid' })
  async verifyCertification(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthContext,
  ): Promise<VendorCertification> {
    return this.service.verifyForAdmin(id, user);
  }

  @Delete(':id/verification')
  @HttpCode(HttpStatus.OK)
  @ApiProblemResponses(...PROBLEMS)
  @ApiOperation({
    summary: 'Sàn trả lại hoặc thu hồi một hồ sơ chứng nhận',
    description:
      'Hồ sơ đang chờ chuyển sang REJECTED; hồ sơ đã duyệt chuyển sang REVOKED và rời mặt tiền ngay. Lý do đi kèm để gian hàng biết phải sửa gì.',
  })
  @ApiResponse({
    type: VendorCertificationResponseDto,
    status: 200,
    description: 'Hồ sơ sau khi trả lại hoặc thu hồi',
  })
  @ApiBody({ type: RejectVendorCertificationDto })
  @ApiParam({ name: 'id', type: String, required: true, format: 'uuid' })
  async revokeCertification(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: RejectVendorCertificationDto,
    @CurrentUser() user: AuthContext,
  ): Promise<VendorCertification> {
    return this.service.revokeForAdmin(id, dto.rejectionReason, user);
  }
}
