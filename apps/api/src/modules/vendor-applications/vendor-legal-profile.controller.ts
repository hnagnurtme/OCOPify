import { Controller, Get, HttpStatus, Inject, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';

import { ApiProblemResponses } from '@/common/decorators/api-problem.decorator.js';
import { CurrentUser, type AuthContext } from '@/common/index.js';
import { CheckPolicies, PoliciesGuard } from '@/core/guards/index.js';

import {
  VendorLegalProfileResponseDto,
  type VendorLegalProfile,
} from './vendor-legal-profile.response.js';
import { VendorLegalProfileService } from './vendor-legal-profile.service.js';

/**
 * "Thông tin pháp lý" of the shop's own settings page. Read-only: the legal
 * facts were checked by the platform, so a change goes through a new
 * application, not through this screen.
 */
@ApiTags('Vendor Profile')
@ApiBearerAuth('access-token')
@UseGuards(PoliciesGuard)
@Controller({ path: 'vendor/profile/legal', version: '1' })
export class VendorLegalProfileController {
  constructor(
    @Inject(VendorLegalProfileService) private readonly service: VendorLegalProfileService,
  ) {}

  @Get()
  // OWNER and ADMIN only: the page shows ID-card scans, which a STAFF member has no need for.
  @CheckPolicies((ability) => ability.can('update', 'Vendor'))
  @ApiProblemResponses(
    HttpStatus.UNAUTHORIZED,
    HttpStatus.FORBIDDEN,
    HttpStatus.UNPROCESSABLE_ENTITY,
    HttpStatus.INTERNAL_SERVER_ERROR,
  )
  @ApiOperation({ summary: 'Gian hàng xem thông tin pháp lý đã được duyệt của chính mình' })
  @ApiResponse({
    type: VendorLegalProfileResponseDto,
    status: 200,
    description: 'Thông tin pháp lý, chỉ đọc',
  })
  async getLegalProfile(@CurrentUser() user: AuthContext): Promise<VendorLegalProfile> {
    return this.service.getOwnLegalProfile(user);
  }
}
