import { beforeEach, describe, expect, it, vi } from 'vitest';

import { passThroughCache } from '@/core/cache/__tests__/cache.test-double.js';
import { type Tx } from '@/core/database/drizzle.module.js';
import { type TransactionManager } from '@/core/database/transaction.manager.js';
import { type StorageProvider } from '@/integrations/storage/storage.interface.js';
import { AdminProductImagesService } from '@/modules/products/admin-product-images.service.js';
import {
  ProductImageNotFoundError,
  ProductImageStateError,
} from '@/modules/products/errors/product.errors.js';
import {
  type ProductImagesRepository,
  type ProductImageWithAsset,
} from '@/modules/products/product-images.repository.js';
import type { MediaAssetEntity, ProductEntity } from '@/modules/products/product.mapper.js';
import { type ProductsRepository } from '@/modules/products/products.repository.js';

const ADMIN_ID = '11111111-1111-1111-1111-111111111111';
const VENDOR_ID = '22222222-2222-2222-2222-222222222222';
const PRODUCT_ID = '44444444-4444-4444-4444-444444444444';
const IMAGE_ID = 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb';
const ASSET_ID = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa';

function makeProduct(): ProductEntity {
  return {
    id: PRODUCT_ID,
    vendorId: VENDOR_ID,
    categoryId: '66666666-6666-6666-6666-666666666666',
    originProvinceId: '77777777-7777-7777-7777-777777777777',
    name: 'Chè Shan Tuyết',
    slug: 'che-shan-tuyet',
    summary: null,
    description: null,
    specifications: [],
    status: 'PENDING_REVIEW',
    publishedAt: null,
    rejectionReasonCodes: null,
    rejectionNote: null,
    rejectedAt: null,
    rejectedByUserId: null,
    isFeatured: false,
    featuredSortOrder: 0,
    createdAt: new Date('2026-01-01'),
    updatedAt: new Date('2026-01-01'),
    deletedAt: null,
  };
}

function makeAsset(overrides: Partial<MediaAssetEntity> = {}): MediaAssetEntity {
  return {
    id: ASSET_ID,
    storageKey: 'media/public/abc.webp',
    originalFileName: 'che.jpg',
    mimeType: 'image/webp',
    sizeBytes: 1234,
    width: 800,
    height: 600,
    visibility: 'PUBLIC',
    status: 'PENDING',
    vendorId: VENDOR_ID,
    createdByUserId: ADMIN_ID,
    createdAt: new Date('2026-01-01'),
    updatedAt: new Date('2026-01-01'),
    deletedAt: null,
    ...overrides,
  };
}

function makeRow(assetOverrides: Partial<MediaAssetEntity> = {}): ProductImageWithAsset {
  return {
    image: {
      id: IMAGE_ID,
      productId: PRODUCT_ID,
      assetId: ASSET_ID,
      altText: null,
      sortOrder: 0,
      createdAt: new Date('2026-01-02'),
      updatedAt: new Date('2026-01-02'),
      deletedAt: null,
    },
    asset: makeAsset(assetOverrides),
  };
}

describe('AdminProductImagesService', () => {
  let service: AdminProductImagesService;
  let repo: Partial<ProductsRepository>;
  let images: Partial<ProductImagesRepository>;
  let storage: { getPublicUrl: ReturnType<typeof vi.fn>; deleteObject: ReturnType<typeof vi.fn> };
  let txManager: Partial<TransactionManager>;

  const dummyTx = {
    select: vi.fn(() => ({ from: vi.fn(() => ({ where: vi.fn(() => []) })) })),
  } as unknown as Tx;

  beforeEach(() => {
    repo = {
      findById: vi.fn().mockResolvedValue(makeProduct()),
      lockProduct: vi.fn(),
      findVariantsByProductId: vi.fn().mockResolvedValue([]),
      findImagesByProductId: vi.fn().mockResolvedValue([]),
      findCertificationsByProductId: vi.fn().mockResolvedValue([]),
    };
    images = {
      findWithAsset: vi.fn().mockResolvedValue(makeRow()),
      reviewAsset: vi.fn().mockResolvedValue(makeAsset({ status: 'PUBLISHED' })),
      audit: vi.fn(),
      findForReview: vi.fn().mockResolvedValue({ items: [], total: 0 }),
    };
    storage = {
      getPublicUrl: vi.fn().mockReturnValue('https://cdn.ocopify.test/x.webp'),
      deleteObject: vi.fn().mockResolvedValue(undefined),
    };
    txManager = {
      runAsAdmin: vi
        .fn()
        .mockImplementation((_actor: string, callback: (tx: Tx) => Promise<unknown>) =>
          callback(dummyTx),
        ),
    };
    service = new AdminProductImagesService(
      repo as ProductsRepository,
      images as ProductImagesRepository,
      txManager as TransactionManager,
      storage as unknown as StorageProvider,
      passThroughCache(),
    );
  });

  describe('hàng chờ', () => {
    it('đọc ảnh PENDING theo mặc định của query và dựng meta phân trang', async () => {
      (images.findForReview as ReturnType<typeof vi.fn>).mockResolvedValue({
        items: [
          {
            ...makeRow(),
            productId: PRODUCT_ID,
            productName: 'Chè',
            productSlug: 'che',
            vendorId: VENDOR_ID,
            vendorName: 'HTX Tà Xùa',
          },
        ],
        total: 41,
      });

      const result = await service.listQueue({ page: 2, limit: 20, status: 'PENDING' }, ADMIN_ID);

      expect(images.findForReview).toHaveBeenCalledWith('PENDING', 2, 20, dummyTx);
      expect(result.meta).toEqual({ page: 2, limit: 20, total: 41, totalPages: 3 });
      expect(result.items[0]).toMatchObject({
        id: IMAGE_ID,
        productName: 'Chè',
        vendorName: 'HTX Tà Xùa',
        status: 'PENDING',
        image: { url: 'https://cdn.ocopify.test/x.webp' },
      });
    });

    it('không trả URL cho ảnh bị từ chối vì tệp đã xoá', async () => {
      (images.findForReview as ReturnType<typeof vi.fn>).mockResolvedValue({
        items: [
          {
            ...makeRow({ status: 'REJECTED' }),
            productId: PRODUCT_ID,
            productName: 'Chè',
            productSlug: 'che',
            vendorId: VENDOR_ID,
            vendorName: null,
          },
        ],
        total: 1,
      });

      const result = await service.listQueue({ page: 1, limit: 20, status: 'REJECTED' }, ADMIN_ID);

      expect(result.items[0]?.image).toBeNull();
    });
  });

  describe('duyệt', () => {
    it('nâng ảnh PENDING lên PUBLISHED dưới khoá sản phẩm và ghi nhật ký', async () => {
      await service.approve(IMAGE_ID, ADMIN_ID);

      expect(repo.lockProduct).toHaveBeenCalledWith(PRODUCT_ID, dummyTx);
      expect(images.reviewAsset).toHaveBeenCalledWith(ASSET_ID, 'PUBLISHED', dummyTx);
      expect(images.audit).toHaveBeenCalledWith(
        ADMIN_ID,
        VENDOR_ID,
        IMAGE_ID,
        'PRODUCT_IMAGE_APPROVED',
        dummyTx,
      );
      expect(storage.deleteObject).not.toHaveBeenCalled();
    });

    it('trả 404 khi không có ảnh', async () => {
      (images.findWithAsset as ReturnType<typeof vi.fn>).mockResolvedValue(null);

      await expect(service.approve(IMAGE_ID, ADMIN_ID)).rejects.toThrow(ProductImageNotFoundError);
    });

    it.each(['PUBLISHED', 'REJECTED'] as const)('trả 409 khi ảnh đang %s', async (status) => {
      (images.findWithAsset as ReturnType<typeof vi.fn>).mockResolvedValue(makeRow({ status }));

      await expect(service.approve(IMAGE_ID, ADMIN_ID)).rejects.toThrow(ProductImageStateError);
      expect(images.reviewAsset).not.toHaveBeenCalled();
    });

    it('trả 409 khi người khác vừa xử lý xong giữa hai lần đọc', async () => {
      (images.reviewAsset as ReturnType<typeof vi.fn>).mockResolvedValue(null);

      await expect(service.approve(IMAGE_ID, ADMIN_ID)).rejects.toThrow(ProductImageStateError);
    });
  });

  describe('từ chối', () => {
    it('đánh dấu REJECTED rồi xoá tệp sau khi commit', async () => {
      (images.reviewAsset as ReturnType<typeof vi.fn>).mockResolvedValue(
        makeAsset({ status: 'REJECTED' }),
      );

      await service.reject(IMAGE_ID, ADMIN_ID);

      expect(images.reviewAsset).toHaveBeenCalledWith(ASSET_ID, 'REJECTED', dummyTx);
      expect(storage.deleteObject).toHaveBeenCalledWith('media/public/abc.webp');
      const reviewOrder = (images.reviewAsset as ReturnType<typeof vi.fn>).mock
        .invocationCallOrder[0];
      const deleteOrder = storage.deleteObject.mock.invocationCallOrder[0];
      expect(reviewOrder).toBeLessThan(deleteOrder ?? 0);
    });

    it('không xoá tệp khi giao dịch hỏng', async () => {
      (images.reviewAsset as ReturnType<typeof vi.fn>).mockResolvedValue(null);

      await expect(service.reject(IMAGE_ID, ADMIN_ID)).rejects.toThrow(ProductImageStateError);
      expect(storage.deleteObject).not.toHaveBeenCalled();
    });

    it('vẫn thành công khi xoá tệp lỗi, vì tệp mồ côi không lộ gì', async () => {
      storage.deleteObject.mockRejectedValue(new Error('R2 down'));

      await expect(service.reject(IMAGE_ID, ADMIN_ID)).resolves.toBeDefined();
    });

    it('trả 409 khi ảnh đã được duyệt', async () => {
      (images.findWithAsset as ReturnType<typeof vi.fn>).mockResolvedValue(
        makeRow({ status: 'PUBLISHED' }),
      );

      await expect(service.reject(IMAGE_ID, ADMIN_ID)).rejects.toThrow(ProductImageStateError);
      expect(storage.deleteObject).not.toHaveBeenCalled();
    });
  });
});
