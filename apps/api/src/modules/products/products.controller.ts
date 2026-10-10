import { Controller, Get, Inject, Param, Query } from '@nestjs/common';
import { ApiParam, ApiQuery } from '@nestjs/swagger';
import { ZodValidationPipe } from 'nestjs-zod';

import { Public } from '@/common/index.js';

import { QueryProductsDto } from './dto/index.js';
import { type ProductCard, type ProductDetail } from './product.mapper.js';
import {
  ApiGetPublicProductBySlug,
  ApiGetPublicProducts,
  ApiGetVendorPublicProducts,
  ApiPublicProducts,
} from './products.openapi.js';
import { type PaginatedResult, ProductsService } from './products.service.js';

@ApiPublicProducts()
@Public()
@Controller({ version: '1' })
export class ProductsController {
  constructor(@Inject(ProductsService) private readonly service: ProductsService) {}

  @Get('products')
  @ApiGetPublicProducts()
  @ApiQuery({ type: QueryProductsDto })
  async getProducts(
    @Query(new ZodValidationPipe(QueryProductsDto)) query: QueryProductsDto,
  ): Promise<PaginatedResult<ProductCard>> {
    return this.service.getPublicProducts(query);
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
    @Query(new ZodValidationPipe(QueryProductsDto)) query: QueryProductsDto,
  ): Promise<PaginatedResult<ProductCard>> {
    return this.service.getVendorPublicProducts(slug, query);
  }
}
