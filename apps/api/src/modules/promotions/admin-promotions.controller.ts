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
  AddFlashSaleProductDto,
  CreateFlashSaleDto,
  QueryAdminFlashSalesDto,
  UpdateFlashSaleDto,
  UpdateFlashSaleProductDto,
} from './dto/index.js';
import {
  type AdminFlashSaleDetail,
  type AdminFlashSaleEntry,
  type AdminFlashSaleSummary,
} from './promotion.mapper.js';
import {
  ApiAddFlashSaleEntry,
  ApiAdminPromotions,
  ApiArchiveFlashSale,
  ApiArchiveFlashSaleEntry,
  ApiCreateFlashSale,
  ApiGetAdminFlashSaleById,
  ApiGetAdminFlashSales,
  ApiGetFlashSaleEntry,
  ApiPublishFlashSale,
  ApiUnpublishFlashSale,
  ApiUpdateFlashSale,
  ApiUpdateFlashSaleEntry,
} from './promotions.openapi.js';
import { type PaginatedResult, PromotionsService } from './promotions.service.js';

@ApiAdminPromotions()
@UseGuards(PoliciesGuard)
@CheckPolicies((ability) => ability.can('manage', 'all'))
@Controller({ version: '1' })
export class AdminPromotionsController {
  constructor(@Inject(PromotionsService) private readonly service: PromotionsService) {}

  /* ------------------------------ Campaigns ------------------------------ */

  @Get('admin/flash-sales')
  @ApiGetAdminFlashSales()
  @ApiQuery({ type: QueryAdminFlashSalesDto })
  async listCampaigns(
    @Query(new ZodValidationPipe(QueryAdminFlashSalesDto)) query: QueryAdminFlashSalesDto,
    @CurrentUser() user: AuthContext,
  ): Promise<PaginatedResult<AdminFlashSaleSummary>> {
    return this.service.getAdminCampaigns(query, user.id);
  }

  @Post('admin/flash-sales')
  @HttpCode(HttpStatus.CREATED)
  @ResourceLocation({ path: '/api/v1/admin/flash-sales' })
  @ApiCreateFlashSale()
  @ApiBody({ type: CreateFlashSaleDto })
  async createCampaign(
    @Body(new ZodValidationPipe(CreateFlashSaleDto)) dto: CreateFlashSaleDto,
    @CurrentUser() user: AuthContext,
  ): Promise<AdminFlashSaleDetail> {
    return this.service.createCampaign(dto, user.id);
  }

  @Get('admin/flash-sales/:id')
  @ApiGetAdminFlashSaleById()
  @ApiParam({ name: 'id', type: String, required: true, format: 'uuid' })
  async getCampaignById(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthContext,
  ): Promise<AdminFlashSaleDetail> {
    return this.service.getAdminCampaignById(id, user.id);
  }

  @Patch('admin/flash-sales/:id')
  @ApiUpdateFlashSale()
  @ApiParam({ name: 'id', type: String, required: true, format: 'uuid' })
  @ApiBody({ type: UpdateFlashSaleDto })
  async updateCampaign(
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodValidationPipe(UpdateFlashSaleDto)) dto: UpdateFlashSaleDto,
    @CurrentUser() user: AuthContext,
  ): Promise<AdminFlashSaleDetail> {
    return this.service.updateCampaign(id, dto, user.id);
  }

  @Delete('admin/flash-sales/:id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiArchiveFlashSale()
  @ApiParam({ name: 'id', type: String, required: true, format: 'uuid' })
  async archiveCampaign(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthContext,
  ): Promise<void> {
    return this.service.archiveCampaign(id, user.id);
  }

  @Post('admin/flash-sales/:id/publication')
  @HttpCode(HttpStatus.OK)
  @ApiPublishFlashSale()
  @ApiParam({ name: 'id', type: String, required: true, format: 'uuid' })
  async publishCampaign(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthContext,
  ): Promise<AdminFlashSaleDetail> {
    return this.service.publishCampaign(id, user.id);
  }

  @Delete('admin/flash-sales/:id/publication')
  @HttpCode(HttpStatus.OK)
  @ApiUnpublishFlashSale()
  @ApiParam({ name: 'id', type: String, required: true, format: 'uuid' })
  async unpublishCampaign(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthContext,
  ): Promise<AdminFlashSaleDetail> {
    return this.service.unpublishCampaign(id, user.id);
  }

  /* ------------------------------ Entries ------------------------------ */

  @Post('admin/flash-sales/:id/products')
  @HttpCode(HttpStatus.CREATED)
  @ResourceLocation({ path: '/api/v1/admin/flash-sale-products' })
  @ApiAddFlashSaleEntry()
  @ApiParam({ name: 'id', type: String, required: true, format: 'uuid' })
  @ApiBody({ type: AddFlashSaleProductDto })
  async addEntry(
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodValidationPipe(AddFlashSaleProductDto)) dto: AddFlashSaleProductDto,
    @CurrentUser() user: AuthContext,
  ): Promise<AdminFlashSaleEntry> {
    return this.service.addEntry(id, dto, user.id);
  }

  @Get('admin/flash-sale-products/:entryId')
  @ApiGetFlashSaleEntry()
  @ApiParam({ name: 'entryId', type: String, required: true, format: 'uuid' })
  async getEntryById(
    @Param('entryId', ParseUUIDPipe) entryId: string,
    @CurrentUser() user: AuthContext,
  ): Promise<AdminFlashSaleEntry> {
    return this.service.getEntryById(entryId, user.id);
  }

  @Patch('admin/flash-sale-products/:entryId')
  @ApiUpdateFlashSaleEntry()
  @ApiParam({ name: 'entryId', type: String, required: true, format: 'uuid' })
  @ApiBody({ type: UpdateFlashSaleProductDto })
  async updateEntry(
    @Param('entryId', ParseUUIDPipe) entryId: string,
    @Body(new ZodValidationPipe(UpdateFlashSaleProductDto)) dto: UpdateFlashSaleProductDto,
    @CurrentUser() user: AuthContext,
  ): Promise<AdminFlashSaleEntry> {
    return this.service.updateEntry(entryId, dto, user.id);
  }

  @Delete('admin/flash-sale-products/:entryId')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiArchiveFlashSaleEntry()
  @ApiParam({ name: 'entryId', type: String, required: true, format: 'uuid' })
  async archiveEntry(
    @Param('entryId', ParseUUIDPipe) entryId: string,
    @CurrentUser() user: AuthContext,
  ): Promise<void> {
    return this.service.archiveEntry(entryId, user.id);
  }
}
