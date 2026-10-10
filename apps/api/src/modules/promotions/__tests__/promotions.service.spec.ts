import { beforeEach, describe, expect, it, vi } from 'vitest';

import { type Tx } from '@/core/database/drizzle.module.js';
import { type TransactionManager } from '@/core/database/transaction.manager.js';
import { type ProductCard, type ProductsService } from '@/modules/products/index.js';
import {
  FlashSaleEntryLimitExceededError,
  FlashSaleInvalidDateRangeError,
  FlashSaleOverlapError,
  FlashSaleInvalidStateError,
  FlashSaleNotFoundError,
  FlashSalePriceInvalidError,
  FlashSaleProductDuplicateError,
  FlashSalePublicationEligibilityError,
  FlashSaleProductNotFoundError,
} from '@/modules/promotions/errors/promotion.errors.js';
import {
  type FlashSaleEntity,
  type FlashSaleProductEntity,
} from '@/modules/promotions/promotion.mapper.js';
import {
  type DetailedFlashSaleEntry,
  type PromotionsRepository,
} from '@/modules/promotions/promotions.repository.js';
import { PromotionsService } from '@/modules/promotions/promotions.service.js';

describe('PromotionsService', () => {
  let service: PromotionsService;
  let mockRepo: Partial<PromotionsRepository>;
  let mockProductsService: Partial<ProductsService>;
  let mockTxManager: Partial<TransactionManager>;

  const mockAdminId = 'admin-user-uuid-1';
  const mockCampaignId = 'campaign-uuid-1';
  const mockVariantId = 'variant-uuid-1';
  const dummyTx = {} as unknown as Tx;

  const sampleCampaign: FlashSaleEntity = {
    id: mockCampaignId,
    name: 'Flash Sale Cuối Tuần',
    slug: 'flash-sale-cuoi-tuan',
    startsAt: new Date(Date.now() - 3600000),
    endsAt: new Date(Date.now() + 3600000),
    status: 'PUBLISHED',
    publishedAt: new Date(),
    createdAt: new Date(),
    updatedAt: new Date(),
    deletedAt: null,
  };

  const sampleEntry: FlashSaleProductEntity = {
    id: 'entry-1',
    flashSaleId: mockCampaignId,
    variantId: mockVariantId,
    priceMinor: 150000n,
    currencyCode: 'VND',
    sortOrder: 1,
    createdAt: new Date(),
    updatedAt: new Date(),
    deletedAt: null,
  };

  const sampleProductCard: ProductCard = {
    id: 'product-1',
    name: 'Gạo ST25',
    slug: 'gao-st25',
    summary: 'Gạo ngon nhất thế giới',
    defaultVariantId: 'other-variant',
    defaultVariantName: '5kg',
    priceMinor: 200000,
    currencyCode: 'VND',
    thumbnail: null,
    origin: null,
    vendor: { id: 'vendor-1', displayName: 'HTX Nông nghiệp Sóc Trăng', slug: 'htx-soc-trang' },
    ocopStarRating: 5,
    ratingAverage: 4.8,
    ratingCount: 120,
    soldCount: 500,
  };

  beforeEach(() => {
    mockRepo = {
      findCurrentPublicCampaign: vi.fn(),
      findPublicCampaignById: vi.fn(),
      getPublicProducts: vi.fn(),
      findAdminCampaigns: vi.fn(),
      findCampaignById: vi.fn(),
      lockCampaign: vi.fn(),
      findCampaignBySlug: vi.fn(),
      checkCampaignOverlap: vi.fn(),
      createCampaign: vi.fn(),
      updateCampaign: vi.fn(),
      setCampaignPublication: vi.fn(),
      archiveCampaign: vi.fn(),
      findEntryById: vi.fn(),
      findEntryByVariant: vi.fn(),
      addEntry: vi.fn(),
      updateEntry: vi.fn(),
      archiveEntry: vi.fn(),
      countLiveEntries: vi.fn(),
      findLiveEntriesByCampaignId: vi.fn(),
      findVariantWithProduct: vi.fn(),
      auditMutation: vi.fn().mockResolvedValue(undefined),
    };

    mockProductsService = {
      getPublicVariantsByIds: vi.fn(),
    };

    mockTxManager = {
      runAsPublic: vi.fn().mockImplementation((fn: (tx: Tx) => Promise<unknown>) => fn(dummyTx)),
      runAsAdmin: vi
        .fn()
        .mockImplementation((_userId: string, fn: (tx: Tx) => Promise<unknown>) => fn(dummyTx)),
    };

    service = new PromotionsService(
      mockRepo as PromotionsRepository,
      mockProductsService as ProductsService,
      mockTxManager as TransactionManager,
    );
  });

  describe('storefront eligibility and publication regressions', () => {
    it('uses the database timestamp even when the application clock differs', async () => {
      const serverTime = new Date('2030-01-01T00:00:00Z');
      (mockRepo.findCurrentPublicCampaign as ReturnType<typeof vi.fn>).mockResolvedValue({
        campaign: sampleCampaign,
        serverTime,
      });
      expect(await service.getCurrentPublicCampaign()).toMatchObject({
        serverTime: serverTime.toISOString(),
      });
    });

    it('returns null when no campaign is active', async () => {
      (mockRepo.findCurrentPublicCampaign as ReturnType<typeof vi.fn>).mockResolvedValue(null);
      expect(await service.getCurrentPublicCampaign()).toBeNull();
    });

    it('rejects an inaccessible campaign', async () => {
      (mockRepo.findPublicCampaignById as ReturnType<typeof vi.fn>).mockResolvedValue(null);
      await expect(
        service.getPublicFlashSaleProducts(mockCampaignId, { page: 1, limit: 20 }),
      ).rejects.toThrow(FlashSaleNotFoundError);
    });

    it('hides variants that lose eligibility or their discount', async () => {
      (mockRepo.findPublicCampaignById as ReturnType<typeof vi.fn>).mockResolvedValue(
        sampleCampaign,
      );
      (mockRepo.getPublicProducts as ReturnType<typeof vi.fn>).mockResolvedValue({
        items: [sampleEntry],
        total: 1,
      });
      (mockProductsService.getPublicVariantsByIds as ReturnType<typeof vi.fn>).mockResolvedValue(
        [],
      );
      expect(
        (await service.getPublicFlashSaleProducts(mockCampaignId, { page: 1, limit: 20 })).items,
      ).toEqual([]);
      (mockProductsService.getPublicVariantsByIds as ReturnType<typeof vi.fn>).mockResolvedValue([
        {
          variantId: mockVariantId,
          variantName: 'Pack',
          priceMinor: 150000,
          currencyCode: 'VND',
          product: sampleProductCard,
        },
      ]);
      expect(
        (await service.getPublicFlashSaleProducts(mockCampaignId, { page: 1, limit: 20 })).items,
      ).toEqual([]);
    });

    it('rejects changes to a published campaign', async () => {
      (mockRepo.findCampaignById as ReturnType<typeof vi.fn>).mockResolvedValue(sampleCampaign);
      await expect(
        service.updateCampaign(mockCampaignId, { name: 'Changed' }, mockAdminId),
      ).rejects.toThrow(FlashSaleInvalidStateError);
    });

    it('rejects duplicate variants and non-discounted prices', async () => {
      (mockRepo.findCampaignById as ReturnType<typeof vi.fn>).mockResolvedValue({
        ...sampleCampaign,
        status: 'DRAFT',
      });
      (mockRepo.countLiveEntries as ReturnType<typeof vi.fn>).mockResolvedValue(1);
      (mockRepo.findEntryByVariant as ReturnType<typeof vi.fn>).mockResolvedValue(sampleEntry);
      const dto = {
        variantId: mockVariantId,
        priceMinor: 200000,
        currencyCode: 'VND' as const,
        sortOrder: 0,
      };
      await expect(service.addEntry(mockCampaignId, dto, mockAdminId)).rejects.toThrow(
        FlashSaleProductDuplicateError,
      );
      (mockRepo.findEntryByVariant as ReturnType<typeof vi.fn>).mockResolvedValue(null);
      (mockRepo.findVariantWithProduct as ReturnType<typeof vi.fn>).mockResolvedValue({
        variant: {
          id: mockVariantId,
          productId: sampleProductCard.id,
          name: 'Pack',
          sku: 'sku',
          priceMinor: 200000n,
          currencyCode: 'VND',
          isActive: true,
          deletedAt: null,
        },
        product: {
          id: sampleProductCard.id,
          name: 'Product',
          slug: 'product',
          status: 'PUBLISHED',
          deletedAt: null,
        },
      });
      await expect(service.addEntry(mockCampaignId, dto, mockAdminId)).rejects.toThrow(
        FlashSalePriceInvalidError,
      );
    });

    it('rejects publication when a variant is no longer public', async () => {
      (mockRepo.findCampaignById as ReturnType<typeof vi.fn>).mockResolvedValue({
        ...sampleCampaign,
        status: 'DRAFT',
      });
      (mockRepo.countLiveEntries as ReturnType<typeof vi.fn>).mockResolvedValue(1);
      (mockRepo.checkCampaignOverlap as ReturnType<typeof vi.fn>).mockResolvedValue(false);
      (mockRepo.findLiveEntriesByCampaignId as ReturnType<typeof vi.fn>).mockResolvedValue([
        { entry: sampleEntry, product: { name: 'Product' }, variant: { name: 'Pack' } },
      ]);
      (mockProductsService.getPublicVariantsByIds as ReturnType<typeof vi.fn>).mockResolvedValue(
        [],
      );
      await expect(service.publishCampaign(mockCampaignId, mockAdminId)).rejects.toThrow(
        FlashSalePublicationEligibilityError,
      );
      expect(mockRepo.setCampaignPublication).not.toHaveBeenCalled();
    });

    it('rejects publication without entries', async () => {
      (mockRepo.findCampaignById as ReturnType<typeof vi.fn>).mockResolvedValue({
        ...sampleCampaign,
        status: 'DRAFT',
      });
      (mockRepo.countLiveEntries as ReturnType<typeof vi.fn>).mockResolvedValue(0);
      await expect(service.publishCampaign(mockCampaignId, mockAdminId)).rejects.toThrow(
        FlashSalePublicationEligibilityError,
      );
    });
  });

  describe('getPublicFlashSaleProducts', () => {
    it('phải trả về đúng cấu trúc items và meta cho phân trang', async () => {
      (mockRepo.findPublicCampaignById as ReturnType<typeof vi.fn>).mockResolvedValue(
        sampleCampaign,
      );
      (mockRepo.getPublicProducts as ReturnType<typeof vi.fn>).mockResolvedValue({
        items: [sampleEntry],
        total: 1,
      });
      (mockProductsService.getPublicVariantsByIds as ReturnType<typeof vi.fn>).mockResolvedValue([
        {
          variantId: mockVariantId,
          variantName: '5kg',
          priceMinor: 200000,
          currencyCode: 'VND',
          product: sampleProductCard,
        },
      ]);

      const result = await service.getPublicFlashSaleProducts(mockCampaignId, {
        page: 1,
        limit: 10,
      });

      expect(result).toHaveProperty('items');
      expect(result).toHaveProperty('meta');
      expect(result.meta).toEqual({
        page: 1,
        limit: 10,
        total: 1,
        totalPages: 1,
      });
      expect(result.items).toHaveLength(1);
    });
  });

  describe('updateCampaign', () => {
    it('phải từ chối nếu PATCH startsAt muộn hơn hoặc bằng endsAt đang lưu trong database', async () => {
      const existingCampaign = {
        ...sampleCampaign,
        status: 'DRAFT' as const,
        startsAt: new Date('2026-10-10T08:00:00Z'),
        endsAt: new Date('2026-10-10T10:00:00Z'),
      };
      (mockRepo.findCampaignById as ReturnType<typeof vi.fn>).mockResolvedValue(existingCampaign);

      await expect(
        service.updateCampaign(
          mockCampaignId,
          { startsAt: new Date('2026-10-10T11:00:00Z') },
          mockAdminId,
        ),
      ).rejects.toThrow(FlashSaleInvalidDateRangeError);
    });
  });

  describe('addEntry', () => {
    it('phải từ chối nếu chiến dịch đã đạt tối đa 100 sản phẩm', async () => {
      (mockRepo.findCampaignById as ReturnType<typeof vi.fn>).mockResolvedValue({
        ...sampleCampaign,
        status: 'DRAFT',
      });
      (mockRepo.countLiveEntries as ReturnType<typeof vi.fn>).mockResolvedValue(100);

      await expect(
        service.addEntry(
          mockCampaignId,
          { variantId: mockVariantId, priceMinor: 100000, currencyCode: 'VND', sortOrder: 1 },
          mockAdminId,
        ),
      ).rejects.toThrow(FlashSaleEntryLimitExceededError);
    });
  });

  describe('getEntryById', () => {
    it('phải trả về chi tiết entry cho admin', async () => {
      const detailedEntry: DetailedFlashSaleEntry = {
        entry: sampleEntry,
        variant: {
          id: mockVariantId,
          name: '5kg',
          sku: 'ST25-5',
          priceMinor: 200000n,
          currencyCode: 'VND',
          isActive: true,
          deletedAt: null,
        },
        product: {
          id: 'p-1',
          name: 'Gạo ST25',
          slug: 'gao-st25',
          status: 'PUBLISHED',
          deletedAt: null,
        },
      };

      (mockRepo.findEntryById as ReturnType<typeof vi.fn>).mockResolvedValue(sampleEntry);
      (mockRepo.findVariantWithProduct as ReturnType<typeof vi.fn>).mockResolvedValue({
        variant: detailedEntry.variant,
        product: detailedEntry.product,
      });

      const result = await service.getEntryById('entry-1', mockAdminId);
      expect(result).toHaveProperty('id', 'entry-1');
      expect(result).toHaveProperty('variantName', '5kg');
    });

    it('phải ném FlashSaleProductNotFoundError nếu không tìm thấy entry', async () => {
      (mockRepo.findEntryById as ReturnType<typeof vi.fn>).mockResolvedValue(null);

      await expect(service.getEntryById('non-existent', mockAdminId)).rejects.toThrow(
        FlashSaleProductNotFoundError,
      );
    });
  });

  describe('publishCampaign', () => {
    it('phải bắt mã lỗi 23P01 từ err.cause của Drizzle và chuyển hóa thành FlashSaleOverlapError', async () => {
      (mockRepo.findCampaignById as ReturnType<typeof vi.fn>).mockResolvedValue({
        ...sampleCampaign,
        status: 'DRAFT',
      });
      (mockRepo.countLiveEntries as ReturnType<typeof vi.fn>).mockResolvedValue(1);
      (mockRepo.checkCampaignOverlap as ReturnType<typeof vi.fn>).mockResolvedValue(false);

      const detailedEntry: DetailedFlashSaleEntry = {
        entry: sampleEntry,
        variant: {
          id: mockVariantId,
          name: '5kg',
          sku: 'ST25-5',
          priceMinor: 200000n,
          currencyCode: 'VND',
          isActive: true,
          deletedAt: null,
        },
        product: {
          id: 'p-1',
          name: 'Gạo ST25',
          slug: 'gao-st25',
          status: 'PUBLISHED',
          deletedAt: null,
        },
      };
      (mockRepo.findLiveEntriesByCampaignId as ReturnType<typeof vi.fn>).mockResolvedValue([
        detailedEntry,
      ]);

      (mockProductsService.getPublicVariantsByIds as ReturnType<typeof vi.fn>).mockResolvedValue([
        {
          variantId: mockVariantId,
          variantName: '5kg',
          priceMinor: 200000,
          currencyCode: 'VND',
          product: sampleProductCard,
        },
      ]);

      // Giả lập Drizzle bọc lỗi 23P01 trong cause
      const drizzleWrappedError = new Error('DrizzleQueryError: failed query');
      (drizzleWrappedError as unknown as { cause: { code: string } }).cause = { code: '23P01' };
      (mockRepo.setCampaignPublication as ReturnType<typeof vi.fn>).mockRejectedValue(
        drizzleWrappedError,
      );

      await expect(service.publishCampaign(mockCampaignId, mockAdminId)).rejects.toThrow(
        FlashSaleOverlapError,
      );
    });
  });
});
