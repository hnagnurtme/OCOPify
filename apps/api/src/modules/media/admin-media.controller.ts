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
import { ApiParam, ApiBearerAuth, ApiBody, ApiTags } from '@nestjs/swagger';
import { ZodValidationPipe } from 'nestjs-zod';

import { ResourceLocation } from '@/common/decorators/resource-location.decorator.js';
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
@ApiBearerAuth('access-token')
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
  @ResourceLocation({ path: '/api/v1/admin/media', nestedProperty: 'asset' })
  @ApiCreateMediaUpload()
  @ApiBody({ type: CreateMediaUploadDto })
  async createUpload(
    @CurrentUser() user: AuthContext,
    @Body(new ZodValidationPipe(CreateMediaUploadDto)) dto: CreateMediaUploadDto,
  ): Promise<PresignedUploadResponse> {
    const result = await this.mediaService.createUpload(user.id, dto);
    return result;
  }

  @Post(':id/confirmation')
  @HttpCode(HttpStatus.OK)
  @ApiConfirmMediaUpload()
  @ApiBody({ type: ConfirmMediaUploadDto })
  @ApiParam({ name: 'id', type: String, required: true, format: 'uuid' })
  async confirmUpload(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthContext,
    @Body(new ZodValidationPipe(ConfirmMediaUploadDto)) dto: ConfirmMediaUploadDto,
  ): Promise<MediaAssetResponse> {
    const result = await this.mediaService.confirmUpload(id, user.id, dto);
    return result;
  }

  @Get(':id')
  @ApiGetMediaById()
  @ApiParam({ name: 'id', type: String, required: true, format: 'uuid' })
  async getById(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthContext,
  ): Promise<MediaAssetResponse> {
    const result = await this.mediaService.getById(id, user.id);
    return result;
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiDeleteMediaById()
  @ApiParam({ name: 'id', type: String, required: true, format: 'uuid' })
  async deleteById(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthContext,
  ): Promise<void> {
    await this.mediaService.deleteById(id, user.id);
  }
}
