import { Controller, Get, Inject, Param, Query } from '@nestjs/common';
import { ApiParam, ApiQuery } from '@nestjs/swagger';
import { ZodValidationPipe } from 'nestjs-zod';

import { Public } from '@/common/index.js';

import {
  ApiGetPublicStories,
  ApiGetPublicStoryBySlug,
  ApiPublicStories,
} from './content.openapi.js';
import { QueryStoriesDto } from './dto/index.js';
import { StoriesService, type PaginatedResult } from './stories.service.js';
import { type PublicStoryCard, type PublicStoryDetail } from './story.mapper.js';

@ApiPublicStories()
@Public()
@Controller({ version: '1' })
export class StoriesController {
  constructor(@Inject(StoriesService) private readonly service: StoriesService) {}

  @Get('stories')
  @ApiGetPublicStories()
  @ApiQuery({ type: QueryStoriesDto })
  async getStories(
    @Query(new ZodValidationPipe(QueryStoriesDto)) query: QueryStoriesDto,
  ): Promise<PaginatedResult<PublicStoryCard>> {
    return this.service.getPublicStories(query);
  }

  @Get('stories/:slug')
  @ApiGetPublicStoryBySlug()
  @ApiParam({ name: 'slug', type: String, required: true })
  async getStoryBySlug(@Param('slug') slug: string): Promise<PublicStoryDetail> {
    return this.service.getPublicStoryBySlug(slug);
  }
}
