import { Controller, Get, Inject, Param, Query } from '@nestjs/common';
import { ApiParam, ApiQuery } from '@nestjs/swagger';

import { Public } from '@/common/index.js';

import {
  QueryPublicVendorsDto,
  QueryVendorCollectionDetailDto,
  QueryVendorCollectionsDto,
} from './dto/index.js';
import { type VendorCard } from './vendor.mapper.js';
import {
  ApiGetPublicVendorBySlug,
  ApiGetPublicVendors,
  ApiGetVendorCategories,
  ApiGetVendorCollectionDetail,
  ApiGetVendorCollections,
  ApiGetVendorStory,
  ApiGetVendorVouchers,
  ApiPublicVendors,
} from './vendors.openapi.js';
import {
  VendorCategoriesResponseDto,
  VendorCollectionDetailResponseDto,
  VendorCollectionsPageResponseDto,
  VendorStoryResponseDto,
  VendorVouchersResponseDto,
} from './vendors.response.js';
import { VendorsService, type PaginatedResult } from './vendors.service.js';

@ApiPublicVendors()
@Public()
@Controller({ path: 'vendors', version: '1' })
export class VendorsController {
  constructor(@Inject(VendorsService) private readonly service: VendorsService) {}

  @Get()
  @ApiGetPublicVendors()
  @ApiQuery({ type: QueryPublicVendorsDto })
  async getVendors(@Query() query: QueryPublicVendorsDto): Promise<PaginatedResult<VendorCard>> {
    return this.service.getPublicVendors(query);
  }

  @Get(':slug')
  @ApiGetPublicVendorBySlug()
  @ApiParam({ name: 'slug', type: String, required: true })
  async getVendorBySlug(@Param('slug') slug: string): Promise<VendorCard> {
    return this.service.getPublicVendorBySlug(slug);
  }

  @Get(':slug/categories')
  @ApiGetVendorCategories()
  @ApiParam({ name: 'slug', type: String, required: true })
  async getVendorCategories(@Param('slug') slug: string): Promise<VendorCategoriesResponseDto> {
    const data = await this.service.getVendorCategories(slug);
    return { data };
  }

  @Get(':slug/vouchers')
  @ApiGetVendorVouchers()
  @ApiParam({ name: 'slug', type: String, required: true })
  async getVendorVouchers(@Param('slug') slug: string): Promise<VendorVouchersResponseDto> {
    const data = await this.service.getVendorVouchers(slug);
    return { data };
  }

  @Get(':slug/collections')
  @ApiGetVendorCollections()
  @ApiParam({ name: 'slug', type: String, required: true })
  @ApiQuery({ type: QueryVendorCollectionsDto })
  async getVendorCollections(
    @Param('slug') slug: string,
    @Query() query: QueryVendorCollectionsDto,
  ): Promise<VendorCollectionsPageResponseDto> {
    const { items, meta } = await this.service.getVendorCollections(slug, query);
    return { data: items, meta };
  }

  @Get(':slug/collections/:collectionSlug')
  @ApiGetVendorCollectionDetail()
  @ApiParam({ name: 'slug', type: String, required: true })
  @ApiParam({ name: 'collectionSlug', type: String, required: true })
  @ApiQuery({ type: QueryVendorCollectionDetailDto })
  async getVendorCollectionDetail(
    @Param('slug') slug: string,
    @Param('collectionSlug') collectionSlug: string,
    @Query() query: QueryVendorCollectionDetailDto,
  ): Promise<VendorCollectionDetailResponseDto> {
    const data = await this.service.getVendorCollectionDetail(slug, collectionSlug, query);
    return { data };
  }

  @Get(':slug/story')
  @ApiGetVendorStory()
  @ApiParam({ name: 'slug', type: String, required: true })
  async getVendorStory(@Param('slug') slug: string): Promise<VendorStoryResponseDto> {
    const data = await this.service.getVendorStory(slug);
    return { data };
  }
}
