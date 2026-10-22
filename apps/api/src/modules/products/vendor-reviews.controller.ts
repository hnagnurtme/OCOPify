import {
  Body,
  Controller,
  Delete,
  Get,
  HttpStatus,
  Inject,
  Param,
  ParseUUIDPipe,
  Put,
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
  QueryVendorReviewsDto,
  UpsertVendorReviewReplyDto,
} from './dto/query-vendor-reviews.dto.js';
import {
  VendorReviewResponseDto,
  VendorReviewsResponseDto,
  type VendorReviewItem,
  type VendorReviewsResponse,
} from './products.response.js';
import { VendorReviewsService } from './vendor-reviews.service.js';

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
 * The shop's reviews, and its answers to them.
 *
 * `manage Product`, so a `STAFF` member can answer a customer — the reason
 * this is not guarded like a voucher (plan/06 §4.2).
 */
@ApiTags('Vendor Reviews')
@ApiBearerAuth('access-token')
@UseGuards(PoliciesGuard)
@CheckPolicies((ability) => ability.can('manage', 'Product'))
@Controller({ path: 'vendor/reviews', version: '1' })
export class VendorReviewsController {
  constructor(@Inject(VendorReviewsService) private readonly service: VendorReviewsService) {}

  @Get()
  @ApiProblemResponses(...PROBLEMS)
  @ApiOperation({ summary: 'Gian hàng tra cứu đánh giá trên sản phẩm của chính mình' })
  @ApiResponse({
    type: VendorReviewsResponseDto,
    status: 200,
    description: 'Danh sách đánh giá kèm số đánh giá chưa trả lời',
  })
  @ApiQuery({ type: QueryVendorReviewsDto })
  async listReviews(
    @Query() query: QueryVendorReviewsDto,
    @CurrentUser() user: AuthContext,
  ): Promise<VendorReviewsResponse> {
    return this.service.listReviews(query, user);
  }

  @Put(':id/reply')
  @ApiProblemResponses(...PROBLEMS)
  @ApiOperation({
    summary: 'Gian hàng trả lời một đánh giá',
    description:
      'Tạo mới hoặc sửa lời phản hồi — một thao tác idempotent, nên dùng PUT. Chỉ ghi hai cột `vendor_reply` và `vendor_reply_at`.',
  })
  @ApiResponse({
    type: VendorReviewResponseDto,
    status: 200,
    description: 'Đánh giá kèm lời phản hồi',
  })
  @ApiBody({ type: UpsertVendorReviewReplyDto })
  @ApiParam({ name: 'id', type: String, required: true, format: 'uuid' })
  async upsertReply(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpsertVendorReviewReplyDto,
    @CurrentUser() user: AuthContext,
  ): Promise<VendorReviewItem> {
    return this.service.upsertReply(id, dto, user);
  }

  @Delete(':id/reply')
  @ApiProblemResponses(...PROBLEMS)
  @ApiOperation({ summary: 'Gian hàng gỡ lời phản hồi của mình' })
  @ApiResponse({
    type: VendorReviewResponseDto,
    status: 200,
    description: 'Đánh giá sau khi gỡ phản hồi',
  })
  @ApiParam({ name: 'id', type: String, required: true, format: 'uuid' })
  async removeReply(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthContext,
  ): Promise<VendorReviewItem> {
    return this.service.removeReply(id, user);
  }
}
