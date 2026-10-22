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
  CreateVendorVoucherDto,
  QueryVendorVouchersDto,
  UpdateVendorVoucherDto,
} from './dto/vendor-voucher.dto.js';
import { type VendorVoucherDetail } from './vendor-vouchers.mapper.js';
import {
  ApiActivateVendorVoucher,
  ApiCreateVendorVoucher,
  ApiDeleteVendorVoucher,
  ApiGetVendorVoucher,
  ApiListVendorVouchers,
  ApiPauseVendorVoucher,
  ApiUpdateVendorVoucher,
  ApiVendorVouchers,
} from './vendor-vouchers.openapi.js';
import { VendorVouchersService, type VendorVoucherListResult } from './vendor-vouchers.service.js';

/**
 * "Thiết lập ưu đãi" for one shop.
 *
 * Guarded with `can('update', 'Vendor')`, which `ability.ts:84-86` grants to
 * `OWNER` and `ADMIN` only: a voucher is a commitment to spend the
 * cooperative's money, so it sits with the shop record rather than with the
 * daily product work every ACTIVE member does (DR-0024 Q21). No `Voucher`
 * subject was added to `SubjectShapes`; doing so would mean editing
 * `packages/shared-types/**`, which belongs to the `contract` lane.
 *
 * Activation is its own endpoint pair rather than a flag inside `PATCH`
 * (rule 06): "bật ưu đãi" is one decision with one audit entry, and a client
 * should not have to send the whole voucher to make it.
 */
@ApiVendorVouchers()
@UseGuards(PoliciesGuard)
@CheckPolicies((ability) => ability.can('update', 'Vendor'))
@Controller({ path: 'vendor/vouchers', version: '1' })
export class VendorVouchersController {
  constructor(@Inject(VendorVouchersService) private readonly service: VendorVouchersService) {}

  @Get()
  @ApiListVendorVouchers()
  @ApiQuery({ type: QueryVendorVouchersDto })
  async listVouchers(
    @Query() query: QueryVendorVouchersDto,
    @CurrentUser() user: AuthContext,
  ): Promise<VendorVoucherListResult> {
    return this.service.listVouchers(query, user);
  }

  @Get(':id')
  @ApiGetVendorVoucher()
  @ApiParam({ name: 'id', type: String, required: true, format: 'uuid' })
  async getVoucher(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthContext,
  ): Promise<VendorVoucherDetail> {
    return this.service.getVoucher(id, user);
  }

  @Post()
  @HttpCode(HttpStatus.CREATED)
  @ResourceLocation({ path: '/api/v1/vendor/vouchers' })
  @ApiCreateVendorVoucher()
  @ApiBody({ type: CreateVendorVoucherDto })
  async createVoucher(
    @Body() dto: CreateVendorVoucherDto,
    @CurrentUser() user: AuthContext,
  ): Promise<VendorVoucherDetail> {
    return this.service.createVoucher(dto, user);
  }

  @Patch(':id')
  @ApiUpdateVendorVoucher()
  @ApiBody({ type: UpdateVendorVoucherDto })
  @ApiParam({ name: 'id', type: String, required: true, format: 'uuid' })
  async updateVoucher(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateVendorVoucherDto,
    @CurrentUser() user: AuthContext,
  ): Promise<VendorVoucherDetail> {
    return this.service.updateVoucher(id, dto, user);
  }

  @Post(':id/activation')
  @HttpCode(HttpStatus.OK)
  @ApiActivateVendorVoucher()
  @ApiParam({ name: 'id', type: String, required: true, format: 'uuid' })
  async activateVoucher(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthContext,
  ): Promise<VendorVoucherDetail> {
    return this.service.setActivation(id, true, user);
  }

  @Delete(':id/activation')
  @HttpCode(HttpStatus.OK)
  @ApiPauseVendorVoucher()
  @ApiParam({ name: 'id', type: String, required: true, format: 'uuid' })
  async pauseVoucher(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthContext,
  ): Promise<VendorVoucherDetail> {
    return this.service.setActivation(id, false, user);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiDeleteVendorVoucher()
  @ApiParam({ name: 'id', type: String, required: true, format: 'uuid' })
  async deleteVoucher(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthContext,
  ): Promise<void> {
    await this.service.deleteVoucher(id, user);
  }
}
