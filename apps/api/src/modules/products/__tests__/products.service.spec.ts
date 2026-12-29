import { beforeEach, describe, expect, it, vi } from 'vitest';

import { passThroughCache } from '@/core/cache/__tests__/cache.test-double.js';
import { type Tx } from '@/core/database/drizzle.module.js';
import { type TransactionManager } from '@/core/database/transaction.manager.js';
import { type StorageProvider } from '@/integrations/storage/storage.interface.js';
import type { MediaService } from '@/modules/media/index.js';
import {
  ProductNotFoundError,
  ProductSlugConflictError,
} from '@/modules/products/errors/product.errors.js';
import { type ProductCertificationService } from '@/modules/products/product-certification.service.js';
import { type ProductPublicationService } from '@/modules/products/product-publication.service.js';
import type { ProductsPublicRepository } from '@/modules/products/products-public.repository.js';
import { type ProductsRepository } from '@/modules/products/products.repository.js';
import { ProductsService } from '@/modules/products/products.service.js';

describe('ProductsService', () => {
  let service: ProductsService;
  let mockPublicRepo: Partial<ProductsPublicRepository>;
  let mockRepo: Partial<ProductsRepository>;
  let mockPublicationService: Partial<ProductPublicationService>;
  let mockCertificationService: Partial<ProductCertificationService>;
  let mockTxManager: Partial<TransactionManager>;
  let mockStorage: Partial<StorageProvider>;
  let mockMedia: Partial<MediaService>;

  const mockUserId = '11111111-1111-1111-1111-111111111111';
  const mockVendorId = '22222222-2222-2222-2222-222222222222';
  const mockProductId = '33333333-3333-3333-3333-333333333333';
  const dummyTx = {} as unknown as Tx;

  beforeEach(() => {
    mockPublicRepo = {
      findPublicVariantsByIds: vi.fn(),
      findPublicVendorBySlug: vi.fn(),
      findPublicProducts: vi.fn(),
      countPublicProductFacets: vi.fn(),
      findPublicBySlug: vi.fn(),
      countLiveProductsByVendor: vi.fn(),
      findThumbnailsByProductIds: vi.fn(),
    };
    mockRepo = {
      lockProduct: vi.fn(),
      auditMutation: vi.fn(),
      validateReferences: vi.fn(),
      findImagesByProductId: vi.fn(),
      findVariantsByProductId: vi.fn(),
      findCertificationsByProductId: vi.fn(),
      findById: vi.fn(),
      findBySlug: vi.fn(),
      findAllForAdmin: vi.fn(),
      createProduct: vi.fn(),
      updateProduct: vi.fn(),
      archiveProduct: vi.fn(),
    };

    mockPublicationService = {
      publishProduct: vi.fn(),
      unpublishProduct: vi.fn(),
    };

    mockCertificationService = {
      createCertification: vi.fn(),
      updateCertification: vi.fn(),
      verifyCertification: vi.fn(),
      revokeCertification: vi.fn(),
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
      getPublicUrl: vi.fn().mockReturnValue('https://cdn.ocopify.vn/media/public/product.png'),
      generateSignedDownloadUrl: vi
        .fn()
        .mockResolvedValue('https://signed.ocopify.vn/vendor-certifications/cert.webp'),
    };

    mockMedia = {
      requirePublicImages: vi.fn(),
      findAssetById: vi.fn().mockResolvedValue(null),
    };

    service = new ProductsService(
      mockRepo as ProductsRepository,
      mockPublicationService as ProductPublicationService,
      mockCertificationService as ProductCertificationService,
      mockTxManager as TransactionManager,
      mockStorage as StorageProvider,
      mockMedia as MediaService,
      mockPublicRepo as ProductsPublicRepository,
      passThroughCache(),
    );
  });

  it('phải lấy được danh sách sản phẩm OCOP công khai trên trang chủ kèm phân trang', async () => {
    (mockPublicRepo.findPublicProducts as ReturnType<typeof vi.fn>).mockResolvedValue({
      items: [
        {
          product: {
            id: mockProductId,
            slug: 'che-shan-tuyet-ta-xua',
            name: 'Chè Shan Tuyết Tà Xùa',
            summary: 'Đặc sản trà cổ thụ Sơn La',
          },
          vendor: {
            id: mockVendorId,
            slug: 'htx-ta-xua',
            displayName: 'HTX Nông Nghiệp Tà Xùa',
          },
          category: {
            id: '44444444-4444-4444-4444-444444444444',
            slug: 'do-uong',
            name: 'Đồ uống',
            parentId: null,
          },
          province: {
            code: '26',
            name: 'Sơn La',
          },
          region: {
            code: 'TBN',
            name: 'Tây Bắc Bộ',
          },
          defaultVariant: {
            id: '55555555-5555-5555-5555-555555555555',
            name: 'Hộp 200g',
            priceMinor: 250000n,
            currencyCode: 'VND',
          },
          currentCertification: {
            starRating: 5,
          },
          thumbnailAsset: {
            storageKey: 'media/public/tea.png',
            width: 800,
            height: 800,
          },
          thumbnailAltText: 'Chè Shan Tuyết',
          soldCount: 37,
          ratingAverage: 4.6,
          ratingCount: 12,
        },
      ],
      total: 1,
    });

    const result = await service.getPublicProducts({
      page: 1,
      limit: 10,
      ocopStarRating: 5,
      sortBy: 'publishedAt',
      sortOrder: 'desc',
    });

    expect(result.items).toHaveLength(1);
    expect(result.items[0]?.name).toBe('Chè Shan Tuyết Tà Xùa');
    expect(result.items[0]?.ocopStarRating).toBe(5);
    expect(result.items[0]?.priceMinor).toBe(250000);
    expect(result.items[0]?.soldCount).toBe(37);
    expect(result.items[0]?.ratingAverage).toBe(4.6);
    expect(result.items[0]?.ratingCount).toBe(12);
    expect(result.items[0]?.thumbnail?.url).toBe('https://cdn.ocopify.vn/media/public/product.png');
    expect(result.meta.total).toBe(1);
  });

  it('phải ném lỗi ProductNotFoundError khi slug không tồn tại', async () => {
    (mockPublicRepo.findPublicBySlug as ReturnType<typeof vi.fn>).mockResolvedValue(null);

    await expect(service.getPublicProductBySlug('non-existent')).rejects.toThrow(
      ProductNotFoundError,
    );
  });

  it('phải lấy được chi tiết sản phẩm công khai kèm biến thể và chứng nhận', async () => {
    (mockPublicRepo.findPublicBySlug as ReturnType<typeof vi.fn>).mockResolvedValue({
      product: {
        id: mockProductId,
        slug: 'mat-ong-rung',
        name: 'Mật Ong Rừng',
        summary: 'Mật ong nguyên chất',
        description: 'Mô tả chi tiết mật ong',
      },
      vendor: {
        id: mockVendorId,
        slug: 'htx-rung',
        displayName: 'HTX Rừng',
      },
      category: {
        id: '44444444-4444-4444-4444-444444444444',
        slug: 'thuc-pham',
        name: 'Thực phẩm',
        parentId: null,
      },
      province: { code: '01', name: 'Hà Nội' },
      region: { code: 'DBSH', name: 'Đồng bằng sông Hồng' },
      defaultVariant: {
        id: '55555555-5555-5555-5555-555555555555',
        name: 'Chai 500ml',
        priceMinor: 180000n,
        currencyCode: 'VND',
      },
      currentCertification: {
        starRating: 4,
        certificateNumber: 'OCOP-HN-2024-001',
        issuingAuthority: 'UBND TP Hà Nội',
        issuedAt: new Date('2024-01-01'),
        expiresAt: new Date('2027-01-01'),
      },
      thumbnailAsset: null,
      thumbnailAltText: null,
    });

    (mockRepo.findImagesByProductId as ReturnType<typeof vi.fn>).mockResolvedValue([]);
    (mockRepo.findVariantsByProductId as ReturnType<typeof vi.fn>).mockResolvedValue([
      {
        id: '55555555-5555-5555-5555-555555555555',
        sku: 'MO-500ML',
        name: 'Chai 500ml',
        priceMinor: 180000n,
        currencyCode: 'VND',
        isDefault: true,
      },
    ]);

    const result = await service.getPublicProductBySlug('mat-ong-rung');

    expect(result.slug).toBe('mat-ong-rung');
    expect(result.ocopStarRating).toBe(4);
    expect(result.certification.certificateNumber).toBe('OCOP-HN-2024-001');
    expect(result.variants).toHaveLength(1);
    expect(result.variants[0]?.priceMinor).toBe(180000);
  });

  it('phải ký URL 600s cho bản chụp chứng nhận PRIVATE đã VERIFIED trên Storefront', async () => {
    const certAssetId = '77777777-7777-7777-7777-777777777777';
    (mockPublicRepo.findPublicBySlug as ReturnType<typeof vi.fn>).mockResolvedValue({
      product: {
        id: mockProductId,
        slug: 'sua-chua-hieu-con-bo-vang',
        name: 'Sữa chua hiệu con bò vàng',
        summary: 'Sữa chua sấy thăng hoa',
        description: 'Mô tả chi tiết',
      },
      vendor: {
        id: mockVendorId,
        slug: 'sua-con-bo-vang-ba-vi',
        displayName: 'Con Bò Vàng Ba Vì',
      },
      category: {
        id: '44444444-4444-4444-4444-444444444444',
        slug: 'sua-va-che-pham',
        name: 'Sữa & Chế phẩm',
        parentId: null,
      },
      province: { code: 'HN', name: 'Thành phố Hà Nội' },
      region: { code: 'DBSH', name: 'Đồng bằng sông Hồng' },
      defaultVariant: {
        id: '55555555-5555-5555-5555-555555555555',
        name: 'Hũ 50g',
        priceMinor: 58000n,
        currencyCode: 'VND',
      },
      currentCertification: {
        starRating: 4,
        certificateNumber: 'OCOP-2024-0057',
        issuingAuthority: 'UBND Thành phố Hà Nội',
        issuedAt: new Date('2026-06-07'),
        expiresAt: new Date('2029-05-22'),
        documentAssetId: certAssetId,
      },
      thumbnailAsset: null,
      thumbnailAltText: null,
    });
    (mockRepo.findImagesByProductId as ReturnType<typeof vi.fn>).mockResolvedValue([]);
    (mockRepo.findVariantsByProductId as ReturnType<typeof vi.fn>).mockResolvedValue([
      {
        id: '55555555-5555-5555-5555-555555555555',
        sku: 'SC-50G',
        name: 'Hũ 50g',
        priceMinor: 58000n,
        currencyCode: 'VND',
        isDefault: true,
      },
    ]);
    (mockMedia.findAssetById as ReturnType<typeof vi.fn>).mockResolvedValue({
      id: certAssetId,
      storageKey: 'vendor-certifications/seed/1655754c-8574-4c75-a266-8dd2914263e0.webp',
      visibility: 'PRIVATE',
      status: 'VERIFIED',
      deletedAt: null,
    });

    const result = await service.getPublicProductBySlug('sua-chua-hieu-con-bo-vang');

    expect(mockStorage.generateSignedDownloadUrl).toHaveBeenCalledWith(
      'vendor-certifications/seed/1655754c-8574-4c75-a266-8dd2914263e0.webp',
      600,
    );
    expect(result.certification.documentUrl).toBe(
      'https://signed.ocopify.vn/vendor-certifications/cert.webp',
    );
  });

  it('phải ném lỗi ProductSlugConflictError khi tạo sản phẩm có slug trùng lặp', async () => {
    (mockRepo.findBySlug as ReturnType<typeof vi.fn>).mockResolvedValue({
      id: 'existing-id',
      slug: 'che-shan-tuyet',
    });

    await expect(
      service.createProduct(
        mockVendorId,
        {
          name: 'Chè Shan Tuyết Mới',
          slug: 'che-shan-tuyet',
          categoryId: '44444444-4444-4444-4444-444444444444',
          originProvinceId: '66666666-6666-6666-6666-666666666666',
        },
        mockUserId,
      ),
    ).rejects.toThrow(ProductSlugConflictError);
  });

  it('phải lấy được số lượng sản phẩm thật của HTX cho Vendors module', async () => {
    (mockPublicRepo.countLiveProductsByVendor as ReturnType<typeof vi.fn>).mockResolvedValue({
      publishedCount: 12,
      fiveStarCount: 3,
    });

    const counts = await service.getVendorLiveProductCounts(mockVendorId);

    expect(counts.publishedProductCount).toBe(12);
    expect(counts.fiveStarProductCount).toBe(3);
  });

  it('phải hỗ trợ lọc theo nhiều hạng sao OCOP và danh sách mã tỉnh thành', async () => {
    (mockPublicRepo.findPublicProducts as ReturnType<typeof vi.fn>).mockResolvedValue({
      items: [],
      total: 0,
    });

    const result = await service.getPublicProducts({
      page: 1,
      limit: 20,
      search: 'Trà Shan Tuyết',
      provinceCodes: ['yen-bai', 'ha-giang'],
      ocopStarRatings: [4, 5],
      sortBy: 'ocopRating',
      sortOrder: 'desc',
    });

    expect(mockPublicRepo.findPublicProducts).toHaveBeenCalledWith(
      expect.objectContaining({
        search: 'Trà Shan Tuyết',
        provinceCodes: ['yen-bai', 'ha-giang'],
        ocopStarRatings: [4, 5],
        sortBy: 'ocopRating',
      }),
      dummyTx,
    );
    expect(result.meta.total).toBe(0);
  });

  it('trả số đếm theo hạng sao (5 → 3) và theo tỉnh cho bộ lọc Storefront', async () => {
    (mockPublicRepo.countPublicProductFacets as ReturnType<typeof vi.fn>).mockResolvedValue({
      stars: [
        { value: 3, count: 7 },
        { value: 5, count: 2 },
        { value: 4, count: 4 },
      ],
      provinces: [{ code: '01', count: 6 }],
    });

    const dto = {
      page: 1,
      limit: 20,
      ocopStarRatings: [4] as (3 | 4 | 5)[],
      sortBy: 'publishedAt' as const,
      sortOrder: 'desc' as const,
    };
    const facets = await service.getPublicProductFacets(dto);

    expect(mockPublicRepo.countPublicProductFacets).toHaveBeenCalledWith(dto, dummyTx);
    expect(facets).toEqual({
      stars: [
        { value: 5, count: 2 },
        { value: 4, count: 4 },
        { value: 3, count: 7 },
      ],
      provinces: [{ code: '01', count: 6 }],
    });
  });
});
