import { Controller, Get, Inject } from '@nestjs/common';

import { Public } from '@/common/index.js';

import { ApiGetPublicHomeSections, ApiPublicHomeSections } from './home-sections.openapi.js';
import { type PublicHomeSection } from './home-sections.response.js';
import { HomeSectionsService } from './home-sections.service.js';

/** The blocks the storefront home page renders under its fixed sections (Q39). */
@ApiPublicHomeSections()
@Public()
@Controller({ version: '1' })
export class HomeSectionsController {
  constructor(@Inject(HomeSectionsService) private readonly service: HomeSectionsService) {}

  @Get('home-sections')
  @ApiGetPublicHomeSections()
  async list(): Promise<PublicHomeSection[]> {
    return this.service.getPublicSections();
  }
}
