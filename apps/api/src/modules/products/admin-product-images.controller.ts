import {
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
import { ApiParam, ApiQuery } from '@nestjs/swagger';

import { CurrentUser, type AuthContext } from '@/common/index.js';
import { CheckPolicies, PoliciesGuard } from '@/core/guards/index.js';

import { AdminProductImagesService } from './admin-product-images.service.js';
import { QueryAdminProductImagesDto } from './dto/index.js';
import type { AdminProductDetail, AdminProductImageReviewItem } from './product.mapper.js';
import {
  ApiAdminProducts,
  ApiApproveAdminProductImage,
  ApiListAdminProductImages,
  ApiRejectAdminProductImage,
} from './products.openapi.js';
import type { PaginatedResult } from './products.service.js';

/**
 * The platform's photo review (DR-0055 §2), at the Kiểm duyệt desk like the
 * certificate decisions it sits beside (DR-0043). A full `PLATFORM_ADMIN`
 * holds `manage all`, which covers the desk subject too.
 */
@ApiAdminProducts()
@UseGuards(PoliciesGuard)
@CheckPolicies((ability) => ability.can('manage', 'ComplianceDesk'))
@Controller({ version: '1' })
export class AdminProductImagesController {
  constructor(
    @Inject(AdminProductImagesService) private readonly service: AdminProductImagesService,
  ) {}

  @Get('admin/product-images')
  @ApiListAdminProductImages()
  @ApiQuery({ type: QueryAdminProductImagesDto })
  async listQueue(
    @Query() query: QueryAdminProductImagesDto,
    @CurrentUser() user: AuthContext,
  ): Promise<PaginatedResult<AdminProductImageReviewItem>> {
    return this.service.listQueue(query, user.id);
  }

  @Post('admin/product-images/:id/approval')
  @HttpCode(HttpStatus.OK)
  @ApiApproveAdminProductImage()
  @ApiParam({ name: 'id', type: String, required: true, format: 'uuid' })
  async approve(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthContext,
  ): Promise<AdminProductDetail> {
    return this.service.approve(id, user.id);
  }

  @Post('admin/product-images/:id/rejection')
  @HttpCode(HttpStatus.OK)
  @ApiRejectAdminProductImage()
  @ApiParam({ name: 'id', type: String, required: true, format: 'uuid' })
  async reject(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthContext,
  ): Promise<AdminProductDetail> {
    return this.service.reject(id, user.id);
  }
}
