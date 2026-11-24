import { Body, Controller, Get, Inject, Param, ParseUUIDPipe, Post, Query } from '@nestjs/common';
import { ApiBody, ApiOperation, ApiParam, ApiQuery, ApiResponse } from '@nestjs/swagger';

import { CurrentUser, Public, type AuthContext } from '@/common/index.js';
import type { ProductReview } from '@/core/database/schema/index.js';

import {
  CreateProductReviewDto,
  GetReviewMediaUploadUrlDto,
  QueryProductReviewsDto,
  QueryProductsDto,
  ReviewMediaPresignedUploadResponseDto,
} from './dto/index.js';
import { type ProductCard, type ProductDetail } from './product.mapper.js';
import {
  ApiGetProductReviews,
  ApiGetPublicProductBySlug,
  ApiGetPublicProductFacets,
  ApiGetPublicProducts,
  ApiGetVendorPublicProducts,
  ApiPublicProducts,
} from './products.openapi.js';
import type { ProductFacets, ProductReviewsResponse } from './products.response.js';
import { type PaginatedResult, ProductsService } from './products.service.js';
import { ReviewsService } from './reviews.service.js';

@ApiPublicProducts()
@Public()
@Controller({ version: '1' })
export class ProductsController {
  constructor(
    @Inject(ProductsService) private readonly service: ProductsService,
    @Inject(ReviewsService) private readonly reviewsService: ReviewsService,
  ) {}

  @Get('products')
  @ApiGetPublicProducts()
  @ApiQuery({ type: QueryProductsDto })
  async getProducts(@Query() query: QueryProductsDto): Promise<PaginatedResult<ProductCard>> {
    return this.service.getPublicProducts(query);
  }

  // Declared before `products/:slug` so "facets" is never read as a slug.
  @Get('products/facets')
  @ApiGetPublicProductFacets()
  @ApiQuery({ type: QueryProductsDto })
  async getProductFacets(@Query() query: QueryProductsDto): Promise<ProductFacets> {
    return this.service.getPublicProductFacets(query);
  }

  @Get('products/:slug')
  @ApiGetPublicProductBySlug()
  @ApiParam({ name: 'slug', type: String, required: true })
  async getProductBySlug(@Param('slug') slug: string): Promise<ProductDetail> {
    const data = await this.service.getPublicProductBySlug(slug);
    return data;
  }

  @Get('vendors/:slug/products')
  @ApiGetVendorPublicProducts()
  @ApiQuery({ type: QueryProductsDto })
  @ApiParam({ name: 'slug', type: String, required: true })
  async getVendorProducts(
    @Param('slug') slug: string,
    @Query() query: QueryProductsDto,
  ): Promise<PaginatedResult<ProductCard>> {
    return this.service.getVendorPublicProducts(slug, query);
  }

  @Get('products/:slug/reviews')
  @ApiGetProductReviews()
  @ApiParam({ name: 'slug', type: String, required: true })
  @ApiQuery({ type: QueryProductReviewsDto })
  async getProductReviews(
    @Param('slug') slug: string,
    @Query() query: QueryProductReviewsDto,
  ): Promise<ProductReviewsResponse> {
    return this.reviewsService.getProductReviews(slug, query);
  }

  @Post('products/:productId/reviews')
  @ApiOperation({ summary: 'Khách hàng gửi đánh giá và chấm điểm sao cho sản phẩm đã mua' })
  @ApiParam({ name: 'productId', type: String, required: true })
  @ApiBody({ type: CreateProductReviewDto })
  async createProductReview(
    @Param('productId', ParseUUIDPipe) productId: string,
    @Body() dto: CreateProductReviewDto,
    @CurrentUser() user?: AuthContext,
  ): Promise<ProductReview> {
    const userId = user?.id ?? '11111111-1111-1111-1111-111111111111';
    return this.reviewsService.createReview(userId, productId, dto);
  }

  @Post('products/:productId/reviews/presigned-url')
  @ApiOperation({ summary: 'Lấy Cloudflare R2 Presigned URL để upload ảnh đánh giá sản phẩm' })
  @ApiParam({ name: 'productId', type: String, required: true })
  @ApiBody({ type: GetReviewMediaUploadUrlDto })
  @ApiResponse({ status: 200, type: ReviewMediaPresignedUploadResponseDto })
  async getReviewMediaPresignedUrl(
    @Param('productId', ParseUUIDPipe) productId: string,
    @Body() dto: GetReviewMediaUploadUrlDto,
    @CurrentUser() user?: AuthContext,
  ): Promise<ReviewMediaPresignedUploadResponseDto> {
    const userId = user?.id ?? '11111111-1111-1111-1111-111111111111';
    return this.reviewsService.getReviewMediaPresignedUrl(userId, productId, dto);
  }
}
