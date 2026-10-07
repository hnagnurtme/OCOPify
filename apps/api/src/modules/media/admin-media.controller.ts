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
  Post,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';

import { CurrentUser, type AuthContext } from '@/common/index.js';
import { CheckPolicies, PoliciesGuard } from '@/core/guards/index.js';

import { ConfirmMediaUploadDto } from './dto/confirm-media-upload.dto.js';
import { CreateMediaUploadDto } from './dto/create-media-upload.dto.js';
import { type MediaAssetResponse } from './media.mapper.js';
import {
  ApiConfirmMediaUpload,
  ApiCreateMediaUpload,
  ApiDeleteMediaById,
  ApiGetMediaById,
} from './media.openapi.js';
import { MediaService, type PresignedUploadResponse } from './media.service.js';

@ApiTags('admin/media')
@ApiBearerAuth()
@UseGuards(PoliciesGuard)
@CheckPolicies((ability) => ability.can('manage', 'all'))
@Controller({ path: 'admin/media', version: '1' })
export class AdminMediaController {
  constructor(
    @Inject(MediaService)
    private readonly mediaService: MediaService,
  ) {}

  @Post('uploads')
  @HttpCode(HttpStatus.CREATED)
  @ApiCreateMediaUpload()
  async createUpload(
    @CurrentUser() user: AuthContext,
    @Body() dto: CreateMediaUploadDto,
  ): Promise<{ data: PresignedUploadResponse }> {
    const result = await this.mediaService.createUpload(user.id, dto);
    return { data: result };
  }

  @Post(':id/confirmation')
  @HttpCode(HttpStatus.OK)
  @ApiConfirmMediaUpload()
  async confirmUpload(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthContext,
    @Body() dto: ConfirmMediaUploadDto,
  ): Promise<{ data: MediaAssetResponse }> {
    const result = await this.mediaService.confirmUpload(id, user.id, dto);
    return { data: result };
  }

  @Get(':id')
  @ApiGetMediaById()
  async getById(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthContext,
  ): Promise<{ data: MediaAssetResponse }> {
    const result = await this.mediaService.getById(id, user.id);
    return { data: result };
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiDeleteMediaById()
  async deleteById(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthContext,
  ): Promise<void> {
    await this.mediaService.deleteById(id, user.id);
  }
}
