import {
  Body,
  Controller,
  Delete,
  Get,
  Headers,
  HttpCode,
  HttpStatus,
  Param,
  Post,
} from '@nestjs/common';

import { ClientInfoParam } from '@/common/decorators/client-info.decorator.js';
import { CurrentUser } from '@/common/decorators/current-user.decorator.js';
import { Public } from '@/common/decorators/public.decorator.js';
import type { AuthContext, ClientInfo } from '@/common/types/index.js';

import {
  ApiAiAssistant,
  ApiDeleteAiConversation,
  ApiGetAiAssistantStatus,
  ApiGetVendorAiQuota,
  ApiPurchaseVendorAiPack,
  ApiSendAiMessage,
  ApiVerifyVendorAiPurchase,
} from './ai-assistant.openapi.js';
import { AiAssistantService } from './ai-assistant.service.js';
import {
  AiAssistantMessageResponseDto,
  AiAssistantStatusResponseDto,
  PurchaseVendorAiPackDto,
  PurchaseVendorAiPackResponseDto,
  SendAiMessageDto,
  VendorAiQuotaDetailsResponseDto,
  VerifyVendorAiPurchaseResponseDto,
} from './dto/ai-assistant.dto.js';

@ApiAiAssistant()
@Controller('ai-assistant')
export class AiAssistantController {
  constructor(private readonly service: AiAssistantService) {}

  @Get('status')
  @Public()
  @ApiGetAiAssistantStatus()
  async getStatus(@CurrentUser() user?: AuthContext): Promise<AiAssistantStatusResponseDto> {
    return this.service.getStatus(user);
  }

  @Post('messages')
  @Public()
  @HttpCode(HttpStatus.OK)
  @ApiSendAiMessage()
  async sendMessage(
    @Body() dto: SendAiMessageDto,
    @CurrentUser() user?: AuthContext,
    @ClientInfoParam() clientInfo?: ClientInfo,
    @Headers('idempotency-key') idempotencyKey?: string,
  ): Promise<AiAssistantMessageResponseDto> {
    return this.service.sendMessage(dto, user, clientInfo, idempotencyKey);
  }

  @Get('vendor-quota')
  @ApiGetVendorAiQuota()
  async getVendorQuota(@CurrentUser() user: AuthContext): Promise<VendorAiQuotaDetailsResponseDto> {
    return this.service.getVendorQuota(user);
  }

  @Post('vendor-quota/purchase')
  @HttpCode(HttpStatus.OK)
  @ApiPurchaseVendorAiPack()
  async purchaseVendorQuota(
    @Body() dto: PurchaseVendorAiPackDto,
    @CurrentUser() user: AuthContext,
    @Headers('idempotency-key') idempotencyKey?: string,
  ): Promise<PurchaseVendorAiPackResponseDto> {
    return this.service.purchaseVendorQuota(dto, user, idempotencyKey);
  }

  @Get('vendor-quota/verify/:orderCode')
  @HttpCode(HttpStatus.OK)
  @ApiVerifyVendorAiPurchase()
  async verifyVendorQuota(
    @Param('orderCode') orderCode: string,
    @CurrentUser() user: AuthContext,
  ): Promise<VerifyVendorAiPurchaseResponseDto> {
    return this.service.verifyVendorQuotaPurchase(orderCode, user);
  }

  @Delete('conversations/:id')
  @Public()
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiDeleteAiConversation()
  async deleteConversation(
    @Param('id') conversationId: string,
    @CurrentUser() user?: AuthContext,
    @ClientInfoParam() clientInfo?: ClientInfo,
  ): Promise<void> {
    await this.service.deleteConversation(conversationId, user, clientInfo);
  }
}
