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

import { type AdminBannerDetail, type AdminBannerSummary } from './banner.mapper.js';
import { BannersService, type PaginatedResult } from './banners.service.js';
import {
  ApiAdminBanners,
  ApiArchiveBanner,
  ApiCreateBanner,
  ApiGetAdminBannerById,
  ApiGetAdminBanners,
  ApiPublishBanner,
  ApiUnpublishBanner,
  ApiUpdateBanner,
} from './content.openapi.js';
import { CreateBannerDto, QueryAdminBannersDto, UpdateBannerDto } from './dto/index.js';

@ApiAdminBanners()
@UseGuards(PoliciesGuard)
@CheckPolicies((ability) => ability.can('manage', 'all'))
@Controller({ version: '1' })
export class AdminBannersController {
  constructor(@Inject(BannersService) private readonly service: BannersService) {}

  @Get('admin/banners')
  @ApiGetAdminBanners()
  @ApiQuery({ type: QueryAdminBannersDto })
  async listBanners(
    @Query(new ZodValidationPipe(QueryAdminBannersDto)) query: QueryAdminBannersDto,
    @CurrentUser() user: AuthContext,
  ): Promise<PaginatedResult<AdminBannerSummary>> {
    return this.service.getAdminBanners(query, user.id);
  }

  @Post('admin/banners')
  @HttpCode(HttpStatus.CREATED)
  @ResourceLocation({ path: '/api/v1/admin/banners' })
  @ApiCreateBanner()
  @ApiBody({ type: CreateBannerDto })
  async createBanner(
    @Body(new ZodValidationPipe(CreateBannerDto)) dto: CreateBannerDto,
    @CurrentUser() user: AuthContext,
  ): Promise<AdminBannerDetail> {
    return this.service.createBanner(dto, user.id);
  }

  @Get('admin/banners/:id')
  @ApiGetAdminBannerById()
  @ApiParam({ name: 'id', type: String, required: true, format: 'uuid' })
  async getBannerById(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthContext,
  ): Promise<AdminBannerDetail> {
    return this.service.getAdminBannerById(id, user.id);
  }

  @Patch('admin/banners/:id')
  @ApiUpdateBanner()
  @ApiParam({ name: 'id', type: String, required: true, format: 'uuid' })
  @ApiBody({ type: UpdateBannerDto })
  async updateBanner(
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodValidationPipe(UpdateBannerDto)) dto: UpdateBannerDto,
    @CurrentUser() user: AuthContext,
  ): Promise<AdminBannerDetail> {
    return this.service.updateBanner(id, dto, user.id);
  }

  @Delete('admin/banners/:id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiArchiveBanner()
  @ApiParam({ name: 'id', type: String, required: true, format: 'uuid' })
  async archiveBanner(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthContext,
  ): Promise<void> {
    return this.service.archiveBanner(id, user.id);
  }

  @Post('admin/banners/:id/publication')
  @HttpCode(HttpStatus.OK)
  @ApiPublishBanner()
  @ApiParam({ name: 'id', type: String, required: true, format: 'uuid' })
  async publishBanner(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthContext,
  ): Promise<AdminBannerDetail> {
    return this.service.publishBanner(id, user.id);
  }

  @Delete('admin/banners/:id/publication')
  @HttpCode(HttpStatus.OK)
  @ApiUnpublishBanner()
  @ApiParam({ name: 'id', type: String, required: true, format: 'uuid' })
  async unpublishBanner(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthContext,
  ): Promise<AdminBannerDetail> {
    return this.service.unpublishBanner(id, user.id);
  }
}
