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
  Patch,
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
import { ResourceLocation } from '@/common/decorators/resource-location.decorator.js';
import { CurrentUser, type AuthContext } from '@/common/index.js';
import { CheckPolicies, PoliciesGuard } from '@/core/guards/index.js';

import {
  CreateVendorCertificationDto,
  QueryVendorCertificationsDto,
  UpdateVendorCertificationDto,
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
 * The cooperative's own certificates.
 *
 * `update Vendor`, i.e. `OWNER` and `ADMIN`: a legal file is not daily product
 * work, and submitting a renewal commits the organisation (plan/07 §3.3).
 */
@ApiTags('Vendor Certifications')
@ApiBearerAuth('access-token')
@UseGuards(PoliciesGuard)
@CheckPolicies((ability) => ability.can('update', 'Vendor'))
@Controller({ path: 'vendor/certifications', version: '1' })
export class VendorCertificationsController {
  constructor(
    @Inject(VendorCertificationsService) private readonly service: VendorCertificationsService,
  ) {}

  @Get()
  @ApiProblemResponses(...PROBLEMS)
  @ApiOperation({ summary: 'Gian hàng tra cứu hồ sơ chứng nhận của chính mình' })
  @ApiResponse({
    type: VendorCertificationPageResponseDto,
    status: 200,
    description: 'Danh sách hồ sơ chứng nhận',
  })
  @ApiQuery({ type: QueryVendorCertificationsDto })
  async listCertifications(
    @Query() query: QueryVendorCertificationsDto,
    @CurrentUser() user: AuthContext,
  ): Promise<VendorCertificationListResult> {
    return this.service.listOwn(query, user);
  }

  @Get(':id')
  @ApiProblemResponses(...PROBLEMS)
  @ApiOperation({ summary: 'Gian hàng xem một hồ sơ chứng nhận của chính mình' })
  @ApiResponse({
    type: VendorCertificationResponseDto,
    status: 200,
    description: 'Chi tiết hồ sơ chứng nhận',
  })
  @ApiParam({ name: 'id', type: String, required: true, format: 'uuid' })
  async getCertification(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthContext,
  ): Promise<VendorCertification> {
    return this.service.getOwn(id, user);
  }

  @Post()
  @HttpCode(HttpStatus.CREATED)
  @ResourceLocation({ path: '/api/v1/vendor/certifications' })
  @ApiProblemResponses(...PROBLEMS)
  @ApiOperation({
    summary: 'Gian hàng khai một hồ sơ chứng nhận mới',
    description: 'Hồ sơ mới luôn vào ở trạng thái bản nháp (DRAFT).',
  })
  @ApiResponse({
    type: VendorCertificationResponseDto,
    status: 201,
    description: 'Hồ sơ vừa tạo',
  })
  @ApiBody({ type: CreateVendorCertificationDto })
  async createCertification(
    @Body() dto: CreateVendorCertificationDto,
    @CurrentUser() user: AuthContext,
  ): Promise<VendorCertification> {
    return this.service.createOwn(dto, user);
  }

  @Patch(':id')
  @ApiProblemResponses(...PROBLEMS)
  @ApiOperation({
    summary: 'Gian hàng sửa hồ sơ chứng nhận',
    description: 'Chỉ sửa được khi hồ sơ ở trạng thái DRAFT hoặc REJECTED.',
  })
  @ApiResponse({
    type: VendorCertificationResponseDto,
    status: 200,
    description: 'Hồ sơ sau khi sửa',
  })
  @ApiBody({ type: UpdateVendorCertificationDto })
  @ApiParam({ name: 'id', type: String, required: true, format: 'uuid' })
  async updateCertification(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateVendorCertificationDto,
    @CurrentUser() user: AuthContext,
  ): Promise<VendorCertification> {
    return this.service.updateOwn(id, dto, user);
  }

  @Post(':id/submission')
  @HttpCode(HttpStatus.OK)
  @ApiProblemResponses(...PROBLEMS)
  @ApiOperation({ summary: 'Gian hàng nộp hồ sơ cho sàn thẩm định (DRAFT → PENDING)' })
  @ApiResponse({
    type: VendorCertificationResponseDto,
    status: 200,
    description: 'Hồ sơ đang chờ thẩm định',
  })
  @ApiParam({ name: 'id', type: String, required: true, format: 'uuid' })
  async submitCertification(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthContext,
  ): Promise<VendorCertification> {
    return this.service.submitOwn(id, user);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiProblemResponses(...PROBLEMS)
  @ApiOperation({ summary: 'Gian hàng xóa mềm một hồ sơ bản nháp' })
  @ApiResponse({ status: 204, description: 'Đã xóa' })
  @ApiParam({ name: 'id', type: String, required: true, format: 'uuid' })
  async deleteCertification(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthContext,
  ): Promise<void> {
    await this.service.deleteOwn(id, user);
  }
}
