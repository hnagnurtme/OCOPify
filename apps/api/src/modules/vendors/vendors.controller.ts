import { Controller, Get, Inject, Param, Query } from '@nestjs/common';
import { ApiParam, ApiQuery } from '@nestjs/swagger';
import { ZodValidationPipe } from 'nestjs-zod';

import { Public } from '@/common/index.js';

import { QueryPublicVendorsDto } from './dto/index.js';
import { type VendorCard } from './vendor.mapper.js';
import {
  ApiGetPublicVendorBySlug,
  ApiGetPublicVendors,
  ApiPublicVendors,
} from './vendors.openapi.js';
import { VendorsService, type PaginatedResult } from './vendors.service.js';

@ApiPublicVendors()
@Public()
@Controller({ path: 'vendors', version: '1' })
export class VendorsController {
  constructor(@Inject(VendorsService) private readonly service: VendorsService) {}

  @Get()
  @ApiGetPublicVendors()
  @ApiQuery({ type: QueryPublicVendorsDto })
  async getVendors(
    @Query(new ZodValidationPipe(QueryPublicVendorsDto)) query: QueryPublicVendorsDto,
  ): Promise<PaginatedResult<VendorCard>> {
    return this.service.getPublicVendors(query);
  }

  @Get(':slug')
  @ApiGetPublicVendorBySlug()
  @ApiParam({ name: 'slug', type: String, required: true })
  async getVendorBySlug(@Param('slug') slug: string): Promise<VendorCard> {
    const data = await this.service.getPublicVendorBySlug(slug);
    return data;
  }
}
