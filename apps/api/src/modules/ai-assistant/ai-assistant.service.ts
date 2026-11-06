import { randomUUID } from 'node:crypto';

import { ForbiddenException, Inject, Injectable, Logger } from '@nestjs/common';

import type { AuthContext, ClientInfo } from '@/common/types/index.js';
import { getEnv } from '@/config/env.schema.js';
import { RedisService } from '@/core/redis/redis.service.js';
import {
  AiWorkerClient,
  type AssistantCallerRole,
  type AssistantPersona,
  type ChatMessageDto,
} from '@/integrations/ai-worker/index.js';

import { AiAssistantRepository } from './ai-assistant.repository.js';
import {
  AiAssistantMessageResponseDto,
  AiAssistantStatusResponseDto,
  SendAiMessageDto,
} from './dto/ai-assistant.dto.js';

const CONVERSATION_TTL_SECONDS = 7 * 24 * 60 * 60; // 7 days in Redis

interface StoredConversation {
  conversationId: string;
  ownerScope: string;
  persona: AssistantPersona;
  messages: ChatMessageDto[];
  seenProductIds?: string[];
  lastRegion?: 'NORTH' | 'CENTRAL' | 'SOUTH';
}

@Injectable()
export class AiAssistantService {
  private readonly logger = new Logger(AiAssistantService.name);

  constructor(
    @Inject(AiAssistantRepository) private readonly repository: AiAssistantRepository,
    @Inject(AiWorkerClient) private readonly aiWorkerClient: AiWorkerClient,
    @Inject(RedisService) private readonly redis: RedisService,
  ) {}

  private resolveCallerRole(user?: AuthContext): AssistantCallerRole {
    if (!user) return 'PUBLIC';
    return user.role;
  }

  private resolvePersona(
    role: AssistantCallerRole,
    requestedPersona?: AssistantPersona,
  ): AssistantPersona {
    if (requestedPersona) return requestedPersona;

    switch (role) {
      case 'PLATFORM_ADMIN':
        return 'ADMIN_COPILOT';
      case 'VENDOR_ADMIN':
      case 'VENDOR_STAFF':
        return 'VENDOR_STRATEGIST';
      case 'CUSTOMER':
      case 'PUBLIC':
      default:
        return 'CUSTOMER_CONCIERGE';
    }
  }

  private resolveOwnerScope(user?: AuthContext, clientInfo?: ClientInfo): string {
    if (user?.id) {
      return `user:${user.id}`;
    }
    return `visitor:${clientInfo?.ipAddress ?? 'anon'}`;
  }

  private getSuggestedPrompts(persona: AssistantPersona): string[] {
    switch (persona) {
      case 'VENDOR_STRATEGIST':
        return [
          'Tình hình doanh thu và đơn hàng hôm nay',
          'Sản phẩm nào bán chạy nhất tuần qua?',
          'Cảnh báo tồn kho và chiến lược tuần tới',
        ];
      case 'ADMIN_COPILOT':
        return [
          'Tổng quan GMV và quỹ Escrow sàn OCOPify',
          'Danh sách hồ sơ HTX chờ thẩm duyệt',
          'Cảnh báo gian hàng có nguy cơ vi phạm SLA',
        ];
      case 'CUSTOMER_CONCIERGE':
      default:
        return [
          'Tìm đặc sản OCOP 5 sao miền Bắc',
          'Gợi ý quà biếu sức khỏe ý nghĩa',
          'Kiểm tra trạng thái đơn hàng của tôi',
        ];
    }
  }

  /**
   * Returns current assistant status, enabled roles, and context persona.
   */
  getStatus(user?: AuthContext): AiAssistantStatusResponseDto {
    const env = getEnv();
    const enabled = env.AI_ASSISTANT_ENABLED;
    const allowedRoles = env.AI_ASSISTANT_ROLES.split(',').map((r) => r.trim());

    const callerRole = this.resolveCallerRole(user);
    const roleAllowed = allowedRoles.includes(callerRole);
    const persona = this.resolvePersona(callerRole);

    return {
      enabled: enabled && roleAllowed,
      roles: allowedRoles,
      currentPersona: persona,
      suggestedPrompts: this.getSuggestedPrompts(persona),
    };
  }

  /**
   * Processes a user chat message: gathers ground-truth facts, applies PII shielding,
   * synthesizes response via AI Worker, and persists history in Redis.
   */
  async sendMessage(
    dto: SendAiMessageDto,
    user?: AuthContext,
    clientInfo?: ClientInfo,
    idempotencyKey?: string,
  ): Promise<AiAssistantMessageResponseDto> {
    const env = getEnv();
    if (!env.AI_ASSISTANT_ENABLED) {
      throw new ForbiddenException('AI Assistant feature is currently disabled.');
    }

    const callerRole = this.resolveCallerRole(user);
    const allowedRoles = env.AI_ASSISTANT_ROLES.split(',').map((r) => r.trim());
    if (!allowedRoles.includes(callerRole)) {
      throw new ForbiddenException(`AI Assistant is not available for role: ${callerRole}`);
    }

    const persona = this.resolvePersona(callerRole, dto.persona);
    const conversationId = dto.conversationId ?? randomUUID();
    const ownerScope = this.resolveOwnerScope(user, clientInfo);

    // 1. Fetch conversation history from Redis
    const cacheKey = `ai:conv:${ownerScope}:${conversationId}`;
    const rawHistory = await this.redis.get(cacheKey);
    const conversation: StoredConversation = rawHistory
      ? (JSON.parse(rawHistory) as StoredConversation)
      : {
          conversationId,
          ownerScope,
          persona,
          messages: [],
        };

    // 2. Fetch live facts under Postgres RLS
    let toolData: Record<string, unknown> = {};
    if (persona === 'VENDOR_STRATEGIST' && user?.vendorId) {
      toolData = await this.repository.fetchVendorFacts(user.vendorId);
    } else if (persona === 'ADMIN_COPILOT' && user?.role === 'PLATFORM_ADMIN') {
      toolData = await this.repository.fetchAdminFacts();
    } else {
      toolData = await this.repository.fetchCustomerFacts(
        dto.message,
        user?.id,
        conversation.messages,
        conversation.seenProductIds ?? [],
        conversation.lastRegion,
      );
    }

    // 3. Synthesize via AI Worker (or resilient local fallback)
    const synthesisResult = await this.aiWorkerClient.synthesize(
      {
        role: callerRole,
        persona,
        user_message: dto.message,
        conversation_history: conversation.messages.slice(-6), // Keep last 3 turns
        tool_data: toolData,
      },
      idempotencyKey,
    );

    // 4. Update and persist conversation in Redis
    conversation.messages.push(
      { role: 'user', content: dto.message },
      { role: 'assistant', content: synthesisResult.answer_markdown },
    );

    // Track seen products and region context across turns
    const rawProducts = toolData['products'];
    const fetchedProducts: { id?: string }[] = Array.isArray(rawProducts)
      ? (rawProducts as { id?: string }[])
      : [];
    const newProductIds = fetchedProducts
      .map((p) => p.id)
      .filter((id): id is string => typeof id === 'string' && id.length > 0);
    const existingSeen = conversation.seenProductIds ?? [];
    conversation.seenProductIds = Array.from(new Set([...existingSeen, ...newProductIds])).slice(
      -40,
    );

    const regionCode = toolData['searched_region_code'];
    if (regionCode === 'NORTH' || regionCode === 'CENTRAL' || regionCode === 'SOUTH') {
      conversation.lastRegion = regionCode;
    }

    await this.redis.setWithTtl(cacheKey, JSON.stringify(conversation), CONVERSATION_TTL_SECONDS);

    return {
      conversationId,
      answerMarkdown: synthesisResult.answer_markdown,
      suggestedPrompts:
        synthesisResult.suggested_prompts.length > 0
          ? synthesisResult.suggested_prompts
          : this.getSuggestedPrompts(persona),
      cards: synthesisResult.cards,
      citations: synthesisResult.citations,
      isFallback: synthesisResult.is_fallback,
    };
  }

  async getConversation(
    conversationId: string,
    user?: AuthContext,
    clientInfo?: ClientInfo,
  ): Promise<StoredConversation | null> {
    const ownerScope = this.resolveOwnerScope(user, clientInfo);
    const cacheKey = `ai:conv:${ownerScope}:${conversationId}`;
    const raw = await this.redis.get(cacheKey);
    if (!raw) return null;
    return JSON.parse(raw) as StoredConversation;
  }

  async deleteConversation(
    conversationId: string,
    user?: AuthContext,
    clientInfo?: ClientInfo,
  ): Promise<void> {
    const ownerScope = this.resolveOwnerScope(user, clientInfo);
    const cacheKey = `ai:conv:${ownerScope}:${conversationId}`;
    await this.redis.delete(cacheKey);
  }
}
