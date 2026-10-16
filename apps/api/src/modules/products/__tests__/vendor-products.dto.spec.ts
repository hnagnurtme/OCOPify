import { describe, expect, it } from 'vitest';

import {
  CreateProductVariantSchema,
  QueryVendorProductsSchema,
  UpdateProductVariantSchema,
  UpdateVariantStockSchema,
  UpdateVendorProductSchema,
} from '@/modules/products/dto/index.js';

describe('QueryVendorProductsSchema', () => {
  it('mặc định sắp xếp theo ngày tạo giảm dần', () => {
    const parsed = QueryVendorProductsSchema.parse({});

    expect(parsed).toMatchObject({ page: 1, limit: 20, sortBy: 'createdAt', sortOrder: 'desc' });
  });

  it('từ chối vendorId gửi từ client', () => {
    const result = QueryVendorProductsSchema.safeParse({
      vendorId: '22222222-2222-2222-2222-222222222222',
    });

    expect(result.success).toBe(false);
  });

  it('từ chối vendorSlug gửi từ client', () => {
    expect(QueryVendorProductsSchema.safeParse({ vendorSlug: 'htx-ta-xua' }).success).toBe(false);
  });

  it('từ chối cột sắp xếp ngoài allow-list', () => {
    expect(QueryVendorProductsSchema.safeParse({ sortBy: 'isFeatured' }).success).toBe(false);
    expect(QueryVendorProductsSchema.safeParse({ sortBy: 'priceMinor' }).success).toBe(true);
  });

  it('nhận PENDING_REVIEW như một trạng thái lọc', () => {
    expect(QueryVendorProductsSchema.safeParse({ status: 'PENDING_REVIEW' }).success).toBe(true);
  });

  it('giới hạn limit ở 100', () => {
    expect(QueryVendorProductsSchema.safeParse({ limit: 101 }).success).toBe(false);
  });
});

describe('UpdateVendorProductSchema', () => {
  it('không nhận isFeatured', () => {
    expect(UpdateVendorProductSchema.safeParse({ isFeatured: true }).success).toBe(false);
  });

  it('không nhận featuredSortOrder', () => {
    expect(UpdateVendorProductSchema.safeParse({ featuredSortOrder: 1 }).success).toBe(false);
  });

  it('vẫn nhận các trường hồ sơ sản phẩm', () => {
    const parsed = UpdateVendorProductSchema.parse({ summary: 'Trà cổ thụ', name: 'Chè Tà Xùa' });

    expect(parsed).toEqual({ summary: 'Trà cổ thụ', name: 'Chè Tà Xùa' });
  });
});

describe('UpdateVariantStockSchema', () => {
  it('nhận tồn kho bằng 0 và cờ đang bán', () => {
    expect(UpdateVariantStockSchema.parse({ stockQuantity: 0, isActive: false })).toEqual({
      stockQuantity: 0,
      isActive: false,
    });
  });

  it('từ chối tồn kho âm', () => {
    expect(UpdateVariantStockSchema.safeParse({ stockQuantity: -1 }).success).toBe(false);
  });

  it('từ chối mọi trường khác, kể cả giá', () => {
    expect(UpdateVariantStockSchema.safeParse({ stockQuantity: 1, priceMinor: 1 }).success).toBe(
      false,
    );
  });
});

describe('quy cách đóng gói của biến thể', () => {
  const base = { sku: 'CST-250G', name: 'Hộp 250g', priceMinor: 250000 };

  it('nhận đủ bảy cột quy cách', () => {
    const parsed = CreateProductVariantSchema.parse({
      ...base,
      netWeightGrams: 250,
      grossWeightGrams: 320,
      lengthCm: 12,
      widthCm: 8,
      heightCm: 20,
      shelfLifeDays: 365,
      packagingSpec: 'Hộp giấy kraft, túi hút chân không bên trong',
    });

    expect(parsed).toMatchObject({ netWeightGrams: 250, grossWeightGrams: 320 });
  });

  it('từ chối khối lượng cả bao bì nhỏ hơn khối lượng tịnh, với lỗi gắn vào đúng trường', () => {
    const result = CreateProductVariantSchema.safeParse({
      ...base,
      netWeightGrams: 500,
      grossWeightGrams: 400,
    });

    expect(result.success).toBe(false);
    expect(result.error?.issues[0]?.path).toEqual(['grossWeightGrams']);
  });

  it('áp cùng luật đó khi cập nhật', () => {
    expect(
      UpdateProductVariantSchema.safeParse({ netWeightGrams: 500, grossWeightGrams: 500 }).success,
    ).toBe(true);
    expect(
      UpdateProductVariantSchema.safeParse({ netWeightGrams: 500, grossWeightGrams: 499 }).success,
    ).toBe(false);
  });

  it('từ chối kích thước bằng 0, khớp CHECK dương của bảng', () => {
    expect(CreateProductVariantSchema.safeParse({ ...base, lengthCm: 0 }).success).toBe(false);
    expect(CreateProductVariantSchema.safeParse({ ...base, shelfLifeDays: 0 }).success).toBe(false);
  });

  it('từ chối quy cách đóng gói chỉ gồm khoảng trắng', () => {
    expect(CreateProductVariantSchema.safeParse({ ...base, packagingSpec: '   ' }).success).toBe(
      false,
    );
  });
});
