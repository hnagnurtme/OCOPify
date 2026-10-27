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
  UseGuards,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiBody,
  ApiOperation,
  ApiParam,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';

import { ApiProblemResponses } from '@/common/decorators/api-problem.decorator.js';
import { ResourceLocation } from '@/common/decorators/resource-location.decorator.js';
import { CurrentUser, type AuthContext } from '@/common/index.js';
import { CheckPolicies, PoliciesGuard } from '@/core/guards/index.js';

import { ConfirmVendorMediaUploadDto, CreateVendorMediaUploadDto } from './dto/vendor-media.dto.js';
import { VendorMediaAccessError } from './errors/media.errors.js';
import { type MediaAssetResponse } from './media.mapper.js';
import {
  MediaAssetResponseResponseDto,
  PresignedUploadResponseResponseDto,
} from './media.response.js';
import { type PresignedUploadResponse } from './media.service.js';
import { VendorMediaService } from './vendor-media.service.js';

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
 * Three operations, the same three `AdminMediaController` has, opened to a
 * cooperative for its own files (plan/07 §2.2).
 *
 * Guarded by `can('read', 'Vendor')`, which every ACTIVE member holds:
 * uploading a product photo or a certificate scan is daily work, not a
 * chairperson's prerogative. What a member may then *do* with the asset is
 * guarded where it is linked — `PATCH vendor/profile` for branding,
 * `POST vendor/certifications` for documents — both of which ask for
 * `update Vendor`.
 */
@ApiTags('Vendor Media')
@ApiBearerAuth('access-token')
@UseGuards(PoliciesGuard)
@CheckPolicies((ability) => ability.can('read', 'Vendor'))
@Controller({ path: 'vendor/media', version: '1' })
export class VendorMediaController {
  constructor(@Inject(VendorMediaService) private readonly service: VendorMediaService) {}

  @Post('uploads')
  @HttpCode(HttpStatus.CREATED)
  @ResourceLocation({ path: '/api/v1/vendor/media', nestedProperty: 'asset' })
  @ApiProblemResponses(...PROBLEMS)
  @ApiOperation({
    summary: 'Gian hàng xin URL tải tệp lên',
    description:
      'Client gửi `purpose`; máy chủ suy ra bucket, visibility và trạng thái. Giới hạn 10MB và bốn định dạng theo DR-0001.',
  })
  @ApiResponse({
    type: PresignedUploadResponseResponseDto,
    status: 201,
    description: 'URL tải lên',
  })
  @ApiBody({ type: CreateVendorMediaUploadDto })
  async createUpload(
    @CurrentUser() user: AuthContext,
    @Body() dto: CreateVendorMediaUploadDto,
  ): Promise<PresignedUploadResponse> {
    return this.service.createUpload(requireVendor(user), user, dto);
  }

  @Post(':id/confirmation')
  @HttpCode(HttpStatus.OK)
  @ApiProblemResponses(...PROBLEMS)
  @ApiOperation({ summary: 'Gian hàng xác nhận tệp đã tải lên xong' })
  @ApiResponse({
    type: MediaAssetResponseResponseDto,
    status: 200,
    description: 'Asset sau xác nhận',
  })
  @ApiBody({ type: ConfirmVendorMediaUploadDto })
  @ApiParam({ name: 'id', type: String, required: true, format: 'uuid' })
  async confirmUpload(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthContext,
  ): Promise<MediaAssetResponse> {
    return this.service.confirmUpload(id, requireVendor(user), user);
  }

  @Get(':id')
  @ApiProblemResponses(...PROBLEMS)
  @ApiOperation({
    summary: 'Gian hàng xem một asset của chính mình',
    description: 'Asset PRIVATE trả kèm URL đọc đã ký, hiệu lực ngắn.',
  })
  @ApiResponse({ type: MediaAssetResponseResponseDto, status: 200, description: 'Thông tin asset' })
  @ApiParam({ name: 'id', type: String, required: true, format: 'uuid' })
  async getAsset(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthContext,
  ): Promise<MediaAssetResponse> {
    return this.service.getAsset(id, requireVendor(user));
  }
}

/**
 * The shop bound to this session. A `PLATFORM_ADMIN` passes the policy check
 * through `manage all` and still has no shop, so the refusal has to be stated
 * here rather than assumed.
 */
function requireVendor(user: AuthContext): string {
  const vendorId = user.activeVendorId;
  if (vendorId === undefined || vendorId === '') throw new VendorMediaAccessError();
  return vendorId;
}
