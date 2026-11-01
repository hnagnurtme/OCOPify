import { randomUUID } from 'node:crypto';

import { describe, expect, it } from 'vitest';

import { QueryAdminProductsSchema } from '@/modules/products/dto/index.js';
import {
  toAdminProductSummary,
  type AdminProductRow,
  type ProductEntity,
} from '@/modules/products/product.mapper.js';
import { AdminProductSummarySchema } from '@/modules/products/products.response.js';

/**
 * The review queue's row shape (DR-0016). `vendorId` on its own left the
 * reviewer guessing, so the five derived columns are asserted here rather than
 * only through the integration suite: a mapper that returned `undefined` for
 * one of them would still satisfy a `toMatchObject` on the rest.
 */
const updatedAt = new Date('2026-10-17T03:04:05.000Z');

function productEntity(overrides: Partial<ProductEntity> = {}): ProductEntity {
  return {
    id: randomUUID(),
    vendorId: randomUUID(),
    categoryId: randomUUID(),
    originProvinceId: randomUUID(),
    name: 'Chè Shan Tuyết Tà Xùa',
    slug: 'che-shan-tuyet-ta-xua',
    summary: null,
    description: null,
    // Added by the cart-engine merge: jsonb, NOT NULL, defaults to an empty list.
    specifications: [],
    status: 'PENDING_REVIEW',
    publishedAt: null,
    rejectionReasonCodes: null,
    rejectionNote: null,
    rejectedAt: null,
    rejectedByUserId: null,
    isFeatured: false,
    featuredSortOrder: 0,
    createdAt: updatedAt,
    updatedAt,
    deletedAt: null,
    ...overrides,
  };
}

function row(overrides: Partial<AdminProductRow> = {}): AdminProductRow {
  return {
    product: productEntity(),
    vendorName: 'HTX Tà Xùa',
    categoryName: 'Chè khô',
    availableStock: '42',
    minPriceMinor: '250000',
    currentStarRating: 4,
    packagingSpec: 'Hộp 500g',
    lengthCm: 20,
    widthCm: 15,
    heightCm: 10,
    submittedAt: new Date('2026-10-18T01:00:00.000Z'),
    ...overrides,
  };
}

describe('toAdminProductSummary', () => {
  it('trả đủ năm trường mới cho một dòng hàng đợi kiểm duyệt', () => {
    const source = row();

    const summary = toAdminProductSummary(source);

    expect(summary).toEqual({
      id: source.product.id,
      name: 'Chè Shan Tuyết Tà Xùa',
      slug: 'che-shan-tuyet-ta-xua',
      vendorId: source.product.vendorId,
      vendorName: 'HTX Tà Xùa',
      categoryName: 'Chè khô',
      priceMinor: 250000,
      stockQuantity: 42,
      starRating: 4,
      status: 'PENDING_REVIEW',
      isFeatured: false,
      packagingSpec: 'Hộp 500g',
      lengthCm: 20,
      widthCm: 15,
      heightCm: 10,
      submittedAt: '2026-10-18T01:00:00.000Z',
      createdAt: '2026-10-17T03:04:05.000Z',
      updatedAt: '2026-10-17T03:04:05.000Z',
    });
    expect(AdminProductSummarySchema.parse(summary)).toEqual(summary);
  });

  it('trả starRating null khi sản phẩm không có chứng nhận hiện hành', () => {
    const summary = toAdminProductSummary(row({ currentStarRating: null }));

    expect(summary.starRating).toBeNull();
    expect(AdminProductSummarySchema.safeParse(summary).success).toBe(true);
  });

  it('không lẫn undefined vào chỗ của null khi thiếu biến thể và thiếu tên tham chiếu', () => {
    const summary = toAdminProductSummary(
      row({
        minPriceMinor: null,
        availableStock: '0',
        vendorName: null,
        categoryName: null,
      }),
    );

    expect(summary.priceMinor).toBeNull();
    expect(summary.vendorName).toBeNull();
    expect(summary.categoryName).toBeNull();
    expect(summary.stockQuantity).toBe(0);
    expect(Object.values(summary)).not.toContain(undefined);
  });

  it('trả null cho quy cách, kích thước và ngày gửi duyệt khi chưa có', () => {
    const summary = toAdminProductSummary(
      row({
        packagingSpec: null,
        lengthCm: null,
        widthCm: null,
        heightCm: null,
        submittedAt: null,
      }),
    );

    expect(summary).toMatchObject({
      packagingSpec: null,
      lengthCm: null,
      widthCm: null,
      heightCm: null,
      submittedAt: null,
    });
    expect(AdminProductSummarySchema.safeParse(summary).success).toBe(true);
  });

  it('đổi số tiền và tồn kho từ chuỗi Postgres sang số', () => {
    const summary = toAdminProductSummary(row({ availableStock: '7', minPriceMinor: '99000' }));

    expect(summary.stockQuantity).toBe(7);
    expect(summary.priceMinor).toBe(99000);
  });
});

describe('QueryAdminProductsSchema', () => {
  it('mặc định sắp xếp theo ngày tạo giảm dần, như bề mặt gian hàng', () => {
    expect(QueryAdminProductsSchema.parse({})).toMatchObject({
      page: 1,
      limit: 20,
      sortBy: 'createdAt',
      sortOrder: 'desc',
    });
  });

  it('nhận đủ năm cột trong allow-list', () => {
    for (const sortBy of ['createdAt', 'updatedAt', 'name', 'stockQuantity', 'priceMinor']) {
      expect(QueryAdminProductsSchema.safeParse({ sortBy }).success).toBe(true);
    }
  });

  it('từ chối cột sắp xếp ngoài allow-list', () => {
    expect(QueryAdminProductsSchema.safeParse({ sortBy: 'isFeatured' }).success).toBe(false);
    expect(QueryAdminProductsSchema.safeParse({ sortBy: 'vendorName' }).success).toBe(false);
    expect(QueryAdminProductsSchema.safeParse({ sortBy: 'publishedAt' }).success).toBe(false);
  });

  it('từ chối chiều sắp xếp ngoài asc và desc', () => {
    expect(QueryAdminProductsSchema.safeParse({ sortOrder: 'ASC' }).success).toBe(false);
  });

  it('vẫn chặn mọi trường lạ vì schema còn strict', () => {
    expect(QueryAdminProductsSchema.safeParse({ orderBy: 'name' }).success).toBe(false);
  });

  it('nhận PENDING_REVIEW, trạng thái mở tab mặc định của màn kiểm duyệt', () => {
    expect(QueryAdminProductsSchema.safeParse({ status: 'PENDING_REVIEW' }).success).toBe(true);
  });
});
