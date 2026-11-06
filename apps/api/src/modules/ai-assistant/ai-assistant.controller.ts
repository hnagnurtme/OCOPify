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
  ApiSendAiMessage,
} from './ai-assistant.openapi.js';
import { AiAssistantService } from './ai-assistant.service.js';
import {
  AiAssistantMessageResponseDto,
  AiAssistantStatusResponseDto,
  SendAiMessageDto,
} from './dto/ai-assistant.dto.js';

@ApiAiAssistant()
@Controller('ai-assistant')
export class AiAssistantController {
  constructor(private readonly service: AiAssistantService) {}

  @Get('status')
  @Public()
  @ApiGetAiAssistantStatus()
  getStatus(@CurrentUser() user?: AuthContext): AiAssistantStatusResponseDto {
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
