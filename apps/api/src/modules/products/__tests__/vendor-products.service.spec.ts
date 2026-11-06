import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { AuthContext } from '@/common/index.js';
import { passThroughCache } from '@/core/cache/__tests__/cache.test-double.js';
import { type Tx } from '@/core/database/drizzle.module.js';
import { type TransactionManager } from '@/core/database/transaction.manager.js';
import { type StorageProvider } from '@/integrations/storage/storage.interface.js';
import {
  ProductCategoryRequiredError,
  ProductCertificationNotFoundError,
  ProductCertificationStateError,
  ProductNotFoundError,
  ProductPublishedFieldsLockedError,
  ProductStatusTransitionError,
  ProductVariantDefaultLockedError,
  ProductVariantNotFoundError,
  VendorContextRequiredError,
} from '@/modules/products/errors/product.errors.js';
import type {
  ProductCertificationEntity,
  ProductEntity,
  ProductVariantEntity,
} from '@/modules/products/product.mapper.js';
import { type ProductsRepository } from '@/modules/products/products.repository.js';
import { VendorProductsService } from '@/modules/products/vendor-products.service.js';

const VENDOR_A = '22222222-2222-2222-2222-222222222222';
const VENDOR_B = '33333333-3333-3333-3333-333333333333';
const PRODUCT_ID = '44444444-4444-4444-4444-444444444444';
const VARIANT_ID = '55555555-5555-5555-5555-555555555555';
const USER_ID = '11111111-1111-1111-1111-111111111111';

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
    // Added by the cart-engine merge: jsonb, NOT NULL, defaults to an empty list.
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

function makeVariant(overrides: Partial<ProductVariantEntity> = {}): ProductVariantEntity {
  return {
    id: VARIANT_ID,
    productId: PRODUCT_ID,
    vendorId: VENDOR_A,
    sku: 'CST-250G',
    name: 'Hộp 250g',
    priceMinor: 250000n,
    stockQuantity: 12,
    currencyCode: 'VND',
    isDefault: true,
    isActive: true,
    attributes: {},
    netWeightGrams: null,
    grossWeightGrams: null,
    lengthCm: null,
    widthCm: null,
    heightCm: null,
    shelfLifeDays: null,
    packagingSpec: null,
    createdAt: new Date('2026-01-01'),
    updatedAt: new Date('2026-01-01'),
    deletedAt: null,
    ...overrides,
  };
}

describe('VendorProductsService', () => {
  let service: VendorProductsService;
  let repo: Partial<ProductsRepository>;
  let txManager: Partial<TransactionManager>;
  let storage: Partial<StorageProvider>;

  // `readProductDetail` finishes every mutation with three plain selects; the
  // chain below is the smallest shape that satisfies them.
  const dummyTx = {
    select: vi.fn(() => ({ from: vi.fn(() => ({ where: vi.fn(() => []) })) })),
  } as unknown as Tx;

  beforeEach(() => {
    repo = {
      findById: vi.fn().mockResolvedValue(makeProduct()),
      findBySlug: vi.fn().mockResolvedValue(null),
      findVariantById: vi.fn().mockResolvedValue(makeVariant()),
      findVariantsByProductId: vi.fn().mockResolvedValue([]),
      findVariantsByProductIds: vi.fn().mockResolvedValue([]),
      findImagesByProductId: vi.fn().mockResolvedValue([]),
      findPrimaryImagesByProductIds: vi.fn().mockResolvedValue([]),
      findCertificationsByProductId: vi.fn().mockResolvedValue([]),
      findAllForVendor: vi.fn().mockResolvedValue({ items: [], total: 0 }),
      countVendorCatalogStats: vi
        .fn()
        .mockResolvedValue({ sellingSkuCount: 7, lowStockCount: 2, outOfStockCount: 1 }),
      lockProduct: vi.fn(),
      validateReferences: vi.fn(),
      isCategoryAssignable: vi.fn().mockResolvedValue(true),
      createProduct: vi.fn().mockResolvedValue(makeProduct()),
      auditVendorMutation: vi.fn(),
      updateProduct: vi.fn().mockResolvedValue(makeProduct()),
      updateVariant: vi.fn().mockResolvedValue(makeVariant()),
      updateVariantStock: vi.fn().mockResolvedValue(makeVariant({ stockQuantity: 0 })),
      archiveVariant: vi.fn(),
      submitProductForReview: vi.fn().mockResolvedValue(makeProduct({ status: 'PENDING_REVIEW' })),
      withdrawProductFromSale: vi
        .fn()
        .mockResolvedValue(makeProduct({ status: 'DRAFT', publishedAt: null })),
    };

    storage = { getPublicUrl: vi.fn().mockReturnValue('https://cdn.ocopify.test/x.png') };

    txManager = {
      runInRequestContext: vi
        .fn()
        .mockImplementation((callback: (tx: Tx) => Promise<unknown>) => callback(dummyTx)),
    };

    service = new VendorProductsService(
      repo as ProductsRepository,
      txManager as TransactionManager,
      storage as StorageProvider,
      passThroughCache(),
    );
  });

  it('từ chối mọi thao tác khi phiên chưa gắn với gian hàng nào', async () => {
    await expect(service.getProduct(PRODUCT_ID, staffOf(undefined))).rejects.toThrow(
      VendorContextRequiredError,
    );
  });

  it('chạy mọi endpoint trong access context của request, không ở chế độ admin', async () => {
    await service.getProduct(PRODUCT_ID, staffOf(VENDOR_A));

    expect(txManager.runInRequestContext).toHaveBeenCalledTimes(1);
  });

  it('trả 404 khi sản phẩm thuộc gian hàng khác, không trả 403', async () => {
    (repo.findById as ReturnType<typeof vi.fn>).mockResolvedValue(
      makeProduct({ vendorId: VENDOR_B }),
    );

    await expect(service.getProduct(PRODUCT_ID, staffOf(VENDOR_A))).rejects.toThrow(
      ProductNotFoundError,
    );
  });

  it('trả ba thẻ số đếm trên toàn bộ gian hàng trong meta của danh sách', async () => {
    const result = await service.listProducts(
      { page: 1, limit: 20, sortBy: 'createdAt', sortOrder: 'desc' },
      staffOf(VENDOR_A),
    );

    expect(result.meta.stats).toEqual({
      sellingSkuCount: 7,
      lowStockCount: 2,
      outOfStockCount: 1,
    });
    expect(result.meta.totalPages).toBe(0);
  });

  describe('gửi duyệt', () => {
    it('chặn khi sản phẩm còn ở danh mục chưa phân loại (Q68)', async () => {
      (repo.isCategoryAssignable as ReturnType<typeof vi.fn>).mockResolvedValue(false);

      await expect(service.submitForReview(PRODUCT_ID, staffOf(VENDOR_A))).rejects.toThrow(
        ProductCategoryRequiredError,
      );
      expect(repo.submitProductForReview).not.toHaveBeenCalled();
    });

    it('chuyển bản thảo sang chờ duyệt và ghi nhật ký kiểm toán', async () => {
      await service.submitForReview(PRODUCT_ID, staffOf(VENDOR_A));

      expect(repo.submitProductForReview).toHaveBeenCalledWith(PRODUCT_ID, dummyTx);
      expect(repo.auditVendorMutation).toHaveBeenCalledWith(
        USER_ID,
        VENDOR_A,
        PRODUCT_ID,
        'VENDOR_PRODUCT_SUBMITTED',
        dummyTx,
      );
    });

    it('từ chối gửi duyệt khi sản phẩm đang PUBLISHED', async () => {
      (repo.findById as ReturnType<typeof vi.fn>).mockResolvedValue(
        makeProduct({ status: 'PUBLISHED', publishedAt: new Date('2026-02-01') }),
      );

      await expect(service.submitForReview(PRODUCT_ID, staffOf(VENDOR_A))).rejects.toThrow(
        ProductStatusTransitionError,
      );
      expect(repo.submitProductForReview).not.toHaveBeenCalled();
    });

    it('từ chối gửi duyệt lần hai khi sản phẩm đã ở PENDING_REVIEW', async () => {
      (repo.findById as ReturnType<typeof vi.fn>).mockResolvedValue(
        makeProduct({ status: 'PENDING_REVIEW' }),
      );

      await expect(service.submitForReview(PRODUCT_ID, staffOf(VENDOR_A))).rejects.toThrow(
        ProductStatusTransitionError,
      );
    });
  });

  describe('tạm ẩn', () => {
    it('rút sản phẩm đang bán về bản thảo và ghi nhật ký kiểm toán', async () => {
      (repo.findById as ReturnType<typeof vi.fn>).mockResolvedValue(
        makeProduct({ status: 'PUBLISHED', publishedAt: new Date('2026-02-01') }),
      );

      await service.withdrawFromSale(PRODUCT_ID, staffOf(VENDOR_A));

      expect(repo.withdrawProductFromSale).toHaveBeenCalledWith(PRODUCT_ID, dummyTx);
      expect(repo.auditVendorMutation).toHaveBeenCalledWith(
        USER_ID,
        VENDOR_A,
        PRODUCT_ID,
        'VENDOR_PRODUCT_UNPUBLISHED',
        dummyTx,
      );
    });

    it('từ chối tạm ẩn một bản thảo ở tầng service, không để trigger bắn 42501', async () => {
      await expect(service.withdrawFromSale(PRODUCT_ID, staffOf(VENDOR_A))).rejects.toThrow(
        ProductStatusTransitionError,
      );
      expect(repo.withdrawProductFromSale).not.toHaveBeenCalled();
    });

    it('từ chối tạm ẩn sản phẩm đang chờ duyệt', async () => {
      (repo.findById as ReturnType<typeof vi.fn>).mockResolvedValue(
        makeProduct({ status: 'PENDING_REVIEW' }),
      );

      await expect(service.withdrawFromSale(PRODUCT_ID, staffOf(VENDOR_A))).rejects.toThrow(
        ProductStatusTransitionError,
      );
    });
  });

  describe('tham chiếu ngành hàng và tỉnh', () => {
    it('kiểm tham chiếu khi tạo sản phẩm', async () => {
      await service.createProduct(
        {
          name: 'Chè Tà Xùa',
          slug: 'che-ta-xua',
          categoryId: '66666666-6666-6666-6666-666666666666',
          originProvinceId: '77777777-7777-7777-7777-777777777777',
        },
        staffOf(VENDOR_A),
      );

      expect(repo.validateReferences).toHaveBeenCalledWith(
        VENDOR_A,
        '66666666-6666-6666-6666-666666666666',
        '77777777-7777-7777-7777-777777777777',
        dummyTx,
      );
    });

    it('khi sửa, lấy tỉnh hiện tại và bỏ qua ngành hàng không đổi (ngành hàng tạm bị RLS ẩn)', async () => {
      await service.updateProduct(PRODUCT_ID, { summary: 'Trà cổ thụ' }, staffOf(VENDOR_A));

      expect(repo.validateReferences).toHaveBeenCalledWith(
        VENDOR_A,
        null,
        '77777777-7777-7777-7777-777777777777',
        dummyTx,
      );
    });

    it('khi sửa gửi lại đúng ngành hàng hiện tại thì cũng không kiểm lại', async () => {
      await service.updateProduct(
        PRODUCT_ID,
        { categoryId: '66666666-6666-6666-6666-666666666666' },
        staffOf(VENDOR_A),
      );

      expect(repo.validateReferences).toHaveBeenCalledWith(
        VENDOR_A,
        null,
        '77777777-7777-7777-7777-777777777777',
        dummyTx,
      );
    });

    it('khi đổi sang ngành hàng khác thì kiểm ngành hàng mới', async () => {
      await service.updateProduct(
        PRODUCT_ID,
        { categoryId: '88888888-8888-8888-8888-888888888888' },
        staffOf(VENDOR_A),
      );

      expect(repo.validateReferences).toHaveBeenCalledWith(
        VENDOR_A,
        '88888888-8888-8888-8888-888888888888',
        '77777777-7777-7777-7777-777777777777',
        dummyTx,
      );
    });
  });

  describe('sửa sản phẩm đang PUBLISHED', () => {
    beforeEach(() => {
      (repo.findById as ReturnType<typeof vi.fn>).mockResolvedValue(
        makeProduct({ status: 'PUBLISHED', publishedAt: new Date('2026-02-01') }),
      );
    });

    it('cho sửa mô tả ngắn và mô tả chi tiết', async () => {
      await service.updateProduct(
        PRODUCT_ID,
        { summary: 'Trà cổ thụ Tà Xùa', description: 'Hái tay' },
        staffOf(VENDOR_A),
      );

      expect(repo.updateProduct).toHaveBeenCalled();
    });

    it('từ chối sửa tên, slug, ngành hàng và tỉnh xuất xứ', async () => {
      await expect(
        service.updateProduct(PRODUCT_ID, { name: 'Tên mới' }, staffOf(VENDOR_A)),
      ).rejects.toThrow(ProductPublishedFieldsLockedError);
      expect(repo.updateProduct).not.toHaveBeenCalled();
    });

    it('từ chối sửa quy cách đóng gói của biến thể', async () => {
      await expect(
        service.updateVariant(VARIANT_ID, { netWeightGrams: 250 }, staffOf(VENDOR_A)),
      ).rejects.toThrow(ProductPublishedFieldsLockedError);
    });

    it('cho sửa giá và tồn kho của biến thể', async () => {
      await service.updateVariant(VARIANT_ID, { priceMinor: 260000 }, staffOf(VENDOR_A));

      expect(repo.updateVariant).toHaveBeenCalled();
    });
  });

  describe('tồn kho', () => {
    it('cập nhật tồn kho của biến thể và ghi nhật ký kiểm toán có vendorId', async () => {
      const variant = await service.updateVariantStock(
        VARIANT_ID,
        { stockQuantity: 0 },
        staffOf(VENDOR_A),
      );

      expect(variant.stockQuantity).toBe(0);
      expect(repo.auditVendorMutation).toHaveBeenCalledWith(
        USER_ID,
        VENDOR_A,
        PRODUCT_ID,
        'VENDOR_VARIANT_STOCK_UPDATED',
        dummyTx,
      );
    });

    it('từ chối tạm hết hàng biến thể mặc định, vì cả sản phẩm sẽ rụng khỏi gian hàng', async () => {
      await expect(
        service.updateVariantStock(
          VARIANT_ID,
          { stockQuantity: 0, isActive: false },
          staffOf(VENDOR_A),
        ),
      ).rejects.toThrow(ProductVariantDefaultLockedError);
    });

    it('trả 404 khi biến thể thuộc gian hàng khác', async () => {
      (repo.findVariantById as ReturnType<typeof vi.fn>).mockResolvedValue(
        makeVariant({ vendorId: VENDOR_B }),
      );

      await expect(
        service.updateVariantStock(VARIANT_ID, { stockQuantity: 1 }, staffOf(VENDOR_A)),
      ).rejects.toThrow(ProductVariantNotFoundError);
    });
  });

  describe('xóa biến thể', () => {
    it('xóa được biến thể thường', async () => {
      (repo.findVariantById as ReturnType<typeof vi.fn>).mockResolvedValue(
        makeVariant({ isDefault: false }),
      );

      await service.archiveVariant(VARIANT_ID, staffOf(VENDOR_A));

      expect(repo.archiveVariant).toHaveBeenCalledWith(VARIANT_ID, dummyTx);
    });

    it('từ chối xóa biến thể mặc định của sản phẩm đang bán', async () => {
      (repo.findById as ReturnType<typeof vi.fn>).mockResolvedValue(
        makeProduct({ status: 'PUBLISHED', publishedAt: new Date('2026-02-01') }),
      );

      await expect(service.archiveVariant(VARIANT_ID, staffOf(VENDOR_A))).rejects.toThrow(
        ProductVariantDefaultLockedError,
      );
      expect(repo.archiveVariant).not.toHaveBeenCalled();
    });
  });

  describe('gia hạn chứng nhận OCOP', () => {
    const CERT_ID = '88888888-8888-8888-8888-888888888888';
    const ASSET_ID = '99999999-9999-9999-9999-999999999999';
    const body = {
      certificateNumber: 'HG-OCOP-2026-0001',
      issuingAuthority: 'UBND tỉnh Yên Bái',
      issuedAt: new Date('2026-01-01'),
      expiresAt: new Date('2029-01-01'),
      documentAssetId: ASSET_ID,
    };

    function makeCertification(
      overrides: Partial<ProductCertificationEntity> = {},
    ): ProductCertificationEntity {
      return {
        id: CERT_ID,
        productId: PRODUCT_ID,
        vendorId: VENDOR_A,
        starRating: 4,
        certificateNumber: 'HG-OCOP-2023-0142',
        issuingAuthority: 'UBND tỉnh Yên Bái',
        issuedAt: new Date('2023-01-01'),
        expiresAt: new Date('2026-12-30'),
        documentAssetId: ASSET_ID,
        status: 'VERIFIED',
        isCurrent: true,
        verifiedByUserId: USER_ID,
        verifiedAt: new Date('2023-02-01'),
        createdAt: new Date('2023-01-01'),
        updatedAt: new Date('2023-02-01'),
        deletedAt: null,
        renewsCertificationId: null,
        reviewNote: null,
        ...overrides,
      };
    }

    beforeEach(() => {
      Object.assign(repo, {
        findCertificationForRenewal: vi.fn().mockResolvedValue(makeCertification()),
        findOwnDocumentAsset: vi.fn().mockResolvedValue({ id: ASSET_ID }),
        findProductNameAndSlug: vi.fn().mockResolvedValue({ name: 'Chè', slug: 'che' }),
        createRenewal: vi
          .fn()
          .mockResolvedValue(makeCertification({ id: 'new', status: 'PENDING', isCurrent: false })),
      });
    });

    it('tạo bản gia hạn PENDING trỏ về chứng nhận cũ', async () => {
      const result = await service.renewCertification(CERT_ID, body, staffOf(VENDOR_A));

      expect(repo.createRenewal).toHaveBeenCalledWith(
        expect.objectContaining({ id: CERT_ID }),
        body,
        dummyTx,
      );
      expect(result.status).toBe('PENDING');
      expect(result.isCurrent).toBe(false);
    });

    it('không gia hạn chứng nhận của gian hàng khác', async () => {
      (repo.findCertificationForRenewal as ReturnType<typeof vi.fn>).mockResolvedValue(null);

      await expect(service.renewCertification(CERT_ID, body, staffOf(VENDOR_B))).rejects.toThrow(
        ProductCertificationNotFoundError,
      );
      expect(repo.createRenewal).not.toHaveBeenCalled();
    });

    it('chỉ gia hạn bản hiện hành đã duyệt', async () => {
      (repo.findCertificationForRenewal as ReturnType<typeof vi.fn>).mockResolvedValue(
        makeCertification({ status: 'PENDING', isCurrent: false }),
      );

      await expect(service.renewCertification(CERT_ID, body, staffOf(VENDOR_A))).rejects.toThrow(
        ProductCertificationStateError,
      );
    });

    it('từ chối tài liệu không thuộc gian hàng', async () => {
      (repo.findOwnDocumentAsset as ReturnType<typeof vi.fn>).mockResolvedValue(null);

      await expect(service.renewCertification(CERT_ID, body, staffOf(VENDOR_A))).rejects.toThrow(
        ProductCertificationStateError,
      );
      expect(repo.createRenewal).not.toHaveBeenCalled();
    });

    describe('bổ sung hồ sơ', () => {
      it('đưa bản NEED_INFO về PENDING', async () => {
        (repo.findCertificationForRenewal as ReturnType<typeof vi.fn>).mockResolvedValue(
          makeCertification({
            status: 'NEED_INFO',
            isCurrent: false,
            renewsCertificationId: 'old',
          }),
        );
        Object.assign(repo, {
          resubmitRenewal: vi
            .fn()
            .mockResolvedValue(makeCertification({ status: 'PENDING', isCurrent: false })),
        });

        const result = await service.resubmitRenewal(CERT_ID, body, staffOf(VENDOR_A));

        expect(repo.resubmitRenewal).toHaveBeenCalledWith(CERT_ID, VENDOR_A, body, dummyTx);
        expect(result.status).toBe('PENDING');
      });

      it('từ chối bản không ở trạng thái NEED_INFO', async () => {
        await expect(service.resubmitRenewal(CERT_ID, body, staffOf(VENDOR_A))).rejects.toThrow(
          ProductCertificationStateError,
        );
      });
    });
  });

  describe('khai chứng nhận mới', () => {
    const ASSET_ID = '99999999-9999-9999-9999-999999999999';
    const body = {
      starRating: 4 as const,
      certificateNumber: 'HG-OCOP-2026-0001',
      issuingAuthority: 'UBND tỉnh Yên Bái',
      issuedAt: new Date('2026-01-01'),
      expiresAt: new Date('2029-01-01'),
      documentAssetId: ASSET_ID,
      isCurrent: false as const,
    };

    function makeCert(
      overrides: Partial<ProductCertificationEntity> = {},
    ): ProductCertificationEntity {
      return {
        id: 'cert-1',
        productId: PRODUCT_ID,
        vendorId: VENDOR_A,
        starRating: 4,
        certificateNumber: 'HG-OCOP-2023-0142',
        issuingAuthority: 'UBND tỉnh Yên Bái',
        issuedAt: new Date('2023-01-01'),
        expiresAt: new Date('2026-12-30'),
        documentAssetId: ASSET_ID,
        status: 'PENDING',
        isCurrent: false,
        verifiedByUserId: null,
        verifiedAt: null,
        createdAt: new Date('2023-01-01'),
        updatedAt: new Date('2023-01-01'),
        deletedAt: null,
        renewsCertificationId: null,
        reviewNote: null,
        ...overrides,
      };
    }

    beforeEach(() => {
      Object.assign(repo, {
        findOwnDocumentAsset: vi.fn().mockResolvedValue({ id: ASSET_ID }),
        createCertification: vi.fn().mockResolvedValue(makeCert()),
      });
    });

    it('tạo chứng nhận PENDING, không hiện hành, và ghi nhật ký kiểm toán', async () => {
      const result = await service.createCertification(PRODUCT_ID, body, staffOf(VENDOR_A));

      expect(repo.createCertification).toHaveBeenCalledWith(PRODUCT_ID, VENDOR_A, body, dummyTx);
      expect(repo.auditVendorMutation).toHaveBeenCalledWith(
        USER_ID,
        VENDOR_A,
        PRODUCT_ID,
        'VENDOR_PRODUCT_CERTIFICATION_DECLARED',
        dummyTx,
      );
      expect(result.status).toBe('PENDING');
      expect(result.isCurrent).toBe(false);
      expect(result.renewsCertificationId).toBeNull();
      expect(result.productName).toBe('Chè Shan Tuyết');
    });

    it('từ chối khi phiên chưa gắn với gian hàng nào (403)', async () => {
      await expect(
        service.createCertification(PRODUCT_ID, body, staffOf(undefined)),
      ).rejects.toThrow(VendorContextRequiredError);
    });

    it('trả 404 khi sản phẩm thuộc gian hàng khác', async () => {
      await expect(
        service.createCertification(PRODUCT_ID, body, staffOf(VENDOR_B)),
      ).rejects.toThrow(ProductNotFoundError);
      expect(repo.createCertification).not.toHaveBeenCalled();
    });

    it('trả 409 khi sản phẩm đã có chứng nhận hiện hành (Q69), chỉ sang gia hạn', async () => {
      (repo.findCertificationsByProductId as ReturnType<typeof vi.fn>).mockResolvedValue([
        makeCert({ status: 'VERIFIED', isCurrent: true }),
      ]);

      await expect(
        service.createCertification(PRODUCT_ID, body, staffOf(VENDOR_A)),
      ).rejects.toThrow(ProductCertificationStateError);
      expect(repo.createCertification).not.toHaveBeenCalled();
    });

    it('trả 409 khi đã có một khai mới đang mở (Q69)', async () => {
      (repo.findCertificationsByProductId as ReturnType<typeof vi.fn>).mockResolvedValue([
        makeCert({ status: 'NEED_INFO', reviewNote: 'Thiếu dấu' }),
      ]);

      await expect(
        service.createCertification(PRODUCT_ID, body, staffOf(VENDOR_A)),
      ).rejects.toThrow(ProductCertificationStateError);
    });

    it('không tính bản gia hạn đang mở là một khai mới', async () => {
      (repo.findCertificationsByProductId as ReturnType<typeof vi.fn>).mockResolvedValue([
        makeCert({ renewsCertificationId: 'older' }),
      ]);

      await expect(
        service.createCertification(PRODUCT_ID, body, staffOf(VENDOR_A)),
      ).resolves.toBeDefined();
    });

    it('từ chối tài liệu không thuộc gian hàng', async () => {
      (repo.findOwnDocumentAsset as ReturnType<typeof vi.fn>).mockResolvedValue(null);

      await expect(
        service.createCertification(PRODUCT_ID, body, staffOf(VENDOR_A)),
      ).rejects.toThrow(ProductCertificationStateError);
      expect(repo.createCertification).not.toHaveBeenCalled();
    });
  });
});
