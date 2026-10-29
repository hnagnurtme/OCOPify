import { Controller, Get, Inject, Query } from '@nestjs/common';
import { ApiQuery } from '@nestjs/swagger';

import { Public } from '@/common/index.js';

import {
  type BankSummary,
  type CategorySummary,
  type ProvinceMapStatsResponse,
  type ProvinceSummary,
  type RegionSummary,
  type WardSummary,
} from './catalog.mapper.js';
import {
  ApiGetPublicBanks,
  ApiGetPublicCategories,
  ApiGetPublicProvinceMapStats,
  ApiGetPublicProvinces,
  ApiGetPublicRegions,
  ApiGetPublicWards,
  ApiPublicCatalog,
} from './catalog.openapi.js';
import { CatalogService } from './catalog.service.js';
import { QueryProvincesDto } from './dto/query-provinces.dto.js';
import { QueryWardsDto } from './dto/query-wards.dto.js';

@ApiPublicCatalog()
@Public()
@Controller({ version: '1' })
export class CatalogController {
  constructor(@Inject(CatalogService) private readonly service: CatalogService) {}

  @Get('categories')
  @ApiGetPublicCategories()
  async getCategories(): Promise<CategorySummary[]> {
    const data = await this.service.getPublicCategories();
    return data;
  }

  @Get('regions')
  @ApiGetPublicRegions()
  async getRegions(): Promise<RegionSummary[]> {
    const data = await this.service.getPublicRegions();
    return data;
  }

  @Get('provinces')
  @ApiGetPublicProvinces()
  @ApiQuery({ type: QueryProvincesDto })
  async getProvinces(@Query() query: QueryProvincesDto): Promise<ProvinceSummary[]> {
    const data = await this.service.getPublicProvinces(query.regionCode);
    return data;
  }

  @Get('provinces/map-stats')
  @ApiGetPublicProvinceMapStats()
  async getProvinceMapStats(): Promise<ProvinceMapStatsResponse> {
    const data = await this.service.getPublicProvinceMapStats();
    return data;
  }

  @Get('wards')
  @ApiGetPublicWards()
  @ApiQuery({ type: QueryWardsDto })
  async getWards(@Query() query: QueryWardsDto): Promise<WardSummary[]> {
    const data = await this.service.getPublicWards(query.provinceCode);
    return data;
  }

  @Get('banks')
  @ApiGetPublicBanks()
  async getBanks(): Promise<BankSummary[]> {
    const data = await this.service.getPublicBanks();
    return data;
  }

  @Get('trending-searches')
  getTrendingSearches(): { rank: number; keyword: string; growth?: string }[] {
    return this.service.getTrendingSearches();
  }
}
