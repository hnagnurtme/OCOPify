import {
  Body,
  Controller,
  Delete,
  HttpCode,
  HttpStatus,
  Inject,
  Param,
  ParseUUIDPipe,
  Post,
  UseGuards,
} from '@nestjs/common';
import { ApiBody, ApiParam } from '@nestjs/swagger';

import { CurrentUser, type AuthContext } from '@/common/index.js';
import { CheckPolicies, PoliciesGuard } from '@/core/guards/index.js';

import { CreateVendorSuspensionDto, LiftVendorSuspensionDto } from './dto/index.js';
import {
  ApiAdminVendorSuspensions,
  ApiLiftVendorSuspension,
  ApiSuspendVendor,
} from './vendor-suspensions.openapi.js';
import type {
  VendorSuspensionLiftView,
  VendorSuspensionView,
} from './vendor-suspensions.response.js';
import { VendorSuspensionsService } from './vendor-suspensions.service.js';

/**
 * `/api/v1/admin/vendors/:id/suspension` — the shop lock of `/admin/operations`
 * (plan/09 §3.3). A singular sub-resource: a shop has at most one open
 * suspension, so `POST` opens it and `DELETE` lifts it.
 *
 * `manage all` at class level: the question only PLATFORM_ADMIN answers yes to
 * (DR-0041, DR-0018).
 */
@ApiAdminVendorSuspensions()
@UseGuards(PoliciesGuard)
@CheckPolicies((ability) => ability.can('manage', 'all'))
@Controller({ path: 'admin/vendors', version: '1' })
export class AdminVendorSuspensionsController {
  constructor(
    @Inject(VendorSuspensionsService) private readonly service: VendorSuspensionsService,
  ) {}

  @Post(':id/suspension')
  @HttpCode(HttpStatus.CREATED)
  @ApiSuspendVendor()
  @ApiBody({ type: CreateVendorSuspensionDto })
  @ApiParam({ name: 'id', type: String, required: true, format: 'uuid' })
  async suspend(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthContext,
    @Body() dto: CreateVendorSuspensionDto,
  ): Promise<VendorSuspensionView> {
    return this.service.suspend(id, user.id, dto);
  }

  @Delete(':id/suspension')
  @HttpCode(HttpStatus.OK)
  @ApiLiftVendorSuspension()
  @ApiBody({ type: LiftVendorSuspensionDto, required: false })
  @ApiParam({ name: 'id', type: String, required: true, format: 'uuid' })
  async lift(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthContext,
    @Body() dto: LiftVendorSuspensionDto,
  ): Promise<VendorSuspensionLiftView> {
    return this.service.lift(id, user.id, dto);
  }
}
