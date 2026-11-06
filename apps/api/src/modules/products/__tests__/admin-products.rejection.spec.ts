import { type ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { ClsService } from 'nestjs-cls';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { UserContext } from '@repo/shared-types';

import { passThroughCache } from '@/core/cache/__tests__/cache.test-double.js';
import { type Tx } from '@/core/database/drizzle.module.js';
import { CLS_KEYS, type AppClsStore } from '@/core/database/request-context.js';
import { type TransactionManager } from '@/core/database/transaction.manager.js';
import { ForbiddenActionError } from '@/core/errors/index.js';
import { PoliciesGuard } from '@/core/guards/index.js';
import { type StorageProvider } from '@/integrations/storage/storage.interface.js';
import type { MediaService } from '@/modules/media/index.js';
import { AdminProductsController } from '@/modules/products/admin-products.controller.js';
import { RejectProductSchema } from '@/modules/products/dto/index.js';
import {
  ProductNotFoundError,
  ProductStatusTransitionError,
} from '@/modules/products/errors/product.errors.js';
import { type ProductCertificationService } from '@/modules/products/product-certification.service.js';
import { type ProductPublicationService } from '@/modules/products/product-publication.service.js';
import { buildProductRejectionNotification } from '@/modules/products/product-rejection.js';
import { toProductRejection, type ProductEntity } from '@/modules/products/product.mapper.js';
import type { ProductsPublicRepository } from '@/modules/products/products-public.repository.js';
import { type ProductsRepository } from '@/modules/products/products.repository.js';
import { ProductRejectionSchema } from '@/modules/products/products.response.js';
import { ProductsService } from '@/modules/products/products.service.js';

vi.mock('@/modules/products/product-detail.reader.js', () => ({
  readProductDetail: vi.fn().mockResolvedValue({ id: 'detail' }),
}));

/**
 * `POST admin/products/:id/rejection` (Q37, plan/09 §3.2 nửa B): the body
 * schema, the service's state rule and side effects, and the class-level
 * policy that keeps the endpoint to the platform.
 */

const ADMIN_ID = '11111111-1111-1111-1111-111111111111';
const VENDOR_ID = '22222222-2222-2222-2222-222222222222';
const PRODUCT_ID = '33333333-3333-3333-3333-333333333333';
const OWNER_ID = '55555555-5555-5555-5555-555555555555';
const MANAGER_ID = '66666666-6666-6666-6666-666666666666';
const at = new Date('2026-11-01T03:00:00.000Z');

function productEntity(overrides: Partial<ProductEntity> = {}): ProductEntity {
  return {
    id: PRODUCT_ID,
    vendorId: VENDOR_ID,
    categoryId: randomId(),
    originProvinceId: randomId(),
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
    createdAt: at,
    updatedAt: at,
    deletedAt: null,
    ...overrides,
  };
}

let counter = 0;
function randomId(): string {
  counter += 1;
  return `00000000-0000-0000-0000-${String(counter).padStart(12, '0')}`;
}

describe('RejectProductSchema', () => {
  it('nhận một hoặc nhiều mã trong sáu mã của Figma, ghi chú tuỳ chọn', () => {
    expect(RejectProductSchema.safeParse({ reasonCodes: ['IMAGES_UNCLEAR'] }).success).toBe(true);
    expect(
      RejectProductSchema.safeParse({
        reasonCodes: ['PERISHABLE_NOT_MVP', 'MISSING_DIMENSIONS'],
        note: 'Bổ sung kích thước hộp.',
      }).success,
    ).toBe(true);
  });

  it('đòi ít nhất một mã', () => {
    expect(RejectProductSchema.safeParse({ reasonCodes: [] }).success).toBe(false);
    expect(RejectProductSchema.safeParse({ note: 'thiếu mã' }).success).toBe(false);
  });

  it('từ chối mã ngoài danh sách và trường lạ', () => {
    expect(RejectProductSchema.safeParse({ reasonCodes: ['FRESH_OR_COLD_CHAIN'] }).success).toBe(
      false,
    );
    expect(
      RejectProductSchema.safeParse({ reasonCodes: ['IMAGES_UNCLEAR'], reason: 'x' }).success,
    ).toBe(false);
  });

  it('cắt khoảng trắng của ghi chú và chặn ghi chú quá 1000 ký tự', () => {
    expect(
      RejectProductSchema.parse({ reasonCodes: ['IMAGES_UNCLEAR'], note: '  sửa ảnh  ' }).note,
    ).toBe('sửa ảnh');
    expect(
      RejectProductSchema.safeParse({ reasonCodes: ['IMAGES_UNCLEAR'], note: 'a'.repeat(1001) })
        .success,
    ).toBe(false);
  });
});

describe('toProductRejection', () => {
  it('trả null khi sản phẩm chưa từng bị từ chối', () => {
    expect(toProductRejection(productEntity())).toBeNull();
  });

  it('trả mã, ghi chú và thời điểm, không lộ người từ chối', () => {
    const rejection = toProductRejection(
      productEntity({
        status: 'DRAFT',
        rejectionReasonCodes: ['MISSING_DIMENSIONS'],
        rejectionNote: null,
        rejectedAt: at,
        rejectedByUserId: ADMIN_ID,
      }),
    );

    expect(rejection).toEqual({
      reasonCodes: ['MISSING_DIMENSIONS'],
      note: null,
      rejectedAt: '2026-11-01T03:00:00.000Z',
    });
    expect(ProductRejectionSchema.parse(rejection)).toEqual(rejection);
  });
});

describe('buildProductRejectionNotification', () => {
  it('gửi thông báo SYSTEM trỏ tới trang sản phẩm của gian hàng, kèm nhãn lý do', () => {
    const notification = buildProductRejectionNotification({
      userId: OWNER_ID,
      productId: PRODUCT_ID,
      productName: 'Chè Shan Tuyết',
      reasonCodes: ['MISSING_DIMENSIONS', 'IMAGES_UNCLEAR'],
      rejectedAt: at,
    });

    expect(notification).toMatchObject({
      userId: OWNER_ID,
      category: 'SYSTEM',
      actionType: 'EXPLORE_VENDOR',
      actionLink: `/vendor/products/${PRODUCT_ID}`,
      referenceId: `${PRODUCT_ID}:REJECTED:2026-11-01T03:00:00.000Z`,
      isRead: false,
    });
    expect(notification.content).toContain('Thiếu thông tin kích thước đóng gói (DxRxC)');
    expect(notification.content).toContain('Hình ảnh sản phẩm không rõ ràng');
  });
});

describe('ProductsService.rejectProduct', () => {
  const tx = {} as unknown as Tx;
  let repo: {
    lockProduct: ReturnType<typeof vi.fn>;
    findById: ReturnType<typeof vi.fn>;
    rejectProduct: ReturnType<typeof vi.fn>;
    auditRejection: ReturnType<typeof vi.fn>;
    findVendorManagerUserIds: ReturnType<typeof vi.fn>;
    insertNotifications: ReturnType<typeof vi.fn>;
  };
  let service: ProductsService;

  beforeEach(() => {
    repo = {
      lockProduct: vi.fn(),
      findById: vi.fn().mockResolvedValue(productEntity()),
      rejectProduct: vi.fn().mockImplementation(
        (
          _id: string,
          input: {
            reasonCodes: ProductEntity['rejectionReasonCodes'];
            note: string | null;
            rejectedAt: Date;
            rejectedByUserId: string;
          },
        ) =>
          Promise.resolve(
            productEntity({
              status: 'DRAFT',
              rejectionReasonCodes: input.reasonCodes,
              rejectionNote: input.note,
              rejectedAt: input.rejectedAt,
              rejectedByUserId: input.rejectedByUserId,
            }),
          ),
      ),
      auditRejection: vi.fn(),
      findVendorManagerUserIds: vi.fn().mockResolvedValue([OWNER_ID, MANAGER_ID]),
      insertNotifications: vi.fn(),
    };
    const txManager = {
      runAsAdmin: vi
        .fn()
        .mockImplementation((_userId: string, callback: (inner: Tx) => Promise<unknown>) =>
          callback(tx),
        ),
    };

    service = new ProductsService(
      repo as unknown as ProductsRepository,
      {} as unknown as ProductPublicationService,
      {} as unknown as ProductCertificationService,
      txManager as unknown as TransactionManager,
      { getPublicUrl: vi.fn() } as unknown as StorageProvider,
      {} as unknown as MediaService,
      {} as unknown as ProductsPublicRepository,
      passThroughCache(),
    );
  });

  it('đưa sản phẩm chờ duyệt về DRAFT, gộp mã trùng, bỏ ghi chú rỗng', async () => {
    await service.rejectProduct(
      PRODUCT_ID,
      { reasonCodes: ['IMAGES_UNCLEAR', 'IMAGES_UNCLEAR', 'MISSING_DIMENSIONS'], note: '' },
      ADMIN_ID,
    );

    expect(repo.lockProduct).toHaveBeenCalledWith(PRODUCT_ID, tx);
    expect(repo.rejectProduct).toHaveBeenCalledWith(
      PRODUCT_ID,
      expect.objectContaining({
        reasonCodes: ['IMAGES_UNCLEAR', 'MISSING_DIMENSIONS'],
        note: null,
        rejectedByUserId: ADMIN_ID,
      }),
      tx,
    );
  });

  it('ghi audit PRODUCT_REJECTED và một thông báo cho mỗi OWNER/ADMIN', async () => {
    await service.rejectProduct(
      PRODUCT_ID,
      { reasonCodes: ['DESCRIPTION_VIOLATION'], note: 'Bỏ câu "chữa bệnh".' },
      ADMIN_ID,
    );

    expect(repo.auditRejection).toHaveBeenCalledWith(
      ADMIN_ID,
      expect.objectContaining({
        id: PRODUCT_ID,
        rejectionReasonCodes: ['DESCRIPTION_VIOLATION'],
        rejectionNote: 'Bỏ câu "chữa bệnh".',
      }),
      tx,
    );
    expect(repo.findVendorManagerUserIds).toHaveBeenCalledWith(VENDOR_ID, tx);
    const [rows] = repo.insertNotifications.mock.calls[0] as [{ userId: string }[]];
    expect(rows.map((row) => row.userId)).toEqual([OWNER_ID, MANAGER_ID]);
  });

  it.each(['DRAFT', 'PUBLISHED', 'ARCHIVED'] as const)(
    'trả 409 khi sản phẩm đang %s, không ghi gì',
    async (status) => {
      repo.findById.mockResolvedValue(productEntity({ status }));

      await expect(
        service.rejectProduct(PRODUCT_ID, { reasonCodes: ['IMAGES_UNCLEAR'] }, ADMIN_ID),
      ).rejects.toBeInstanceOf(ProductStatusTransitionError);
      expect(repo.rejectProduct).not.toHaveBeenCalled();
      expect(repo.auditRejection).not.toHaveBeenCalled();
      expect(repo.insertNotifications).not.toHaveBeenCalled();
    },
  );

  it('trả 404 khi không có sản phẩm', async () => {
    repo.findById.mockResolvedValue(null);

    await expect(
      service.rejectProduct(PRODUCT_ID, { reasonCodes: ['IMAGES_UNCLEAR'] }, ADMIN_ID),
    ).rejects.toBeInstanceOf(ProductNotFoundError);
  });
});

function makeContext(handler: keyof AdminProductsController): ExecutionContext {
  const method = Object.getOwnPropertyDescriptor(AdminProductsController.prototype, handler)
    ?.value as unknown;
  return {
    getHandler: () => method,
    getClass: () => AdminProductsController,
  } as unknown as ExecutionContext;
}

function makeGuard(auth: UserContext | undefined): PoliciesGuard {
  const cls = {
    get: (key: string) => (key === CLS_KEYS.authContext ? auth : undefined),
  } as unknown as ClsService<AppClsStore>;
  return new PoliciesGuard(new Reflector(), cls);
}

describe('AdminProductsController.rejectProduct authorization', () => {
  const customer: UserContext = { id: OWNER_ID, role: 'CUSTOMER', isCustomer: true };
  const vendorOwner: UserContext = {
    id: OWNER_ID,
    role: 'VENDOR_ADMIN',
    vendorId: VENDOR_ID,
    activeVendorId: VENDOR_ID,
    activeVendorRole: 'OWNER',
  };
  const admin: UserContext = { id: ADMIN_ID, role: 'PLATFORM_ADMIN' };

  it('trả 403 cho phiên customer', () => {
    expect(() => makeGuard(customer).canActivate(makeContext('rejectProduct'))).toThrow(
      ForbiddenActionError,
    );
  });

  it('trả 403 cho phiên vendor OWNER', () => {
    expect(() => makeGuard(vendorOwner).canActivate(makeContext('rejectProduct'))).toThrow(
      ForbiddenActionError,
    );
  });

  it('trả 403 cho phiên ẩn danh', () => {
    expect(() => makeGuard(undefined).canActivate(makeContext('rejectProduct'))).toThrow(
      ForbiddenActionError,
    );
  });

  it('cho quản trị sàn đi qua', () => {
    expect(makeGuard(admin).canActivate(makeContext('rejectProduct'))).toBe(true);
  });

  it('PoliciesGuard gắn ở mức lớp', () => {
    const guards = Reflect.getMetadata('__guards__', AdminProductsController) as
      unknown[] | undefined;
    expect(guards).toContain(PoliciesGuard);
  });
});
