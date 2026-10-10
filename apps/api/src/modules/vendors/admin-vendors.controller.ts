import {
  Body,
  Controller,
  Get,
  Inject,
  Param,
  ParseUUIDPipe,
  Patch,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiParam, ApiBody, ApiQuery } from '@nestjs/swagger';
import { ZodValidationPipe } from 'nestjs-zod';

import { CurrentUser, type AuthContext } from '@/common/index.js';
import { CheckPolicies, PoliciesGuard } from '@/core/guards/index.js';

import {
  QueryAdminVendorsDto,
  UpdateVendorFeaturedDto,
  UpdateVendorOperationDto,
  UpdateVendorProfileDto,
} from './dto/index.js';
import { type AdminVendorDetail } from './vendor.mapper.js';
import {
  ApiAdminVendors,
  ApiGetAdminVendorById,
  ApiGetAdminVendors,
  ApiUpdateVendorFeatured,
  ApiUpdateVendorOperation,
  ApiUpdateVendorProfile,
} from './vendors.openapi.js';
import { VendorsService, type PaginatedResult } from './vendors.service.js';

@ApiAdminVendors()
@UseGuards(PoliciesGuard)
@CheckPolicies((ability) => ability.can('manage', 'all'))
@Controller({ path: 'admin/vendors', version: '1' })
export class AdminVendorsController {
  constructor(@Inject(VendorsService) private readonly service: VendorsService) {}

  @Get()
  @ApiGetAdminVendors()
  @ApiQuery({ type: QueryAdminVendorsDto })
  async listVendors(
    @Query(new ZodValidationPipe(QueryAdminVendorsDto)) query: QueryAdminVendorsDto,
    @CurrentUser() user: AuthContext,
  ): Promise<PaginatedResult<AdminVendorDetail>> {
    return this.service.getVendorsForAdmin(query, user.id);
  }

  @Get(':id')
  @ApiGetAdminVendorById()
  @ApiParam({ name: 'id', type: String, required: true, format: 'uuid' })
  async getVendorById(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthContext,
  ): Promise<AdminVendorDetail> {
    const data = await this.service.getVendorByIdForAdmin(id, user.id);
    return data;
  }

  @Patch(':id/profile')
  @ApiUpdateVendorProfile()
  @ApiBody({ type: UpdateVendorProfileDto })
  @ApiParam({ name: 'id', type: String, required: true, format: 'uuid' })
  async updateProfile(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthContext,
    @Body(new ZodValidationPipe(UpdateVendorProfileDto)) dto: UpdateVendorProfileDto,
  ): Promise<AdminVendorDetail> {
    const data = await this.service.updateProfile(id, user.id, dto);
    return data;
  }

  @Patch(':id/operation')
  @ApiUpdateVendorOperation()
  @ApiBody({ type: UpdateVendorOperationDto })
  @ApiParam({ name: 'id', type: String, required: true, format: 'uuid' })
  async updateOperation(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthContext,
    @Body(new ZodValidationPipe(UpdateVendorOperationDto)) dto: UpdateVendorOperationDto,
  ): Promise<AdminVendorDetail> {
    const data = await this.service.updateOperation(id, user.id, dto);
    return data;
  }

  @Patch(':id/featured')
  @ApiUpdateVendorFeatured()
  @ApiBody({ type: UpdateVendorFeaturedDto })
  @ApiParam({ name: 'id', type: String, required: true, format: 'uuid' })
  async updateFeatured(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthContext,
    @Body(new ZodValidationPipe(UpdateVendorFeaturedDto)) dto: UpdateVendorFeaturedDto,
  ): Promise<AdminVendorDetail> {
    const data = await this.service.updateFeatured(id, user.id, dto);
    return data;
  }
}
