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
  Put,
  UseGuards,
} from '@nestjs/common';
import { ApiBody, ApiParam } from '@nestjs/swagger';

import { ResourceLocation } from '@/common/decorators/resource-location.decorator.js';
import { CurrentUser, type AuthContext } from '@/common/index.js';
import { CheckPolicies, PoliciesGuard } from '@/core/guards/index.js';

import {
  CreateHomeSectionDto,
  ReorderHomeSectionsDto,
  SetHomeSectionProductsDto,
  UpdateHomeSectionDto,
} from './dto/index.js';
import {
  ApiAdminHomeSections,
  ApiCreateHomeSection,
  ApiDeleteHomeSection,
  ApiListAdminHomeSections,
  ApiPublishHomeSection,
  ApiReorderHomeSections,
  ApiSetHomeSectionProducts,
  ApiUnpublishHomeSection,
  ApiUpdateHomeSection,
} from './home-sections.openapi.js';
import { type AdminHomeSection } from './home-sections.response.js';
import { HomeSectionsService } from './home-sections.service.js';

/**
 * The "Phân khu Nổi bật" tab of `/admin/storefront` (Figma `449:23138`, Q39).
 * The policy is class level like every other admin controller: a customer or a
 * vendor OWNER gets 403 before any service code runs.
 */
@ApiAdminHomeSections()
@UseGuards(PoliciesGuard)
@CheckPolicies((ability) => ability.can('manage', 'all'))
@Controller({ path: 'admin/home-sections', version: '1' })
export class AdminHomeSectionsController {
  constructor(@Inject(HomeSectionsService) private readonly service: HomeSectionsService) {}

  @Get()
  @ApiListAdminHomeSections()
  async list(@CurrentUser() user: AuthContext): Promise<AdminHomeSection[]> {
    return this.service.listForAdmin(user.id);
  }

  @Post()
  @HttpCode(HttpStatus.CREATED)
  @ResourceLocation({ path: '/api/v1/admin/home-sections' })
  @ApiCreateHomeSection()
  @ApiBody({ type: CreateHomeSectionDto })
  async create(
    @Body() dto: CreateHomeSectionDto,
    @CurrentUser() user: AuthContext,
  ): Promise<AdminHomeSection> {
    return this.service.create(dto, user.id);
  }

  @Put('order')
  @HttpCode(HttpStatus.OK)
  @ApiReorderHomeSections()
  @ApiBody({ type: ReorderHomeSectionsDto })
  async reorder(
    @Body() dto: ReorderHomeSectionsDto,
    @CurrentUser() user: AuthContext,
  ): Promise<AdminHomeSection[]> {
    return this.service.reorder(dto, user.id);
  }

  @Patch(':id')
  @ApiUpdateHomeSection()
  @ApiParam({ name: 'id', type: String, required: true, format: 'uuid' })
  @ApiBody({ type: UpdateHomeSectionDto })
  async update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateHomeSectionDto,
    @CurrentUser() user: AuthContext,
  ): Promise<AdminHomeSection> {
    return this.service.update(id, dto, user.id);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiDeleteHomeSection()
  @ApiParam({ name: 'id', type: String, required: true, format: 'uuid' })
  async remove(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthContext,
  ): Promise<void> {
    return this.service.remove(id, user.id);
  }

  @Post(':id/publication')
  @HttpCode(HttpStatus.OK)
  @ApiPublishHomeSection()
  @ApiParam({ name: 'id', type: String, required: true, format: 'uuid' })
  async publish(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthContext,
  ): Promise<AdminHomeSection> {
    return this.service.setPublished(id, true, user.id);
  }

  @Delete(':id/publication')
  @HttpCode(HttpStatus.OK)
  @ApiUnpublishHomeSection()
  @ApiParam({ name: 'id', type: String, required: true, format: 'uuid' })
  async unpublish(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthContext,
  ): Promise<AdminHomeSection> {
    return this.service.setPublished(id, false, user.id);
  }

  @Put(':id/products')
  @HttpCode(HttpStatus.OK)
  @ApiSetHomeSectionProducts()
  @ApiParam({ name: 'id', type: String, required: true, format: 'uuid' })
  @ApiBody({ type: SetHomeSectionProductsDto })
  async setProducts(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: SetHomeSectionProductsDto,
    @CurrentUser() user: AuthContext,
  ): Promise<AdminHomeSection> {
    return this.service.setProducts(id, dto, user.id);
  }
}
