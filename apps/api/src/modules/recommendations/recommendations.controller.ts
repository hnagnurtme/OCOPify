import {
  Body,
  Controller,
  Get,
  Header,
  HttpCode,
  HttpStatus,
  Inject,
  Ip,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';

import { Public } from '@/common/index.js';
import {
  BrowsingSubjectGuard,
  CurrentSubject,
  type BrowsingSubject,
} from '@/modules/browsing-sessions/index.js';
import type { ProductCard } from '@/modules/products/index.js';

import {
  QueryProductRecommendationsDto,
  RecordProductInteractionsDto,
  type RecommendationMeta,
} from './dto/index.js';
import {
  ApiGetProductRecommendations,
  ApiRecommendations,
  ApiRecordProductInteractions,
} from './recommendations.openapi.js';
import { RecommendationsService } from './recommendations.service.js';

@ApiRecommendations()
@Controller('recommendations')
@UseGuards(BrowsingSubjectGuard)
export class RecommendationsController {
  constructor(
    @Inject(RecommendationsService)
    private readonly service: RecommendationsService,
  ) {}

  @Post('interactions')
  @Public()
  @HttpCode(HttpStatus.OK)
  @ApiRecordProductInteractions()
  async recordInteractions(
    @Body()
    dto: RecordProductInteractionsDto,
    @CurrentSubject() subject: BrowsingSubject = { type: 'ANONYMOUS' },
    @Ip() ip?: string,
  ): Promise<{ recordedCount: number }> {
    return this.service.recordInteractions(dto, subject, ip);
  }

  @Get('products')
  @Public()
  @Header('Cache-Control', 'private, no-store')
  @ApiGetProductRecommendations()
  async getRecommendedProducts(
    @Query()
    query: QueryProductRecommendationsDto,
    @CurrentSubject() subject: BrowsingSubject = { type: 'ANONYMOUS' },
    @Ip() ip?: string,
  ): Promise<{ items: ProductCard[]; meta: RecommendationMeta }> {
    return this.service.getRecommendedProducts(query, subject, ip);
  }
}
