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
import { ApiBody, ApiParam, ApiQuery } from '@nestjs/swagger';

import { CurrentUser, type AuthContext } from '@/common/index.js';
import { CheckPolicies, PoliciesGuard } from '@/core/guards/index.js';

import {
  ApiAdminReviews,
  ApiGetAdminReviewStats,
  ApiHideAdminReview,
  ApiListAdminReviews,
  ApiUnhideAdminReview,
} from './admin-reviews.openapi.js';
import type {
  AdminReviewItem,
  AdminReviewPage,
  AdminReviewStats,
} from './admin-reviews.response.js';
import { AdminReviewsService } from './admin-reviews.service.js';
import { HideAdminReviewDto, QueryAdminReviewsDto } from './dto/query-admin-reviews.dto.js';

/**
 * `/admin/reviews`, moderation after publication (plan/09 §3.6, Q38).
 *
 * `manage all` at class level, the one ability only `PLATFORM_ADMIN` holds:
 * asking about `Product` would admit every shop owner (DR-0018). A customer or
 * a vendor OWNER gets 403 before any service code runs.
 *
 * Hiding is a sub-resource, `POST …/hiding` to hide and `DELETE …/hiding` to
 * bring the review back, as `…/publication` and `…/activation` are elsewhere
 * (rule 06 §A4).
 */
@ApiAdminReviews()
@UseGuards(PoliciesGuard)
@CheckPolicies((ability) => ability.can('manage', 'all'))
@Controller({ path: 'admin/reviews', version: '1' })
export class AdminReviewsController {
  constructor(@Inject(AdminReviewsService) private readonly service: AdminReviewsService) {}

  @Get()
  @ApiListAdminReviews()
  @ApiQuery({ type: QueryAdminReviewsDto })
  async list(
    @Query() query: QueryAdminReviewsDto,
    @CurrentUser() user: AuthContext,
  ): Promise<AdminReviewPage> {
    return this.service.list(query, user.id);
  }

  // Declared before any `:id` route so `stats` is never read as an id.
  @Get('stats')
  @ApiGetAdminReviewStats()
  async stats(@CurrentUser() user: AuthContext): Promise<AdminReviewStats> {
    return this.service.getStats(user.id);
  }

  @Post(':id/hiding')
  @HttpCode(HttpStatus.OK)
  @ApiHideAdminReview()
  @ApiParam({ name: 'id', type: String, required: true, format: 'uuid' })
  @ApiBody({ type: HideAdminReviewDto })
  async hide(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: HideAdminReviewDto,
    @CurrentUser() user: AuthContext,
  ): Promise<AdminReviewItem> {
    return this.service.hide(id, dto.reason, user.id);
  }

  @Delete(':id/hiding')
  @HttpCode(HttpStatus.OK)
  @ApiUnhideAdminReview()
  @ApiParam({ name: 'id', type: String, required: true, format: 'uuid' })
  async unhide(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthContext,
  ): Promise<AdminReviewItem> {
    return this.service.unhide(id, user.id);
  }
}
