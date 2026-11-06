import { beforeEach, describe, expect, it, vi } from 'vitest';

import { type Tx } from '@/core/database/drizzle.module.js';
import { ProductPublicationService } from '@/modules/products/product-publication.service.js';
import type { ProductEntity } from '@/modules/products/product.mapper.js';
import { type ProductsRepository } from '@/modules/products/products.repository.js';

const PRODUCT_ID = '44444444-4444-4444-4444-444444444444';
const ADMIN_ID = '11111111-1111-1111-1111-111111111111';

function makeProduct(status: ProductEntity['status']): ProductEntity {
  return {
    id: PRODUCT_ID,
    vendorId: '22222222-2222-2222-2222-222222222222',
    categoryId: '66666666-6666-6666-6666-666666666666',
    originProvinceId: '77777777-7777-7777-7777-777777777777',
    name: 'Chè',
    slug: 'che',
    summary: null,
    description: null,
    specifications: [],
    status,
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

/** One row per `select().from().where().limit()` the service issues, in order. */
function txReturning(...rows: unknown[][]): Tx {
  const queue = [...rows];
  return {
    select: vi.fn(() => ({
      from: vi.fn(() => ({ where: vi.fn(() => ({ limit: vi.fn(() => queue.shift() ?? []) })) })),
    })),
  } as unknown as Tx;
}

describe('ProductPublicationService.publishProduct, ảnh chờ duyệt (Q66)', () => {
  let repo: Partial<ProductsRepository>;
  let service: ProductPublicationService;
  let tx: Tx;

  beforeEach(() => {
    repo = {
      lockProduct: vi.fn(),
      findById: vi.fn().mockResolvedValue(makeProduct('PENDING_REVIEW')),
      findVariantsByProductId: vi
        .fn()
        .mockResolvedValue([{ isDefault: true, isActive: true, priceMinor: 1000n }]),
      approvePendingImages: vi.fn().mockResolvedValue(['asset-1']),
      findImagesByProductId: vi.fn().mockResolvedValue([
        {
          entity: {},
          asset: { visibility: 'PUBLIC', status: 'PUBLISHED', deletedAt: null },
        },
      ]),
      findCertificationsByProductId: vi.fn().mockResolvedValue([
        {
          isCurrent: true,
          status: 'VERIFIED',
          deletedAt: null,
          issuedAt: new Date('2020-01-01'),
          expiresAt: new Date('2099-01-01'),
        },
      ]),
      setPublicationStatus: vi.fn(),
      isPubliclyEligible: vi.fn().mockResolvedValue(true),
      auditMutation: vi.fn(),
    };
    tx = txReturning(
      [{ id: 'v', isActive: true, operationalStatus: 'READY_FOR_SALE' }],
      [{ isActive: true }],
      [{ isActive: true }],
    );
    service = new ProductPublicationService(repo as ProductsRepository);
  });

  it('duyệt luôn ảnh PENDING của sản phẩm trước khi kiểm điều kiện ảnh, và ghi nhật ký', async () => {
    await service.publishProduct(PRODUCT_ID, tx, ADMIN_ID);

    const approveOrder = (repo.approvePendingImages as ReturnType<typeof vi.fn>).mock
      .invocationCallOrder[0];
    const readOrder = (repo.findImagesByProductId as ReturnType<typeof vi.fn>).mock
      .invocationCallOrder[0];
    expect(approveOrder).toBeLessThan(readOrder ?? 0);
    expect(repo.auditMutation).toHaveBeenCalledWith(
      ADMIN_ID,
      PRODUCT_ID,
      'PRODUCT_IMAGES_APPROVED',
      tx,
    );
  });

  it('không duyệt ảnh khi sản phẩm đã xuất bản: ảnh thêm sau đi hàng chờ ảnh', async () => {
    (repo.findById as ReturnType<typeof vi.fn>).mockResolvedValue(makeProduct('PUBLISHED'));

    await service.publishProduct(PRODUCT_ID, tx, ADMIN_ID);

    expect(repo.approvePendingImages).not.toHaveBeenCalled();
  });

  it('không ghi nhật ký ảnh khi không có ảnh nào chờ', async () => {
    (repo.approvePendingImages as ReturnType<typeof vi.fn>).mockResolvedValue([]);

    await service.publishProduct(PRODUCT_ID, tx, ADMIN_ID);

    expect(repo.auditMutation).not.toHaveBeenCalled();
  });
});
