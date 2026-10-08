import { Controller, Get, Inject, Param, Query } from '@nestjs/common';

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
  async getVendors(@Query() query: QueryPublicVendorsDto): Promise<PaginatedResult<VendorCard>> {
    return this.service.getPublicVendors(query);
  }

  @Get(':slug')
  @ApiGetPublicVendorBySlug()
  async getVendorBySlug(@Param('slug') slug: string): Promise<{ data: VendorCard }> {
    const data = await this.service.getPublicVendorBySlug(slug);
    return { data };
  }
}
