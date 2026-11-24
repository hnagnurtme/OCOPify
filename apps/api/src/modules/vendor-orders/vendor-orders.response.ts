import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';

import { VendorOrderStatusEnum } from './dto/query-vendor-orders.dto.js';

export const VendorShippingStatusEnum = z.enum([
  'READY_TO_PICK',
  'PICKED',
  'IN_TRANSIT',
  'OUT_FOR_DELIVERY',
  'DELIVERED',
  'DELIVERY_FAILED',
  'RETURNING',
  'RETURNED',
  'CANCELLED',
]);

/**
 * One row of "Quản lý đơn hàng".
 *
 * Money is carried in minor units with its currency beside it, never as a
 * formatted string: the screen formats, the API does not (rule 06 §D2).
 *
 * `payableMinor` is what the buyer owes, `vendorNetEarningMinor` is what the
 * cooperative keeps after commission. Both are already on `sub_orders`, so no
 * screen in this module computes a commission.
 */
export const VendorOrderSummarySchema = z.object({
  id: z.string(),
  subOrderCode: z.string(),
  status: VendorOrderStatusEnum,
  escrowStatus: z.enum(['HOLDING', 'FROZEN', 'RELEASED', 'REFUNDED']),
  payoutStatus: z.enum(['HOLDING', 'ELIGIBLE', 'PROCESSING', 'PAID', 'ON_HOLD']),
  itemCount: z.number().int(),
  totalQuantity: z.number().int(),
  payableMinor: z.number().int(),
  vendorNetEarningMinor: z.number().int(),
  currencyCode: z.string(),
  recipientName: z.union([z.string(), z.null()]),
  shippingStatus: z.union([VendorShippingStatusEnum, z.null()]),
  trackingCode: z.union([z.string(), z.null()]),
  /** The SLA the "Alert-SLA" band of the dashboard counts against. */
  confirmByAt: z.union([z.string(), z.null()]),
  confirmedAt: z.union([z.string(), z.null()]),
  createdAt: z.string(),
});

export const VendorOrderItemSchema = z.object({
  id: z.string(),
  productId: z.string(),
  variantId: z.string(),
  productName: z.string(),
  productSlug: z.string(),
  variantName: z.string(),
  sku: z.string(),
  unitLabel: z.string(),
  thumbnailUrl: z.union([z.string(), z.null()]),
  quantity: z.number().int(),
  unitPriceMinor: z.number().int(),
  lineTotalMinor: z.number().int(),
});

export const VendorOrderAddressSchema = z.object({
  name: z.string(),
  phone: z.string(),
  addressLine: z.string(),
  wardName: z.string(),
  districtName: z.union([z.string(), z.null()]),
  provinceName: z.string(),
  fullAddressText: z.string(),
});

export const VendorOrderShipmentSchema = z.object({
  id: z.string(),
  carrierCode: z.string(),
  trackingCode: z.string(),
  shippingStatus: VendorShippingStatusEnum,
  codStatus: z.enum(['UNCOLLECTED', 'COLLECTED', 'FAILED']),
  codAmountMinor: z.number().int(),
  shippingFeeMinor: z.number().int(),
  weightGrams: z.number().int(),
  carrierNotes: z.union([z.string(), z.null()]),
  deliveredAt: z.union([z.string(), z.null()]),
  recipientAddress: VendorOrderAddressSchema,
});

export const VendorOrderHistoryEntrySchema = z.object({
  id: z.string(),
  fromStatus: z.union([z.string(), z.null()]),
  toStatus: z.string(),
  actorType: z.string(),
  reason: z.union([z.string(), z.null()]),
  createdAt: z.string(),
});

export const VendorOrderDetailSchema = VendorOrderSummarySchema.extend({
  rawSubtotalMinor: z.number().int(),
  vendorDiscountMinor: z.number().int(),
  shippingFeeMinor: z.number().int(),
  commissionRateBps: z.number().int(),
  commissionAmountMinor: z.number().int(),
  vendorVoucherCode: z.union([z.string(), z.null()]),
  cancelReason: z.union([z.string(), z.null()]),
  shippedAt: z.union([z.string(), z.null()]),
  deliveredAt: z.union([z.string(), z.null()]),
  completedAt: z.union([z.string(), z.null()]),
  cancelledAt: z.union([z.string(), z.null()]),
  items: z.array(VendorOrderItemSchema),
  shipment: z.union([VendorOrderShipmentSchema, z.null()]),
  history: z.array(VendorOrderHistoryEntrySchema),
  /**
   * DR-0057: goods back at the shop waiting for "Đã nhận lại hàng" — `RTO` a
   * parcel the buyer did not take, `RETRIEVAL` goods fetched for a dispute.
   */
  pendingReturnReceipt: z.union([z.enum(['RTO', 'RETRIEVAL']), z.null()]),
});

/**
 * The tab badges of `214:6465`, and the KPI numbers §4.3 reads.
 *
 * Counted over the whole shop rather than over the page on screen: a number
 * taken from twenty rows is wrong on every page but the last (DR-0029).
 */
export const VendorOrderStatsSchema = z.object({
  byStatus: z.object({
    PENDING_PAYMENT: z.number().int(),
    AWAITING_CONFIRMATION: z.number().int(),
    CONFIRMED: z.number().int(),
    PACKING: z.number().int(),
    SHIPPING: z.number().int(),
    DELIVERED: z.number().int(),
    COMPLETED: z.number().int(),
    CANCELLED: z.number().int(),
    DISPUTED: z.number().int(),
    RETURNED: z.number().int(),
  }),
  total: z.number().int(),
  /** `confirm_by_at` already past while the order is still unconfirmed. */
  overdueConfirmationCount: z.number().int(),
});

export type VendorOrderSummary = z.infer<typeof VendorOrderSummarySchema>;
export type VendorOrderDetail = z.infer<typeof VendorOrderDetailSchema>;
export type VendorOrderStats = z.infer<typeof VendorOrderStatsSchema>;
export type VendorOrderItem = z.infer<typeof VendorOrderItemSchema>;
export type VendorOrderShipment = z.infer<typeof VendorOrderShipmentSchema>;
export type VendorOrderHistoryEntry = z.infer<typeof VendorOrderHistoryEntrySchema>;

export class VendorOrderPageResponseDto extends createZodDto(
  z.object({
    data: z.array(VendorOrderSummarySchema),
    meta: z.object({
      page: z.number().int(),
      limit: z.number().int(),
      total: z.number().int(),
      totalPages: z.number().int(),
    }),
  }),
) {}

export class VendorOrderDetailResponseDto extends createZodDto(
  z.object({ data: VendorOrderDetailSchema }),
) {}

export class VendorOrderStatsResponseDto extends createZodDto(
  z.object({ data: VendorOrderStatsSchema }),
) {}
