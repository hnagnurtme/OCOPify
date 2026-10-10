import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Inject,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiBody, ApiParam, ApiQuery } from '@nestjs/swagger';
import { ZodValidationPipe } from 'nestjs-zod';

import { ResourceLocation } from '@/common/decorators/resource-location.decorator.js';
import { CurrentUser, type AuthContext } from '@/common/index.js';
import { CheckPolicies, PoliciesGuard } from '@/core/guards/index.js';

import {
  ApiAdminStories,
  ApiArchiveStory,
  ApiCreateStory,
  ApiGetAdminStories,
  ApiGetAdminStoryById,
  ApiPublishStory,
  ApiUnpublishStory,
  ApiUpdateStory,
} from './content.openapi.js';
import { CreateStoryDto, QueryAdminStoriesDto, UpdateStoryDto } from './dto/index.js';
import { StoriesService, type PaginatedResult } from './stories.service.js';
import { type AdminStoryDetail, type AdminStorySummary } from './story.mapper.js';

@ApiAdminStories()
@UseGuards(PoliciesGuard)
@CheckPolicies((ability) => ability.can('manage', 'all'))
@Controller({ version: '1' })
export class AdminStoriesController {
  constructor(@Inject(StoriesService) private readonly service: StoriesService) {}

  @Get('admin/stories')
  @ApiGetAdminStories()
  @ApiQuery({ type: QueryAdminStoriesDto })
  async listStories(
    @Query(new ZodValidationPipe(QueryAdminStoriesDto)) query: QueryAdminStoriesDto,
    @CurrentUser() user: AuthContext,
  ): Promise<PaginatedResult<AdminStorySummary>> {
    return this.service.getAdminStories(query, user.id);
  }

  @Post('admin/stories')
  @HttpCode(HttpStatus.CREATED)
  @ResourceLocation({ path: '/api/v1/admin/stories' })
  @ApiCreateStory()
  @ApiBody({ type: CreateStoryDto })
  async createStory(
    @Body(new ZodValidationPipe(CreateStoryDto)) dto: CreateStoryDto,
    @CurrentUser() user: AuthContext,
  ): Promise<AdminStoryDetail> {
    return this.service.createStory(dto, user.id);
  }

  @Get('admin/stories/:id')
  @ApiGetAdminStoryById()
  @ApiParam({ name: 'id', type: String, required: true, format: 'uuid' })
  async getStoryById(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthContext,
  ): Promise<AdminStoryDetail> {
    return this.service.getAdminStoryById(id, user.id);
  }

  @Patch('admin/stories/:id')
  @ApiUpdateStory()
  @ApiParam({ name: 'id', type: String, required: true, format: 'uuid' })
  @ApiBody({ type: UpdateStoryDto })
  async updateStory(
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodValidationPipe(UpdateStoryDto)) dto: UpdateStoryDto,
    @CurrentUser() user: AuthContext,
  ): Promise<AdminStoryDetail> {
    return this.service.updateStory(id, dto, user.id);
  }

  @Delete('admin/stories/:id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiArchiveStory()
  @ApiParam({ name: 'id', type: String, required: true, format: 'uuid' })
  async archiveStory(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthContext,
  ): Promise<void> {
    return this.service.archiveStory(id, user.id);
  }

  @Post('admin/stories/:id/publication')
  @HttpCode(HttpStatus.OK)
  @ApiPublishStory()
  @ApiParam({ name: 'id', type: String, required: true, format: 'uuid' })
  async publishStory(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthContext,
  ): Promise<AdminStoryDetail> {
    return this.service.publishStory(id, user.id);
  }

  @Delete('admin/stories/:id/publication')
  @HttpCode(HttpStatus.OK)
  @ApiUnpublishStory()
  @ApiParam({ name: 'id', type: String, required: true, format: 'uuid' })
  async unpublishStory(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthContext,
  ): Promise<AdminStoryDetail> {
    return this.service.unpublishStory(id, user.id);
  }
}
