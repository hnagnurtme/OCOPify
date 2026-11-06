import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { AuthContext } from '@/common/index.js';
import { passThroughCache } from '@/core/cache/__tests__/cache.test-double.js';
import { type Tx } from '@/core/database/drizzle.module.js';
import { type TransactionManager } from '@/core/database/transaction.manager.js';
import { type StorageProvider } from '@/integrations/storage/storage.interface.js';
import {
  ProductImageAssetInvalidError,
  ProductImageNotFoundError,
  ProductImageStateError,
  ProductNotFoundError,
  VendorContextRequiredError,
} from '@/modules/products/errors/product.errors.js';
import {
  type ProductImagesRepository,
  type ProductImageWithAsset,
} from '@/modules/products/product-images.repository.js';
import type {
  MediaAssetEntity,
  ProductEntity,
  ProductImageEntity,
} from '@/modules/products/product.mapper.js';
import { type ProductsRepository } from '@/modules/products/products.repository.js';
import {
  MAX_PRODUCT_IMAGES,
  VendorProductImagesService,
} from '@/modules/products/vendor-product-images.service.js';

const VENDOR_A = '22222222-2222-2222-2222-222222222222';
const VENDOR_B = '33333333-3333-3333-3333-333333333333';
const PRODUCT_ID = '44444444-4444-4444-4444-444444444444';
const USER_ID = '11111111-1111-1111-1111-111111111111';
const ASSET_ID = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa';
const IMAGE_ID = 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb';

function staffOf(vendorId: string | undefined): AuthContext {
  return {
    id: USER_ID,
    email: 'chu.nhiem@htx.test',
    jti: 'jti',
    role: 'VENDOR_STAFF',
    activeVendorId: vendorId,
    ...(vendorId === undefined ? {} : { activeVendorRole: 'STAFF' as const }),
  };
}

function makeProduct(overrides: Partial<ProductEntity> = {}): ProductEntity {
  return {
    id: PRODUCT_ID,
    vendorId: VENDOR_A,
    categoryId: '66666666-6666-6666-6666-666666666666',
    originProvinceId: '77777777-7777-7777-7777-777777777777',
    name: 'Chè Shan Tuyết',
    slug: 'che-shan-tuyet',
    summary: null,
    description: null,
    specifications: [],
    status: 'DRAFT',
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
    ...overrides,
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
    vendorId: VENDOR_A,
    createdByUserId: USER_ID,
    createdAt: new Date('2026-01-01'),
    updatedAt: new Date('2026-01-01'),
    deletedAt: null,
    ...overrides,
  };
}

function makeRow(
  imageId: string,
  sortOrder: number,
  asset: Partial<MediaAssetEntity> = {},
): ProductImageWithAsset {
  const image: ProductImageEntity = {
    id: imageId,
    productId: PRODUCT_ID,
    assetId: asset.id ?? `asset-${imageId}`,
    altText: null,
    sortOrder,
    createdAt: new Date('2026-01-01'),
    updatedAt: new Date('2026-01-01'),
    deletedAt: null,
  };
  return { image, asset: makeAsset({ id: image.assetId, ...asset }) };
}

describe('VendorProductImagesService', () => {
  let service: VendorProductImagesService;
  let repo: Partial<ProductsRepository>;
  let images: Partial<ProductImagesRepository>;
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
      auditVendorMutation: vi.fn(),
    };
    images = {
      findAsset: vi.fn().mockResolvedValue(makeAsset()),
      listForProduct: vi.fn().mockResolvedValue([]),
      insert: vi.fn().mockResolvedValue({ id: IMAGE_ID }),
      findWithAsset: vi.fn().mockResolvedValue(makeRow(IMAGE_ID, 0, { status: 'PENDING' })),
      softDelete: vi.fn(),
      setSortOrder: vi.fn(),
      audit: vi.fn(),
    };
    txManager = {
      runInRequestContext: vi
        .fn()
        .mockImplementation((callback: (tx: Tx) => Promise<unknown>) => callback(dummyTx)),
    };

    service = new VendorProductImagesService(
      repo as ProductsRepository,
      images as ProductImagesRepository,
      txManager as TransactionManager,
      {
        getPublicUrl: vi.fn().mockReturnValue('https://cdn.ocopify.test/x.webp'),
      } as unknown as StorageProvider,
      passThroughCache(),
    );
  });

  describe('gắn ảnh', () => {
    it('gắn ảnh PENDING của chính gian hàng vào cuối album, trong chế độ vendor', async () => {
      (images.listForProduct as ReturnType<typeof vi.fn>).mockResolvedValue([
        makeRow('img-1', 0, { status: 'PUBLISHED' }),
        makeRow('img-2', 4, { status: 'PENDING' }),
      ]);

      await service.attachImage(
        PRODUCT_ID,
        { assetId: ASSET_ID, altText: 'Chè' },
        staffOf(VENDOR_A),
      );

      expect(txManager.runInRequestContext).toHaveBeenCalledTimes(1);
      expect(images.insert).toHaveBeenCalledWith(PRODUCT_ID, ASSET_ID, 'Chè', 5, dummyTx);
      expect(images.audit).toHaveBeenCalledWith(
        USER_ID,
        VENDOR_A,
        IMAGE_ID,
        'VENDOR_PRODUCT_IMAGE_ATTACHED',
        dummyTx,
      );
    });

    it('từ chối khi phiên chưa gắn với gian hàng nào (403)', async () => {
      await expect(
        service.attachImage(PRODUCT_ID, { assetId: ASSET_ID }, staffOf(undefined)),
      ).rejects.toThrow(VendorContextRequiredError);
    });

    it('trả 404 khi sản phẩm thuộc gian hàng khác', async () => {
      await expect(
        service.attachImage(PRODUCT_ID, { assetId: ASSET_ID }, staffOf(VENDOR_B)),
      ).rejects.toThrow(ProductNotFoundError);
      expect(images.insert).not.toHaveBeenCalled();
    });

    it.each([
      ['asset của gian hàng khác', { vendorId: VENDOR_B }],
      ['logo hoặc ảnh bìa đã PUBLISHED', { status: 'PUBLISHED' as const }],
      ['tệp riêng tư (chứng nhận)', { visibility: 'PRIVATE' as const }],
      ['ảnh bị từ chối', { status: 'REJECTED' as const }],
      ['ảnh chưa xác nhận upload', { width: null, height: null }],
    ])('từ chối %s', async (_label, override) => {
      (images.findAsset as ReturnType<typeof vi.fn>).mockResolvedValue(makeAsset(override));

      await expect(
        service.attachImage(PRODUCT_ID, { assetId: ASSET_ID }, staffOf(VENDOR_A)),
      ).rejects.toThrow(ProductImageAssetInvalidError);
      expect(images.insert).not.toHaveBeenCalled();
    });

    it('từ chối asset không tồn tại', async () => {
      (images.findAsset as ReturnType<typeof vi.fn>).mockResolvedValue(null);

      await expect(
        service.attachImage(PRODUCT_ID, { assetId: ASSET_ID }, staffOf(VENDOR_A)),
      ).rejects.toThrow(ProductImageAssetInvalidError);
    });

    it('trả 409 khi ảnh đã gắn vào sản phẩm', async () => {
      (images.listForProduct as ReturnType<typeof vi.fn>).mockResolvedValue([
        makeRow('img-1', 0, { id: ASSET_ID }),
      ]);

      await expect(
        service.attachImage(PRODUCT_ID, { assetId: ASSET_ID }, staffOf(VENDOR_A)),
      ).rejects.toThrow(ProductImageStateError);
    });

    it('trả 409 khi album đã đủ số ảnh tối đa', async () => {
      (images.listForProduct as ReturnType<typeof vi.fn>).mockResolvedValue(
        Array.from({ length: MAX_PRODUCT_IMAGES }, (_, index) =>
          makeRow(`img-${String(index)}`, index),
        ),
      );

      await expect(
        service.attachImage(PRODUCT_ID, { assetId: ASSET_ID }, staffOf(VENDOR_A)),
      ).rejects.toThrow(ProductImageStateError);
    });
  });

  describe('gỡ ảnh', () => {
    it('gỡ được ảnh đang chờ duyệt', async () => {
      await service.removeImage(IMAGE_ID, staffOf(VENDOR_A));

      expect(images.softDelete).toHaveBeenCalledWith(IMAGE_ID, dummyTx);
      expect(images.audit).toHaveBeenCalledWith(
        USER_ID,
        VENDOR_A,
        IMAGE_ID,
        'VENDOR_PRODUCT_IMAGE_REMOVED',
        dummyTx,
      );
    });

    it('gỡ được ảnh bị từ chối ngay cả khi sản phẩm đang bán', async () => {
      (repo.findById as ReturnType<typeof vi.fn>).mockResolvedValue(
        makeProduct({ status: 'PUBLISHED', publishedAt: new Date('2026-02-01') }),
      );
      (images.findWithAsset as ReturnType<typeof vi.fn>).mockResolvedValue(
        makeRow(IMAGE_ID, 0, { status: 'REJECTED' }),
      );

      await service.removeImage(IMAGE_ID, staffOf(VENDOR_A));

      expect(images.softDelete).toHaveBeenCalled();
    });

    it('trả 404 khi không có ảnh đó', async () => {
      (images.findWithAsset as ReturnType<typeof vi.fn>).mockResolvedValue(null);

      await expect(service.removeImage(IMAGE_ID, staffOf(VENDOR_A))).rejects.toThrow(
        ProductImageNotFoundError,
      );
    });

    it('trả 404 về ảnh (không phải về sản phẩm) khi ảnh thuộc gian hàng khác', async () => {
      await expect(service.removeImage(IMAGE_ID, staffOf(VENDOR_B))).rejects.toThrow(
        ProductImageNotFoundError,
      );
      expect(images.softDelete).not.toHaveBeenCalled();
    });

    it('trả 409 khi gỡ ảnh đã duyệt cuối cùng của sản phẩm đang bán', async () => {
      (repo.findById as ReturnType<typeof vi.fn>).mockResolvedValue(
        makeProduct({ status: 'PUBLISHED', publishedAt: new Date('2026-02-01') }),
      );
      const last = makeRow(IMAGE_ID, 0, { status: 'PUBLISHED' });
      (images.findWithAsset as ReturnType<typeof vi.fn>).mockResolvedValue(last);
      (images.listForProduct as ReturnType<typeof vi.fn>).mockResolvedValue([
        last,
        makeRow('img-2', 1, { status: 'PENDING' }),
      ]);

      await expect(service.removeImage(IMAGE_ID, staffOf(VENDOR_A))).rejects.toThrow(
        ProductImageStateError,
      );
      expect(images.softDelete).not.toHaveBeenCalled();
    });

    it('gỡ được ảnh đã duyệt khi còn ảnh đã duyệt khác', async () => {
      (repo.findById as ReturnType<typeof vi.fn>).mockResolvedValue(
        makeProduct({ status: 'PUBLISHED', publishedAt: new Date('2026-02-01') }),
      );
      const target = makeRow(IMAGE_ID, 0, { status: 'PUBLISHED' });
      (images.findWithAsset as ReturnType<typeof vi.fn>).mockResolvedValue(target);
      (images.listForProduct as ReturnType<typeof vi.fn>).mockResolvedValue([
        target,
        makeRow('img-2', 1, { status: 'PUBLISHED' }),
      ]);

      await service.removeImage(IMAGE_ID, staffOf(VENDOR_A));

      expect(images.softDelete).toHaveBeenCalledWith(IMAGE_ID, dummyTx);
    });
  });

  describe('sắp xếp ảnh', () => {
    beforeEach(() => {
      (images.listForProduct as ReturnType<typeof vi.fn>).mockResolvedValue([
        makeRow('img-1', 0),
        makeRow('img-2', 1),
        makeRow('img-3', 2),
      ]);
    });

    it('ghi thứ tự mới từ 0, ảnh đầu là ảnh bìa', async () => {
      await service.reorderImages(
        PRODUCT_ID,
        { imageIds: ['img-3', 'img-1', 'img-2'] },
        staffOf(VENDOR_A),
      );

      expect(images.setSortOrder).toHaveBeenNthCalledWith(1, 'img-3', 0, dummyTx);
      expect(images.setSortOrder).toHaveBeenNthCalledWith(2, 'img-1', 1, dummyTx);
      expect(images.setSortOrder).toHaveBeenNthCalledWith(3, 'img-2', 2, dummyTx);
    });

    it('trả 409 khi danh sách thiếu ảnh', async () => {
      await expect(
        service.reorderImages(PRODUCT_ID, { imageIds: ['img-1', 'img-2'] }, staffOf(VENDOR_A)),
      ).rejects.toThrow(ProductImageStateError);
      expect(images.setSortOrder).not.toHaveBeenCalled();
    });

    it('trả 409 khi danh sách có ảnh lạ', async () => {
      await expect(
        service.reorderImages(
          PRODUCT_ID,
          { imageIds: ['img-1', 'img-2', 'img-x'] },
          staffOf(VENDOR_A),
        ),
      ).rejects.toThrow(ProductImageStateError);
    });

    it('trả 404 khi sản phẩm thuộc gian hàng khác', async () => {
      await expect(
        service.reorderImages(
          PRODUCT_ID,
          { imageIds: ['img-1', 'img-2', 'img-3'] },
          staffOf(VENDOR_B),
        ),
      ).rejects.toThrow(ProductNotFoundError);
    });
  });
});
