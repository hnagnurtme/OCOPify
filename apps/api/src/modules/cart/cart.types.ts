import type { ProductVariantAttributes } from '@/core/database/schema/product-variants.js';

export interface CartItemQueryResult {
  itemId: string;
  cartId: string;
  quantity: number;
  isSelected: boolean;
  unitPriceSnapshotMinor: bigint;
  productId: string;
  productName: string;
  productSlug: string;
  productSummary: string | null;
  productStatus: string;
  productDeletedAt: Date | null;
  variantId: string;
  variantName: string;
  variantSku: string;
  variantPriceMinor: bigint;
  variantStockQuantity: number;
  variantIsActive: boolean;
  variantDeletedAt: Date | null;
  variantAttributes: ProductVariantAttributes;
  vendorId: string;
  vendorName: string;
  vendorSlug: string;
  vendorIsActive: boolean;
  vendorOperationalStatus: string;
  vendorProvinceId: string | null;
  vendorProvinceName: string | null;
  vendorRegionId: string | null;
  thumbnailUrl: string | null;
  // Hạn sử dụng (ngày) để xác định nông sản tươi sống (isPerishable <= 14 ngày)
  shelfLifeDays?: number | null;
  isPerishable?: boolean | null;
  // Thông tin Flash Sale đang diễn ra (nếu có)
  flashSalePriceMinor: bigint | null;
}

export interface AppliedVendorVoucherRecord {
  vendorId: string;
  voucherId: string;
  code: string;
  title: string;
  discountType: 'PERCENTAGE' | 'FIXED_AMOUNT';
  discountValue: number;
  minOrderValueMinor: bigint;
  maxDiscountMinor: bigint | null;
  usageLimit: number | null;
  usedCount: number;
  startsAt: Date;
  expiresAt: Date;
  isActive: boolean;
}

export interface AppliedPlatformVoucherRecord {
  id: string;
  code: string;
  title: string;
  voucherScope: 'ORDER_DISCOUNT' | 'SHIPPING_DISCOUNT';
  discountType: 'PERCENTAGE' | 'FIXED_AMOUNT';
  discountValue: number;
  minOrderValueMinor: bigint;
  maxDiscountMinor: bigint | null;
  usageLimit: number | null;
  usedCount: number;
  startsAt: Date;
  expiresAt: Date;
  isActive: boolean;
}

export interface SelectedDeliveryAddressRecord {
  id: string;
  recipientName: string;
  recipientPhone: string;
  provinceId: string;
  provinceName: string;
  districtName: string | null;
  wardName: string;
  streetAddress: string;
  regionId?: string | null;
}
