import { Controller, Get, Inject, Query } from '@nestjs/common';

import { Public } from '@/common/index.js';

import {
  type CategorySummary,
  type ProvinceSummary,
  type RegionSummary,
} from './catalog.mapper.js';
import {
  ApiGetPublicCategories,
  ApiGetPublicProvinces,
  ApiGetPublicRegions,
  ApiPublicCatalog,
} from './catalog.openapi.js';
import { CatalogService } from './catalog.service.js';
import { QueryProvincesDto } from './dto/query-provinces.dto.js';

@ApiPublicCatalog()
@Public()
@Controller({ version: '1' })
export class CatalogController {
  constructor(@Inject(CatalogService) private readonly service: CatalogService) {}

  @Get('categories')
  @ApiGetPublicCategories()
  async getCategories(): Promise<{ data: CategorySummary[] }> {
    const data = await this.service.getPublicCategories();
    return { data };
  }

  @Get('regions')
  @ApiGetPublicRegions()
  async getRegions(): Promise<{ data: RegionSummary[] }> {
    const data = await this.service.getPublicRegions();
    return { data };
  }

  @Get('provinces')
  @ApiGetPublicProvinces()
  async getProvinces(@Query() query: QueryProvincesDto): Promise<{ data: ProvinceSummary[] }> {
    const data = await this.service.getPublicProvinces(query.regionCode);
    return { data };
  }
}
