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
  UseGuards,
} from '@nestjs/common';
import { ApiParam, ApiBody } from '@nestjs/swagger';
import { ZodValidationPipe } from 'nestjs-zod';

import { ResourceLocation } from '@/common/decorators/resource-location.decorator.js';
import { CurrentUser, type AuthContext } from '@/common/index.js';
import { CheckPolicies, PoliciesGuard } from '@/core/guards/index.js';

import { type AdminCategoryResponse } from './catalog.mapper.js';
import {
  ApiAdminCatalog,
  ApiCreateAdminCategory,
  ApiDeleteAdminCategory,
  ApiGetAdminCategories,
  ApiGetAdminCategoryById,
  ApiUpdateAdminCategory,
} from './catalog.openapi.js';
import { CatalogService } from './catalog.service.js';
import { CreateCategoryDto } from './dto/create-category.dto.js';
import { UpdateCategoryDto } from './dto/update-category.dto.js';

@ApiAdminCatalog()
@UseGuards(PoliciesGuard)
@CheckPolicies((ability) => ability.can('manage', 'all'))
@Controller({ path: 'admin/categories', version: '1' })
export class AdminCatalogController {
  constructor(@Inject(CatalogService) private readonly service: CatalogService) {}

  @Get()
  @ApiGetAdminCategories()
  async getCategories(@CurrentUser() user: AuthContext): Promise<AdminCategoryResponse[]> {
    const data = await this.service.getCategoriesForAdmin(user.id);
    return data;
  }

  @Post()
  @HttpCode(HttpStatus.CREATED)
  @ResourceLocation({ path: '/api/v1/admin/categories' })
  @ApiCreateAdminCategory()
  @ApiBody({ type: CreateCategoryDto })
  async createCategory(
    @CurrentUser() user: AuthContext,
    @Body(new ZodValidationPipe(CreateCategoryDto)) dto: CreateCategoryDto,
  ): Promise<AdminCategoryResponse> {
    const data = await this.service.createCategory(user.id, dto);
    return data;
  }

  @Get(':id')
  @ApiGetAdminCategoryById()
  @ApiParam({ name: 'id', type: String, required: true, format: 'uuid' })
  async getCategoryById(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthContext,
  ): Promise<AdminCategoryResponse> {
    const data = await this.service.getCategoryByIdForAdmin(id, user.id);
    return data;
  }

  @Patch(':id')
  @ApiUpdateAdminCategory()
  @ApiBody({ type: UpdateCategoryDto })
  @ApiParam({ name: 'id', type: String, required: true, format: 'uuid' })
  async updateCategory(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthContext,
    @Body(new ZodValidationPipe(UpdateCategoryDto)) dto: UpdateCategoryDto,
  ): Promise<AdminCategoryResponse> {
    const data = await this.service.updateCategory(id, user.id, dto);
    return data;
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiDeleteAdminCategory()
  @ApiParam({ name: 'id', type: String, required: true, format: 'uuid' })
  async deleteCategory(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthContext,
  ): Promise<void> {
    await this.service.deleteCategory(id, user.id);
  }
}
