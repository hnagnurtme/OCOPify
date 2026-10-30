import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';

export const CartItemResponseSchema = z.object({
  id: z.string().uuid(),
  productId: z.string().uuid(),
  productName: z.string(),
  productSlug: z.string(),
  productSummary: z.string().nullable(),
  thumbnailUrl: z.string().nullable(),
  variantId: z.string().uuid(),
  variantName: z.string(),
  sku: z.string(),
  unitLabel: z.string(),
  formattedVariantAttributes: z.string(),
  weightGrams: z.number(),
  unitPriceMinor: z.number(),
  originalUnitPriceMinor: z.number(),
  isFlashSaleApplied: z.boolean(),
  quantity: z.number().int(),
  stockQuantity: z.number().int(),
  lineTotalMinor: z.number(),
  isSelected: z.boolean(),
  isPerishable: z.boolean().default(false),
  shelfLifeDays: z.number().nullable().optional(),
  availabilityStatus: z.enum(['AVAILABLE', 'OUT_OF_STOCK', 'INSUFFICIENT_STOCK', 'UNAVAILABLE']),
});

export const ShippingUpsellSchema = z.object({
  thresholdMinor: z.number(),
  currentSubtotalMinor: z.number(),
  remainingMinor: z.number(),
  discountRewardMinor: z.number(),
  progressPercent: z.number().int().min(0).max(100),
  isQualified: z.boolean(),
  freeWeightCapacityGrams: z.number().int().min(0),
});

export const SubOrderQuoteSchema = z.object({
  rawSubtotalMinor: z.number(),
  estimatedShippingFeeMinor: z.number(),
  totalWeightGrams: z.number(),
  isCodEligible: z.boolean().default(true),
  codIneligibilityReason: z.string().nullable().optional(),
  appliedVendorVoucher: z
    .object({
      id: z.string().uuid(),
      code: z.string(),
      title: z.string(),
      discountAmountMinor: z.number(),
    })
    .nullable(),
  subOrderValueAfterVendorVoucherMinor: z.number(),
  allocatedPlatformDiscountMinor: z.number(),
  allocatedShippingDiscountMinor: z.number(),
  subOrderPayableMinor: z.number(),
  shippingUpsell: ShippingUpsellSchema,
});

export const CartVendorGroupSchema = z.object({
  vendor: z.object({
    id: z.string().uuid(),
    name: z.string(),
    slug: z.string(),
    provinceName: z.string().nullable(),
  }),
  allVendorItemsSelected: z.boolean(),
  items: z.array(CartItemResponseSchema),
  subOrderQuote: SubOrderQuoteSchema,
});

export const CartSummarySchema = z.object({
  rawMerchandiseSubtotalMinor: z.number(),
  totalShippingFeeMinor: z.number(),
  totalVendorDiscountMinor: z.number(),
  totalPlatformDiscountMinor: z.number(),
  totalShippingDiscountMinor: z.number(),
  totalDiscountMinor: z.number(),
  isCodEligible: z.boolean().default(true),
  codIneligibilityReason: z.string().nullable().optional(),
  appliedPlatformVoucher: z
    .object({
      id: z.string().uuid(),
      code: z.string(),
      title: z.string(),
      voucherScope: z.enum(['ORDER_DISCOUNT', 'SHIPPING_DISCOUNT']),
      discountAmountMinor: z.number(),
    })
    .nullable(),
  totalPayableMinor: z.number(),
  canCheckout: z.boolean(),
});

export const CartDetailResponseSchema = z.object({
  id: z.string().uuid(),
  totalDistinctItems: z.number(),
  selectedItemCount: z.number(),
  selectedTotalQuantity: z.number(),
  allSelected: z.boolean(),
  deliveryAddress: z
    .object({
      id: z.string().uuid(),
      recipientName: z.string(),
      recipientPhone: z.string(),
      provinceId: z.string().uuid(),
      provinceName: z.string(),
      districtName: z.string().nullable(),
      wardName: z.string(),
      streetAddress: z.string(),
      fullAddressText: z.string(),
    })
    .nullable(),
  vendorGroups: z.array(CartVendorGroupSchema),
  summary: CartSummarySchema,
});

export const CartCountResponseSchema = z.object({
  totalDistinctItems: z.number(),
  totalQuantity: z.number(),
});

export const UserAddressResponseSchema = z.object({
  id: z.string().uuid(),
  recipientName: z.string(),
  recipientPhone: z.string(),
  provinceId: z.string().uuid(),
  provinceName: z.string(),
  districtName: z.string().nullable(),
  wardName: z.string(),
  streetAddress: z.string(),
  addressType: z.enum(['HOME', 'OFFICE']).default('HOME'),
  fullAddressText: z.string(),
  isDefault: z.boolean(),
  createdAt: z.string(),
});

export const PlatformVoucherItemResponseSchema = z.object({
  id: z.string().uuid(),
  code: z.string(),
  title: z.string(),
  description: z.string().nullable(),
  voucherScope: z.enum(['ORDER_DISCOUNT', 'SHIPPING_DISCOUNT']),
  discountType: z.enum(['PERCENTAGE', 'FIXED_AMOUNT']),
  discountValue: z.number(),
  minOrderValueMinor: z.number(),
  maxDiscountMinor: z.number().nullable(),
  expiresAt: z.string(),
  isActive: z.boolean(),
});

export const VendorVoucherItemResponseSchema = z.object({
  id: z.string().uuid(),
  code: z.string(),
  title: z.string(),
  description: z.string().nullable(),
  discountType: z.enum(['PERCENTAGE', 'FIXED_AMOUNT']),
  discountValue: z.number(),
  minOrderValueMinor: z.number(),
  maxDiscountMinor: z.number().nullable(),
  expiresAt: z.string(),
  isActive: z.boolean(),
});

export class CartDetailResponseDto extends createZodDto(CartDetailResponseSchema) {}
export class CartCountResponseDto extends createZodDto(CartCountResponseSchema) {}
export class UserAddressResponseDto extends createZodDto(UserAddressResponseSchema) {}
export class PlatformVoucherItemResponseDto extends createZodDto(
  PlatformVoucherItemResponseSchema,
) {}
export class VendorVoucherItemResponseDto extends createZodDto(VendorVoucherItemResponseSchema) {}
