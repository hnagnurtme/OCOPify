import {
  Body,
  Controller,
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

import { CurrentUser, type AuthContext } from '@/common/index.js';
import { CheckPolicies, PoliciesGuard } from '@/core/guards/index.js';

import {
  QueryAdminUsersDto,
  UpdateUserDeskDto,
  UpdateUserRoleDto,
  UpdateUserStatusDto,
} from './dto/index.js';
import {
  ApiAdminUsers,
  ApiGetAdminUser,
  ApiListAdminUsers,
  ApiRevealUserPhone,
  ApiTriggerUserPasswordReset,
  ApiUpdateUserDesk,
  ApiUpdateUserRole,
  ApiUpdateUserStatus,
} from './users.openapi.js';
import type { AdminUserDetail, AdminUserSummary, RevealedPhone } from './users.response.js';
import { UsersService, type PaginatedResult } from './users.service.js';

/**
 * `manage all`, not `manage User`: a vendor member holds `read User` with a
 * condition, and CASL drops the condition when asked by type alone, so
 * `can('read', 'User')` is true for every shop staff member (DR-0011).
 */
@ApiAdminUsers()
@UseGuards(PoliciesGuard)
@CheckPolicies((ability) => ability.can('manage', 'all'))
@Controller({ path: 'admin/users', version: '1' })
export class AdminUsersController {
  constructor(@Inject(UsersService) private readonly service: UsersService) {}

  @Get()
  @ApiListAdminUsers()
  @ApiQuery({ type: QueryAdminUsersDto })
  async list(@Query() query: QueryAdminUsersDto): Promise<PaginatedResult<AdminUserSummary>> {
    return this.service.list(query);
  }

  @Get(':id')
  @ApiGetAdminUser()
  @ApiParam({ name: 'id', type: String, required: true, format: 'uuid' })
  async getById(@Param('id', ParseUUIDPipe) id: string): Promise<AdminUserDetail> {
    return this.service.getById(id);
  }

  @Patch(':id/status')
  @ApiUpdateUserStatus()
  @ApiBody({ type: UpdateUserStatusDto })
  @ApiParam({ name: 'id', type: String, required: true, format: 'uuid' })
  async updateStatus(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthContext,
    @Body() dto: UpdateUserStatusDto,
  ): Promise<AdminUserDetail> {
    return this.service.updateStatus(id, user.id, dto);
  }

  @Patch(':id/role')
  @ApiUpdateUserRole()
  @ApiBody({ type: UpdateUserRoleDto })
  @ApiParam({ name: 'id', type: String, required: true, format: 'uuid' })
  async updateRole(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthContext,
    @Body() dto: UpdateUserRoleDto,
  ): Promise<AdminUserDetail> {
    return this.service.updateRole(id, user.id, dto);
  }

  @Patch(':id/desk')
  @ApiUpdateUserDesk()
  @ApiBody({ type: UpdateUserDeskDto })
  @ApiParam({ name: 'id', type: String, required: true, format: 'uuid' })
  async updateDesk(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthContext,
    @Body() dto: UpdateUserDeskDto,
  ): Promise<AdminUserDetail> {
    return this.service.updateDesk(id, user.id, dto);
  }

  @Post(':id/reveal-phone')
  @HttpCode(HttpStatus.OK)
  @ApiRevealUserPhone()
  @ApiParam({ name: 'id', type: String, required: true, format: 'uuid' })
  async revealPhone(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthContext,
  ): Promise<RevealedPhone> {
    return this.service.revealPhone(id, user.id);
  }

  @Post(':id/password-reset')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiTriggerUserPasswordReset()
  @ApiParam({ name: 'id', type: String, required: true, format: 'uuid' })
  async triggerPasswordReset(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthContext,
  ): Promise<void> {
    await this.service.triggerPasswordReset(id, user.id);
  }
}
