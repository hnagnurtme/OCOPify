import { BadRequestException } from '@nestjs/common';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { AuthContext } from '@/common/types/index.js';
import type { RedisService } from '@/core/redis/redis.service.js';
import type { AiWorkerClient } from '@/integrations/ai-worker/index.js';
import type { AiAssistantRepository } from '@/modules/ai-assistant/ai-assistant.repository.js';
import { AiAssistantService } from '@/modules/ai-assistant/ai-assistant.service.js';
import {
  AiQuotaExceededError,
  VendorContextRequiredForAiQuotaError,
} from '@/modules/ai-assistant/errors/ai-assistant.errors.js';

/*
 * The service reads `getEnv()` directly, which validates the whole process
 * environment. Unit tests run without a .env (CI), so pin the three values the
 * service reads instead of requiring database URLs and secrets it never uses.
 */
vi.mock('@/config/env.schema.js', () => ({
  getEnv: () => ({
    AI_ASSISTANT_ENABLED: true,
    AI_ASSISTANT_ROLES: 'PUBLIC,CUSTOMER,VENDOR_ADMIN,VENDOR_STAFF,PLATFORM_ADMIN',
    WEB_ORIGIN: 'http://localhost:5173',
  }),
}));

describe('AiAssistantService - Quota and Monetization', () => {
  let service: AiAssistantService;
  let repository: Partial<AiAssistantRepository>;
  let aiWorkerClient: Partial<AiWorkerClient>;
  let redis: Partial<RedisService>;

  const vendorUser: AuthContext = {
    id: 'user-vendor-1',
    email: 'vendor1@ocopify.test',
    role: 'VENDOR_ADMIN',
    vendorId: 'vendor-uuid-1',
    jti: 'jti-vendor-1',
  };

  const customerUser: AuthContext = {
    id: 'user-customer-1',
    email: 'customer1@ocopify.test',
    role: 'CUSTOMER',
    jti: 'jti-customer-1',
  };

  beforeEach(() => {
    vi.stubEnv('AI_ASSISTANT_ENABLED', 'true');
    vi.stubEnv('AI_ASSISTANT_ROLES', 'PUBLIC,CUSTOMER,VENDOR_ADMIN,VENDOR_STAFF,PLATFORM_ADMIN');

    repository = {
      fetchCustomerFacts: vi.fn().mockResolvedValue({ products: [] }),
      fetchVendorFacts: vi.fn().mockResolvedValue({ today_orders: 5 }),
      fetchAdminFacts: vi.fn().mockResolvedValue({ today_gmv: 1000000 }),
      getOrCreateVendorQuota: vi.fn().mockResolvedValue({
        id: 'quota-1',
        vendorId: 'vendor-uuid-1',
        currentPlanCode: 'FREE_STARTER',
        totalGrantedCredits: 10,
        usedCredits: 0,
        remainingCredits: 10,
        createdAt: new Date(),
        updatedAt: new Date(),
      }),
      deductVendorQuota: vi.fn().mockResolvedValue({
        id: 'quota-1',
        vendorId: 'vendor-uuid-1',
        currentPlanCode: 'FREE_STARTER',
        totalGrantedCredits: 10,
        usedCredits: 1,
        remainingCredits: 9,
        createdAt: new Date(),
        updatedAt: new Date(),
      }),
      getVendorQuotaDetails: vi.fn().mockResolvedValue({
        quota: {
          currentPlanCode: 'FREE_STARTER',
          totalGrantedCredits: 10,
          usedCredits: 1,
          remainingCredits: 9,
        },
        packages: [],
        bankAccount: {
          bankName: 'MBBank',
          bankCode: 'MB',
          accountNumber: '090123456789',
          accountHolder: 'CONG TY CO PHAN OCOPIFY VIET NAM',
        },
        recentPurchases: [],
      }),
      initiateVendorAiPurchase: vi.fn().mockResolvedValue({
        quota: {
          id: 'quota-1',
          vendorId: 'vendor-uuid-1',
          currentPlanCode: 'FREE_STARTER',
          totalGrantedCredits: 10,
          usedCredits: 1,
          remainingCredits: 9,
          createdAt: new Date(),
          updatedAt: new Date(),
        },
        purchase: {
          id: 'purchase-1',
          vendorId: 'vendor-uuid-1',
          purchasedByUserId: 'user-vendor-1',
          planCode: 'AI_PACK_100',
          planName: 'Gói Tiêu Chuẩn',
          creditsAdded: 100,
          priceMinor: 129000,
          currencyCode: 'VND',
          paymentMethod: 'VIETQR',
          transferReference: '123456789',
          status: 'PENDING',
          idempotencyKey: 'idemp-key-1',
          createdAt: new Date('2026-11-06T12:00:00Z'),
        },
        isNew: true,
      }),
      findVendorAiPurchaseByReference: vi.fn().mockResolvedValue({
        id: 'purchase-1',
        vendorId: 'vendor-uuid-1',
        purchasedByUserId: 'user-vendor-1',
        planCode: 'AI_PACK_100',
        planName: 'Gói Tiêu Chuẩn',
        creditsAdded: 100,
        priceMinor: 129000,
        currencyCode: 'VND',
        paymentMethod: 'VIETQR',
        transferReference: '123456789',
        status: 'PENDING',
        idempotencyKey: 'idemp-key-1',
        createdAt: new Date('2026-11-06T12:00:00Z'),
      }),
      completeVendorAiPurchase: vi.fn().mockResolvedValue({
        quota: {
          id: 'quota-1',
          vendorId: 'vendor-uuid-1',
          currentPlanCode: 'AI_PACK_100',
          totalGrantedCredits: 110,
          usedCredits: 1,
          remainingCredits: 109,
          createdAt: new Date(),
          updatedAt: new Date(),
        },
        purchase: {
          id: 'purchase-1',
          vendorId: 'vendor-uuid-1',
          purchasedByUserId: 'user-vendor-1',
          planCode: 'AI_PACK_100',
          planName: 'Gói Tiêu Chuẩn',
          creditsAdded: 100,
          priceMinor: 129000,
          currencyCode: 'VND',
          paymentMethod: 'VIETQR',
          transferReference: '123456789',
          status: 'COMPLETED',
          idempotencyKey: 'idemp-key-1',
          createdAt: new Date('2026-11-06T12:00:00Z'),
        },
      }),
      cancelVendorAiPurchase: vi.fn().mockResolvedValue({
        id: 'purchase-1',
        vendorId: 'vendor-uuid-1',
        purchasedByUserId: 'user-vendor-1',
        planCode: 'AI_PACK_100',
        planName: 'Gói Tiêu Chuẩn',
        creditsAdded: 100,
        priceMinor: 129000,
        currencyCode: 'VND',
        paymentMethod: 'VIETQR',
        transferReference: '123456789',
        status: 'CANCELLED',
        idempotencyKey: 'idemp-key-1',
        createdAt: new Date('2026-11-06T12:00:00Z'),
      }),
      purchaseVendorAiPackage: vi.fn().mockResolvedValue({
        quota: {
          id: 'quota-1',
          vendorId: 'vendor-uuid-1',
          currentPlanCode: 'AI_PACK_100',
          totalGrantedCredits: 110,
          usedCredits: 1,
          remainingCredits: 109,
          createdAt: new Date(),
          updatedAt: new Date(),
        },
        purchase: {
          id: 'purchase-1',
          vendorId: 'vendor-uuid-1',
          purchasedByUserId: 'user-vendor-1',
          planCode: 'AI_PACK_100',
          planName: 'Gói Tiêu Chuẩn',
          creditsAdded: 100,
          priceMinor: 129000,
          currencyCode: 'VND',
          paymentMethod: 'VIETQR',
          transferReference: 'OCOP-AI-20261106-123456',
          status: 'COMPLETED',
          idempotencyKey: 'idemp-key-1',
          createdAt: new Date('2026-11-06T12:00:00Z'),
        },
      }),
    };

    aiWorkerClient = {
      synthesize: vi.fn().mockResolvedValue({
        answer_markdown: 'Xin chào, đây là báo cáo của bạn.',
        suggested_prompts: ['Gợi ý tiếp theo'],
        cards: [],
        citations: [],
        is_fallback: false,
      }),
    };

    redis = {
      get: vi.fn().mockResolvedValue(null),
      setWithTtl: vi.fn().mockResolvedValue(undefined),
    };

    service = new AiAssistantService(
      repository as AiAssistantRepository,
      aiWorkerClient as AiWorkerClient,
      redis as RedisService,
    );
  });

  describe('Customer AI Concierge (Free Tier)', () => {
    it('allows customers to send messages without checking or deducting vendor quota', async () => {
      const result = await service.sendMessage({ message: 'Tìm trà tía tô' }, customerUser);

      expect(result.answerMarkdown).toBe('Xin chào, đây là báo cáo của bạn.');
      expect(result.vendorQuota).toBeUndefined();
      expect(repository.getOrCreateVendorQuota).not.toHaveBeenCalled();
      expect(repository.deductVendorQuota).not.toHaveBeenCalled();
      expect(aiWorkerClient.synthesize).toHaveBeenCalledTimes(1);
    });
  });

  describe('Vendor AI Strategist (Quota Enforcement)', () => {
    it('throws VendorContextRequiredForAiQuotaError if user has no vendorId', async () => {
      const userWithoutVendor: AuthContext = {
        id: 'u-1',
        email: 'v@test.com',
        role: 'VENDOR_ADMIN',
        jti: 'jti-1',
      };

      await expect(
        service.sendMessage({ message: 'Báo cáo doanh số' }, userWithoutVendor),
      ).rejects.toThrow(VendorContextRequiredForAiQuotaError);

      expect(aiWorkerClient.synthesize).not.toHaveBeenCalled();
    });

    it('blocks request and throws AiQuotaExceededError when remainingCredits is 0', async () => {
      vi.mocked(repository.getOrCreateVendorQuota!).mockResolvedValueOnce({
        id: 'quota-0',
        vendorId: 'vendor-uuid-1',
        currentPlanCode: 'FREE_STARTER',
        totalGrantedCredits: 10,
        usedCredits: 10,
        remainingCredits: 0,
        createdAt: new Date(),
        updatedAt: new Date(),
      });

      await expect(
        service.sendMessage({ message: 'Báo cáo doanh số' }, vendorUser),
      ).rejects.toThrow(AiQuotaExceededError);

      expect(aiWorkerClient.synthesize).not.toHaveBeenCalled();
      expect(repository.deductVendorQuota).not.toHaveBeenCalled();
    });

    it('successfully calls AI worker and deducts 1 credit when remainingCredits > 0', async () => {
      const result = await service.sendMessage({ message: 'Báo cáo doanh số' }, vendorUser);

      expect(aiWorkerClient.synthesize).toHaveBeenCalledTimes(1);
      expect(repository.deductVendorQuota).toHaveBeenCalledWith('vendor-uuid-1');
      expect(result.vendorQuota).toEqual({
        currentPlanCode: 'FREE_STARTER',
        totalGrantedCredits: 10,
        usedCredits: 1,
        remainingCredits: 9,
      });
    });
  });

  describe('getStatus', () => {
    it('returns vendorQuota in status when caller is vendor', async () => {
      const status = await service.getStatus(vendorUser);

      expect(status.enabled).toBe(true);
      expect(status.currentPersona).toBe('VENDOR_STRATEGIST');
      expect(status.vendorQuota).toEqual({
        currentPlanCode: 'FREE_STARTER',
        totalGrantedCredits: 10,
        usedCredits: 0,
        remainingCredits: 10,
      });
    });

    it('does not query vendorQuota when caller is customer', async () => {
      const status = await service.getStatus(customerUser);

      expect(status.enabled).toBe(true);
      expect(status.currentPersona).toBe('CUSTOMER_CONCIERGE');
      expect(status.vendorQuota).toBeUndefined();
      expect(repository.getOrCreateVendorQuota).not.toHaveBeenCalled();
    });
  });

  describe('Vendor VietQR Package Purchase', () => {
    it('requires Idempotency-Key header', async () => {
      await expect(
        service.purchaseVendorQuota({ planCode: 'AI_PACK_100' }, vendorUser, ''),
      ).rejects.toThrow(BadRequestException);
    });

    it('successfully initiates package purchase and returns pending purchase with PayOS checkout details', async () => {
      const result = await service.purchaseVendorQuota(
        { planCode: 'AI_PACK_100' },
        vendorUser,
        'idemp-key-1',
      );

      expect(repository.initiateVendorAiPurchase).toHaveBeenCalledWith(
        'vendor-uuid-1',
        'user-vendor-1',
        'AI_PACK_100',
        'idemp-key-1',
        expect.any(Number),
      );
      expect(result.purchase.planCode).toBe('AI_PACK_100');
      expect(result.purchase.creditsAdded).toBe(100);
      expect(result.purchase.status).toBe('PENDING');
      expect(result.checkoutUrl).toBeDefined();
    });

    it('verifies pending purchase and completes crediting', async () => {
      const result = await service.verifyVendorQuotaPurchase('123456789', vendorUser);

      expect(repository.findVendorAiPurchaseByReference).toHaveBeenCalledWith(
        'vendor-uuid-1',
        '123456789',
      );
      expect(result.success).toBe(true);
      expect(result.status).toBe('COMPLETED');
      expect(result.quota?.remainingCredits).toBe(109);
      expect(result.purchase?.status).toBe('COMPLETED');
    });
  });
});
