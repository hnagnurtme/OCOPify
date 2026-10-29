import { beforeEach, describe, expect, it, vi } from 'vitest';

import { type Tx } from '@/core/database/drizzle.module.js';
import { type TransactionManager } from '@/core/database/transaction.manager.js';
import { type StorageProvider } from '@/integrations/storage/storage.interface.js';
import { type CatalogRepository } from '@/modules/catalog/catalog.repository.js';
import { CatalogService } from '@/modules/catalog/catalog.service.js';
import {
  CategoryCyclicDependencyError,
  CategoryHasChildrenError,
  CategoryNotFoundError,
  CategorySlugConflictError,
} from '@/modules/catalog/errors/catalog.errors.js';
import type { MediaService } from '@/modules/media/index.js';

describe('CatalogService', () => {
  let service: CatalogService;
  let mockRepo: Partial<CatalogRepository>;
  let mockTxManager: Partial<TransactionManager>;
  let mockStorage: Partial<StorageProvider>;

  const mockUserId = '11111111-1111-1111-1111-111111111111';
  const mockCatId = '22222222-2222-2222-2222-222222222222';
  const dummyTx = {} as unknown as Tx;

  beforeEach(() => {
    mockRepo = {
      audit: vi.fn(),
      lockCategory: vi.fn(),

      lockTree: vi.fn(),
      hasProducts: vi.fn().mockResolvedValue(false),
      findPublicCategories: vi.fn(),
      findAllCategoriesForAdmin: vi.fn(),
      findById: vi.fn(),
      findBySlug: vi.fn(),
      countActiveChildren: vi.fn(),
      insertCategory: vi.fn(),
      updateCategory: vi.fn(),
      softDeleteCategory: vi.fn(),
      findPublicRegions: vi.fn(),
      findPublicProvinces: vi.fn(),
      findPublicProvinceMapStats: vi.fn(),
      findPublicWardsByProvinceCode: vi.fn(),
      findPublicBanks: vi.fn(),
    };

    mockTxManager = {
      runAsPublic: vi
        .fn()
        .mockImplementation((callback: (tx: Tx) => Promise<unknown>) => callback(dummyTx)),
      runAsAdmin: vi
        .fn()
        .mockImplementation((_userId: string, callback: (tx: Tx) => Promise<unknown>) =>
          callback(dummyTx),
        ),
    };

    mockStorage = {
      getPublicUrl: vi.fn().mockReturnValue('https://cdn.ocopify.vn/media/public/cat.png'),
    };

    service = new CatalogService(
      mockRepo as CatalogRepository,
      mockTxManager as TransactionManager,
      mockStorage as StorageProvider,
      { requirePublicImages: vi.fn() } as unknown as MediaService,
    );
  });

  it('phải lấy được danh sách categories public', async () => {
    (mockRepo.findPublicCategories as ReturnType<typeof vi.fn>).mockResolvedValue([
      {
        category: {
          id: mockCatId,
          slug: 'tra-ocop',
          name: 'Trà OCOP',
          parentId: null,
          sortOrder: 1,
        },
        mediaAsset: {
          storageKey: 'media/public/cat.png',
          width: 200,
          height: 200,
        },
      },
    ]);

    const result = await service.getPublicCategories();
    expect(result).toHaveLength(1);
    expect(result[0]?.name).toBe('Trà OCOP');
    expect(result[0]?.image?.url).toBe('https://cdn.ocopify.vn/media/public/cat.png');
  });

  it('phải ném lỗi CategorySlugConflictError khi tạo danh mục trùng slug', async () => {
    (mockRepo.findBySlug as ReturnType<typeof vi.fn>).mockResolvedValue({ id: 'some-id' });

    await expect(
      service.createCategory(mockUserId, {
        name: 'Trà Đặc Sản',
        slug: 'tra-ocop',
        sortOrder: 0,
        isActive: true,
      }),
    ).rejects.toThrow(CategorySlugConflictError);
  });

  it('phải ném lỗi CategoryCyclicDependencyError khi chọn chính nó làm cha', async () => {
    (mockRepo.findById as ReturnType<typeof vi.fn>).mockResolvedValue({
      category: { id: mockCatId, slug: 'tra-ocop' },
    });

    await expect(
      service.updateCategory(mockCatId, mockUserId, {
        parentId: mockCatId,
      }),
    ).rejects.toThrow(CategoryCyclicDependencyError);
  });

  it('phải ném lỗi CategoryHasChildrenError khi xóa danh mục đang có con', async () => {
    (mockRepo.findById as ReturnType<typeof vi.fn>).mockResolvedValue({
      category: { id: mockCatId },
    });
    (mockRepo.countActiveChildren as ReturnType<typeof vi.fn>).mockResolvedValue(2);

    await expect(service.deleteCategory(mockCatId, mockUserId)).rejects.toThrow(
      CategoryHasChildrenError,
    );
  });

  it('phải ném lỗi CategoryNotFoundError khi tìm category không tồn tại', async () => {
    (mockRepo.findById as ReturnType<typeof vi.fn>).mockResolvedValue(null);

    await expect(service.getCategoryByIdForAdmin('non-existent-id', mockUserId)).rejects.toThrow(
      CategoryNotFoundError,
    );
  });
  it('đọc phường/xã của một tỉnh trong public mode, trả code và tên', async () => {
    (mockRepo.findPublicWardsByProvinceCode as ReturnType<typeof vi.fn>).mockResolvedValue([
      {
        id: '33333333-3333-3333-3333-333333333333',
        code: '26734',
        name: 'Phường Ea Tam',
        provinceId: '44444444-4444-4444-4444-444444444444',
        isActive: true,
        createdAt: new Date(),
        updatedAt: new Date(),
      },
    ]);

    const result = await service.getPublicWards('DAKLAK');

    expect(mockTxManager.runAsPublic).toHaveBeenCalled();
    expect(mockRepo.findPublicWardsByProvinceCode).toHaveBeenCalledWith('DAKLAK', dummyTx);
    expect(result).toEqual([{ code: '26734', name: 'Phường Ea Tam' }]);
  });

  it('đọc danh mục ngân hàng trong public mode, giữ cả tên đăng ký và tên giao dịch', async () => {
    (mockRepo.findPublicBanks as ReturnType<typeof vi.fn>).mockResolvedValue([
      {
        id: '55555555-5555-5555-5555-555555555555',
        code: 'VCB',
        name: 'Ngân hàng TMCP Ngoại thương Việt Nam (Vietcombank)',
        shortName: 'Vietcombank',
        sortOrder: 0,
        isActive: true,
        createdAt: new Date(),
        updatedAt: new Date(),
      },
    ]);

    const result = await service.getPublicBanks();

    expect(mockTxManager.runAsPublic).toHaveBeenCalled();
    expect(result).toEqual([
      {
        code: 'VCB',
        name: 'Ngân hàng TMCP Ngoại thương Việt Nam (Vietcombank)',
        shortName: 'Vietcombank',
      },
    ]);
  });

  it('lấy thống kê sản phẩm OCOP và HTX theo tỉnh thành cho bản đồ số', async () => {
    (mockRepo.findPublicProvinceMapStats as ReturnType<typeof vi.fn>).mockResolvedValue([
      {
        provinceCode: 'SL',
        provinceName: 'Tỉnh Sơn La',
        regionCode: 'TDMNPB',
        productCount: 42,
        fiveStarCount: 5,
        fourStarCount: 25,
        threeStarCount: 12,
        vendorCount: 18,
        topVendorNames: ['HTX Cà phê Bích Thao', 'HTX Quyết Thanh'],
      },
    ]);

    const result = await service.getPublicProvinceMapStats();

    expect(mockTxManager.runAsPublic).toHaveBeenCalled();
    expect(result).toEqual({
      totalProvinces: 1,
      totalProducts: 42,
      totalVendors: 18,
      provinces: [
        {
          provinceCode: 'SL',
          provinceName: 'Tỉnh Sơn La',
          regionCode: 'TDMNPB',
          productCount: 42,
          fiveStarCount: 5,
          fourStarCount: 25,
          threeStarCount: 12,
          vendorCount: 18,
          topVendorNames: ['HTX Cà phê Bích Thao', 'HTX Quyết Thanh'],
        },
      ],
    });
  });
});
