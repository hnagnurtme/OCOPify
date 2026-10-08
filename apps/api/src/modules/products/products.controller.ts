import { Controller, Get, Inject, Param, Query } from '@nestjs/common';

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
  async getProducts(@Query() query: QueryProductsDto): Promise<PaginatedResult<ProductCard>> {
    return this.service.getPublicProducts(query);
  }

  @Get('products/:slug')
  @ApiGetPublicProductBySlug()
  async getProductBySlug(@Param('slug') slug: string): Promise<{ data: ProductDetail }> {
    const data = await this.service.getPublicProductBySlug(slug);
    return { data };
  }

  @Get('vendors/:slug/products')
  @ApiGetVendorPublicProducts()
  async getVendorProducts(
    @Param('slug') slug: string,
    @Query() query: QueryProductsDto,
  ): Promise<PaginatedResult<ProductCard>> {
    return this.service.getVendorPublicProducts(slug, query);
  }
}
