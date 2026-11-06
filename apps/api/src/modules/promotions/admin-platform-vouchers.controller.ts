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

import { ResourceLocation } from '@/common/decorators/resource-location.decorator.js';
import { CurrentUser, type AuthContext } from '@/common/index.js';
import { CheckPolicies, PoliciesGuard } from '@/core/guards/index.js';

import {
  CreatePlatformVoucherDto,
  QueryPlatformVoucherStatsDto,
  QueryPlatformVouchersDto,
  UpdatePlatformVoucherDto,
} from './dto/platform-voucher.dto.js';
import { type PlatformVoucherView } from './platform-voucher.mapper.js';
import {
  ApiActivatePlatformVoucher,
  ApiAdminPlatformVouchers,
  ApiCreatePlatformVoucher,
  ApiDeletePlatformVoucher,
  ApiGetPlatformVoucherStats,
  ApiListPlatformVouchers,
  ApiPausePlatformVoucher,
  ApiUpdatePlatformVoucher,
} from './platform-vouchers.openapi.js';
import { PlatformVouchersService, type PlatformVoucherStats } from './platform-vouchers.service.js';
import { type PaginatedResult } from './promotions.service.js';

/**
 * Platform-wide vouchers for the admin screen `/admin/promotions`. The policy
 * is class level, like `AdminPromotionsController`: every handler needs
 * `manage all`, so a customer or a vendor OWNER gets 403 before any service
 * code runs.
 */
@ApiAdminPlatformVouchers()
@UseGuards(PoliciesGuard)
@CheckPolicies((ability) => ability.can('manage', 'all'))
@Controller({ path: 'admin/platform-vouchers', version: '1' })
export class AdminPlatformVouchersController {
  constructor(@Inject(PlatformVouchersService) private readonly service: PlatformVouchersService) {}

  @Get()
  @ApiListPlatformVouchers()
  @ApiQuery({ type: QueryPlatformVouchersDto })
  async list(
    @Query() query: QueryPlatformVouchersDto,
    @CurrentUser() user: AuthContext,
  ): Promise<PaginatedResult<PlatformVoucherView>> {
    return this.service.list(query, user.id);
  }

  // Declared before any `:id` route so `stats` is never read as an id.
  @Get('stats')
  @ApiGetPlatformVoucherStats()
  @ApiQuery({ type: QueryPlatformVoucherStatsDto })
  async stats(
    @Query() query: QueryPlatformVoucherStatsDto,
    @CurrentUser() user: AuthContext,
  ): Promise<PlatformVoucherStats> {
    return this.service.getStats(query.month, user.id);
  }

  @Post()
  @HttpCode(HttpStatus.CREATED)
  @ResourceLocation({ path: '/api/v1/admin/platform-vouchers' })
  @ApiCreatePlatformVoucher()
  @ApiBody({ type: CreatePlatformVoucherDto })
  async create(
    @Body() dto: CreatePlatformVoucherDto,
    @CurrentUser() user: AuthContext,
  ): Promise<PlatformVoucherView> {
    return this.service.create(dto, user.id);
  }

  @Patch(':id')
  @ApiUpdatePlatformVoucher()
  @ApiParam({ name: 'id', type: String, required: true, format: 'uuid' })
  @ApiBody({ type: UpdatePlatformVoucherDto })
  async update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdatePlatformVoucherDto,
    @CurrentUser() user: AuthContext,
  ): Promise<PlatformVoucherView> {
    return this.service.update(id, dto, user.id);
  }

  @Post(':id/activation')
  @HttpCode(HttpStatus.OK)
  @ApiActivatePlatformVoucher()
  @ApiParam({ name: 'id', type: String, required: true, format: 'uuid' })
  async activate(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthContext,
  ): Promise<PlatformVoucherView> {
    return this.service.setActivation(id, true, user.id);
  }

  @Delete(':id/activation')
  @HttpCode(HttpStatus.OK)
  @ApiPausePlatformVoucher()
  @ApiParam({ name: 'id', type: String, required: true, format: 'uuid' })
  async pause(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthContext,
  ): Promise<PlatformVoucherView> {
    return this.service.setActivation(id, false, user.id);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiDeletePlatformVoucher()
  @ApiParam({ name: 'id', type: String, required: true, format: 'uuid' })
  async remove(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthContext,
  ): Promise<void> {
    await this.service.remove(id, user.id);
  }
}
