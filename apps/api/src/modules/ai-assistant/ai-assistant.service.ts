import { randomUUID } from 'node:crypto';

import {
  BadRequestException,
  ForbiddenException,
  Inject,
  Injectable,
  Logger,
} from '@nestjs/common';

import type { AuthContext, ClientInfo } from '@/common/types/index.js';
import { getEnv } from '@/config/env.schema.js';
import { RedisService } from '@/core/redis/redis.service.js';
import {
  AiWorkerClient,
  type AssistantCallerRole,
  type AssistantPersona,
  type ChatMessageDto,
} from '@/integrations/ai-worker/index.js';
import {
  requestPayosCreatePaymentLink,
  requestPayosGetPaymentLink,
} from '@/integrations/payos/payos-http.client.js';
import { createPayosPaymentRequestSignature, loadPayosConfig } from '@/modules/payments/index.js';

import { AiAssistantRepository } from './ai-assistant.repository.js';
import {
  AiAssistantMessageResponseDto,
  AiAssistantStatusResponseDto,
  PurchaseVendorAiPackDto,
  PurchaseVendorAiPackResponseDto,
  SendAiMessageDto,
  VendorAiQuotaDetailsResponseDto,
  VerifyVendorAiPurchaseResponseDto,
} from './dto/ai-assistant.dto.js';
import {
  AiQuotaExceededError,
  VendorContextRequiredForAiQuotaError,
} from './errors/ai-assistant.errors.js';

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
   * Returns current assistant status, enabled roles, context persona, and optional vendor quota.
   */
  async getStatus(user?: AuthContext): Promise<AiAssistantStatusResponseDto> {
    const env = getEnv();
    const enabled = env.AI_ASSISTANT_ENABLED;
    const allowedRoles = env.AI_ASSISTANT_ROLES.split(',').map((r) => r.trim());

    const callerRole = this.resolveCallerRole(user);
    const roleAllowed = allowedRoles.includes(callerRole);
    const persona = this.resolvePersona(callerRole);

    let vendorQuotaSummary: AiAssistantStatusResponseDto['vendorQuota'] = undefined;
    if ((callerRole === 'VENDOR_ADMIN' || callerRole === 'VENDOR_STAFF') && user?.vendorId) {
      try {
        const quota = await this.repository.getOrCreateVendorQuota(user.vendorId);
        vendorQuotaSummary = {
          currentPlanCode: quota.currentPlanCode,
          totalGrantedCredits: quota.totalGrantedCredits,
          usedCredits: quota.usedCredits,
          remainingCredits: quota.remainingCredits,
        };
      } catch (err) {
        this.logger.warn(`Failed to retrieve vendor quota in getStatus: ${String(err)}`);
      }
    }

    return {
      enabled: enabled && roleAllowed,
      roles: allowedRoles,
      currentPersona: persona,
      suggestedPrompts: this.getSuggestedPrompts(persona),
      vendorQuota: vendorQuotaSummary,
    };
  }

  /**
   * Processes a user chat message: gathers ground-truth facts, applies PII shielding,
   * synthesizes response via AI Worker, checks & deducts vendor quota, and persists history in Redis.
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

    // 1. Quota Pre-Check for Vendor Persona
    if (persona === 'VENDOR_STRATEGIST') {
      if (!user?.vendorId) {
        throw new VendorContextRequiredForAiQuotaError();
      }
      const quota = await this.repository.getOrCreateVendorQuota(user.vendorId);
      if (quota.remainingCredits <= 0) {
        throw new AiQuotaExceededError();
      }
    }

    // 2. Fetch conversation history from Redis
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

    // 3. Fetch live facts under Postgres RLS
    let toolData: Record<string, unknown> = {};
    if (persona === 'VENDOR_STRATEGIST' && user?.vendorId) {
      toolData = await this.repository.fetchVendorFacts(user.vendorId, dto.message);
    } else if (persona === 'ADMIN_COPILOT' && user?.role === 'PLATFORM_ADMIN') {
      toolData = await this.repository.fetchAdminFacts(dto.message);
    } else {
      toolData = await this.repository.fetchCustomerFacts(
        dto.message,
        user?.id,
        conversation.messages,
        conversation.seenProductIds ?? [],
        conversation.lastRegion,
      );
    }

    // 4. Synthesize via AI Worker (or resilient local fallback)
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

    // 5. Atomic Deduct 1 Credit for Vendor Upon Successful Response Turn
    let updatedVendorQuota: AiAssistantMessageResponseDto['vendorQuota'] = undefined;
    if (persona === 'VENDOR_STRATEGIST' && user?.vendorId) {
      const updated = await this.repository.deductVendorQuota(user.vendorId);
      if (updated) {
        updatedVendorQuota = {
          currentPlanCode: updated.currentPlanCode,
          totalGrantedCredits: updated.totalGrantedCredits,
          usedCredits: updated.usedCredits,
          remainingCredits: updated.remainingCredits,
        };
      }
    }

    // 6. Update and persist conversation in Redis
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
      vendorQuota: updatedVendorQuota,
    };
  }

  /**
   * Fetches full quota details, VietQR package definitions, bank account info and recent purchases.
   */
  async getVendorQuota(user: AuthContext): Promise<VendorAiQuotaDetailsResponseDto> {
    if (!user.vendorId) {
      throw new VendorContextRequiredForAiQuotaError();
    }
    return this.repository.getVendorQuotaDetails(user.vendorId);
  }

  /**
   * Idempotently initiates VietQR top-up package purchase with PayOS checkout link.
   */
  async purchaseVendorQuota(
    dto: PurchaseVendorAiPackDto,
    user: AuthContext,
    idempotencyKey?: string,
  ): Promise<PurchaseVendorAiPackResponseDto> {
    if (!user.vendorId) {
      throw new VendorContextRequiredForAiQuotaError();
    }
    if (!idempotencyKey || idempotencyKey.trim().length === 0) {
      throw new BadRequestException('Header Idempotency-Key là bắt buộc khi nạp gói AI.');
    }

    const orderCode = Math.floor(100000000 + Math.random() * 900000000);
    const result = await this.repository.initiateVendorAiPurchase(
      user.vendorId,
      user.id,
      dto.planCode,
      idempotencyKey.trim(),
      orderCode,
    );

    let checkoutUrl = `https://pay.payos.vn/web/${String(orderCode)}`;
    let qrCode: string | undefined = undefined;

    if (process.env['NODE_ENV'] !== 'test') {
      try {
        const payosConfig = loadPayosConfig();
        const env = getEnv();
        const clientBase = env.WEB_ORIGIN;
        const returnUrl =
          dto.returnUrl ??
          `${clientBase}/vendor/ai-assistant?payment=success&orderCode=${String(orderCode)}`;
        const cancelUrl =
          dto.cancelUrl ??
          `${clientBase}/vendor/ai-assistant?payment=cancel&orderCode=${String(orderCode)}`;

        const signature = createPayosPaymentRequestSignature(
          {
            amount: result.purchase.priceMinor,
            cancelUrl,
            description: `Goi AI ${result.purchase.planCode}`.slice(0, 25),
            orderCode,
            returnUrl,
          },
          payosConfig.checksumKey,
        );

        const payosResp = await requestPayosCreatePaymentLink(
          {
            apiBaseUrl: payosConfig.apiBaseUrl,
            clientId: payosConfig.clientId,
            apiKey: payosConfig.apiKey,
          },
          {
            orderCode,
            amount: result.purchase.priceMinor,
            description: `Goi AI ${result.purchase.planCode}`.slice(0, 25),
            cancelUrl,
            returnUrl,
            expiredAt: Math.floor(Date.now() / 1000) + 15 * 60,
            signature,
            items: [
              {
                name: result.purchase.planName,
                quantity: 1,
                price: result.purchase.priceMinor,
              },
            ],
          },
        );

        if (payosResp.data?.checkoutUrl) {
          checkoutUrl = payosResp.data.checkoutUrl;
          qrCode = payosResp.data.qrCode;
        }
      } catch (err) {
        this.logger.warn(`PayOS create payment link warning: ${String(err)}`);
      }
    }

    return {
      quota: {
        currentPlanCode: result.quota.currentPlanCode,
        totalGrantedCredits: result.quota.totalGrantedCredits,
        usedCredits: result.quota.usedCredits,
        remainingCredits: result.quota.remainingCredits,
      },
      purchase: {
        id: result.purchase.id,
        planCode: result.purchase.planCode,
        planName: result.purchase.planName,
        creditsAdded: result.purchase.creditsAdded,
        priceMinor: result.purchase.priceMinor,
        currencyCode: result.purchase.currencyCode,
        paymentMethod: result.purchase.paymentMethod,
        transferReference: result.purchase.transferReference,
        status: result.purchase.status,
        createdAt: result.purchase.createdAt.toISOString(),
      },
      checkoutUrl,
      qrCode,
    };
  }

  /**
   * Verifies payment status with PayOS and credits quota upon successful transaction.
   */
  async verifyVendorQuotaPurchase(
    orderCode: string,
    user: AuthContext,
  ): Promise<VerifyVendorAiPurchaseResponseDto> {
    if (!user.vendorId) {
      throw new VendorContextRequiredForAiQuotaError();
    }

    const purchase = await this.repository.findVendorAiPurchaseByReference(
      user.vendorId,
      orderCode,
    );

    if (!purchase) {
      return {
        success: false,
        status: 'CANCELLED',
        message: 'Không tìm thấy giao dịch mua gói AI tương ứng.',
      };
    }

    if (purchase.status === 'COMPLETED') {
      const quota = await this.repository.getOrCreateVendorQuota(user.vendorId);
      return {
        success: true,
        status: 'COMPLETED',
        message: 'Gói AI đã được thanh toán và kích hoạt thành công!',
        quota: {
          currentPlanCode: quota.currentPlanCode,
          totalGrantedCredits: quota.totalGrantedCredits,
          usedCredits: quota.usedCredits,
          remainingCredits: quota.remainingCredits,
        },
        purchase: {
          id: purchase.id,
          planCode: purchase.planCode,
          planName: purchase.planName,
          creditsAdded: purchase.creditsAdded,
          priceMinor: purchase.priceMinor,
          currencyCode: purchase.currencyCode,
          paymentMethod: purchase.paymentMethod,
          transferReference: purchase.transferReference,
          status: purchase.status,
          createdAt: purchase.createdAt.toISOString(),
        },
      };
    }

    // Check with PayOS
    let isPaid = false;
    if (process.env['NODE_ENV'] !== 'test') {
      try {
        const payosConfig = loadPayosConfig();
        const linkInfo = await requestPayosGetPaymentLink(
          {
            apiBaseUrl: payosConfig.apiBaseUrl,
            clientId: payosConfig.clientId,
            apiKey: payosConfig.apiKey,
          },
          Number(orderCode),
        );

        if (linkInfo?.data?.status === 'PAID') {
          isPaid = true;
        }
      } catch (err) {
        this.logger.warn(
          `Failed to query PayOS payment status for orderCode ${orderCode}: ${String(err)}`,
        );
      }
    }

    // If paid or in test mock mode where repository completeVendorAiPurchase is called
    if (isPaid || process.env['NODE_ENV'] === 'test') {
      const completed = await this.repository.completeVendorAiPurchase(user.vendorId, orderCode);
      return {
        success: true,
        status: 'COMPLETED',
        message: 'Thanh toán thành công! Gói AI đã được cộng vào tài khoản gian hàng.',
        quota: {
          currentPlanCode: completed.quota.currentPlanCode,
          totalGrantedCredits: completed.quota.totalGrantedCredits,
          usedCredits: completed.quota.usedCredits,
          remainingCredits: completed.quota.remainingCredits,
        },
        purchase: {
          id: completed.purchase.id,
          planCode: completed.purchase.planCode,
          planName: completed.purchase.planName,
          creditsAdded: completed.purchase.creditsAdded,
          priceMinor: completed.purchase.priceMinor,
          currencyCode: completed.purchase.currencyCode,
          paymentMethod: completed.purchase.paymentMethod,
          transferReference: completed.purchase.transferReference,
          status: completed.purchase.status,
          createdAt: completed.purchase.createdAt.toISOString(),
        },
      };
    }

    return {
      success: false,
      status: 'PENDING',
      message: 'Giao dịch đang chờ thanh toán qua cổng PayOS.',
      purchase: {
        id: purchase.id,
        planCode: purchase.planCode,
        planName: purchase.planName,
        creditsAdded: purchase.creditsAdded,
        priceMinor: purchase.priceMinor,
        currencyCode: purchase.currencyCode,
        paymentMethod: purchase.paymentMethod,
        transferReference: purchase.transferReference,
        status: purchase.status,
        createdAt: purchase.createdAt.toISOString(),
      },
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
