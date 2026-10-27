import { Body, Controller, Get, Inject, Patch, UseGuards } from '@nestjs/common';
import { HttpStatus } from '@nestjs/common';
import { ApiBearerAuth, ApiBody, ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';

import { ApiProblemResponses } from '@/common/decorators/api-problem.decorator.js';
import { CurrentUser, type AuthContext } from '@/common/index.js';
import { CheckPolicies, PoliciesGuard } from '@/core/guards/index.js';

import { UpdateVendorSelfProfileDto } from './dto/vendor-profile.dto.js';
import { type VendorSelfProfile } from './vendor-profile.mapper.js';
import { VendorSelfProfileResponseDto } from './vendor-profile.response.js';
import { VendorProfileService } from './vendor-profile.service.js';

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
 * The shop's own profile.
 *
 * Two guards, not one: reading is `read Vendor`, which every ACTIVE member
 * holds — a STAFF member has to be able to look up the shop's hotline — while
 * writing is `update Vendor`, which `ability.ts:84-86` grants to `OWNER` and
 * `ADMIN` only (plan/06 §4.3).
 */
@ApiTags('Vendor Profile')
@ApiBearerAuth('access-token')
@UseGuards(PoliciesGuard)
@Controller({ path: 'vendor/profile', version: '1' })
export class VendorProfileController {
  constructor(@Inject(VendorProfileService) private readonly service: VendorProfileService) {}

  @Get()
  @CheckPolicies((ability) => ability.can('read', 'Vendor'))
  @ApiProblemResponses(...PROBLEMS)
  @ApiOperation({ summary: 'Gian hàng xem hồ sơ cửa hàng của chính mình' })
  @ApiResponse({
    type: VendorSelfProfileResponseDto,
    status: 200,
    description: 'Hồ sơ cửa hàng',
  })
  async getProfile(@CurrentUser() user: AuthContext): Promise<VendorSelfProfile> {
    return this.service.getOwnProfile(user);
  }

  @Patch()
  @CheckPolicies((ability) => ability.can('update', 'Vendor'))
  @ApiProblemResponses(...PROBLEMS)
  @ApiOperation({
    summary: 'Gian hàng cập nhật hồ sơ cửa hàng của chính mình',
    description:
      'Chỉ nhận đúng các trường được khai trong schema; một trường lạ trả về 400 thay vì bị bỏ qua.',
  })
  @ApiResponse({
    type: VendorSelfProfileResponseDto,
    status: 200,
    description: 'Hồ sơ sau khi cập nhật',
  })
  @ApiBody({ type: UpdateVendorSelfProfileDto })
  async updateProfile(
    @Body() dto: UpdateVendorSelfProfileDto,
    @CurrentUser() user: AuthContext,
  ): Promise<VendorSelfProfile> {
    return this.service.updateOwnProfile(dto, user);
  }
}
