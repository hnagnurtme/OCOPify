import { Controller, Get, Inject, Param, ParseUUIDPipe, Query } from '@nestjs/common';
import { ApiParam, ApiQuery } from '@nestjs/swagger';
import { ZodValidationPipe } from 'nestjs-zod';

import { Public } from '@/common/index.js';

import { QueryFlashSaleProductsDto } from './dto/index.js';
import { type FlashSaleProductCard, type PublicFlashSaleCampaign } from './promotion.mapper.js';
import {
  ApiGetCurrentFlashSale,
  ApiGetFlashSaleProducts,
  ApiPublicPromotions,
} from './promotions.openapi.js';
import { type PaginatedResult, PromotionsService } from './promotions.service.js';

@ApiPublicPromotions()
@Public()
@Controller({ version: '1' })
export class PromotionsController {
  constructor(@Inject(PromotionsService) private readonly service: PromotionsService) {}

  @Get('flash-sales/current')
  @ApiGetCurrentFlashSale()
  async getCurrent(): Promise<PublicFlashSaleCampaign | null> {
    return this.service.getCurrentPublicCampaign();
  }

  @Get('flash-sales/:id/products')
  @ApiGetFlashSaleProducts()
  @ApiParam({ name: 'id', type: String, required: true, format: 'uuid' })
  @ApiQuery({ type: QueryFlashSaleProductsDto })
  async getProducts(
    @Param('id', ParseUUIDPipe) id: string,
    @Query(new ZodValidationPipe(QueryFlashSaleProductsDto)) query: QueryFlashSaleProductsDto,
  ): Promise<PaginatedResult<FlashSaleProductCard>> {
    return this.service.getPublicFlashSaleProducts(id, query);
  }
}
