import { Controller, Get, Inject, Query } from '@nestjs/common';
import { ApiQuery } from '@nestjs/swagger';
import { ZodValidationPipe } from 'nestjs-zod';

import { Public } from '@/common/index.js';

import { type PublicBannerCard } from './banner.mapper.js';
import { BannersService } from './banners.service.js';
import { ApiGetPublicBanners, ApiPublicBanners } from './content.openapi.js';
import { QueryBannerDto } from './dto/index.js';

@ApiPublicBanners()
@Public()
@Controller({ version: '1' })
export class BannersController {
  constructor(@Inject(BannersService) private readonly service: BannersService) {}

  @Get('banners')
  @ApiGetPublicBanners()
  @ApiQuery({ type: QueryBannerDto })
  async getBanners(
    @Query(new ZodValidationPipe(QueryBannerDto)) query: QueryBannerDto,
  ): Promise<PublicBannerCard[]> {
    return this.service.getPublicBanners(query);
  }
}
