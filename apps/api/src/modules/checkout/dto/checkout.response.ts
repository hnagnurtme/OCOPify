import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';

export const OrderDeliveryAddressSnapshotSchema = z.object({
  addressId: z.string().uuid(),
  recipientName: z.string(),
  recipientPhone: z.string(),
  addressLine: z.string(),
  wardCode: z.string(),
  wardName: z.string(),
  districtName: z.string().nullable().optional(),
  provinceCode: z.string(),
  provinceName: z.string(),
  fullAddressText: z.string(),
});

export const OrderItemSummarySchema = z.object({
  id: z.string().uuid(),
  productId: z.string().uuid(),
  variantId: z.string().uuid(),
  productNameSnapshot: z.string(),
  productSlugSnapshot: z.string(),
  variantNameSnapshot: z.string(),
  skuSnapshot: z.string(),
  unitLabelSnapshot: z.string(),
  thumbnailUrlSnapshot: z.string().nullable(),
  ocopStarRatingSnapshot: z.number().int().nullable(),
  ocopCertificateNoSnapshot: z.string().nullable(),
  weightGramsSnapshot: z.number().int(),
  unitPriceMinor: z.number(),
  originalUnitPriceMinor: z.number(),
  isFlashSaleApplied: z.boolean(),
  quantity: z.number().int(),
  lineTotalMinor: z.number(),
  hasReviewed: z.boolean().optional(),
  userRating: z.number().optional(),
  userReviewContent: z.string().optional(),
  userReviewMedia: z
    .array(
      z.object({
        type: z.enum(['IMAGE', 'VIDEO']),
        url: z.string(),
        thumbnailUrl: z.string().optional(),
      }),
    )
    .optional(),
});

export const SubOrderSummarySchema = z.object({
  id: z.string().uuid(),
  subOrderCode: z.string(),
  vendorId: z.string().uuid(),
  vendorName: z.string(),
  vendorSlug: z.string(),
  packageIndex: z.number().int(),
  status: z.enum([
    'PENDING_PAYMENT',
    'AWAITING_CONFIRMATION',
    'CONFIRMED',
    'PACKING',
    'SHIPPING',
    'DELIVERED',
    'COMPLETED',
    'CANCELLED',
    'DISPUTED',
    'RETURNED',
  ]),
  escrowStatus: z.enum(['HOLDING', 'FROZEN', 'RELEASED', 'REFUNDED']),
  payoutStatus: z.enum(['HOLDING', 'ELIGIBLE', 'PROCESSING', 'PAID', 'ON_HOLD']).default('HOLDING'),
  /** Last instant the buyer may open a return / refund request; null when it is not open (DR-0057 B1). */
  refundRequestDeadlineAt: z.string().nullable(),
  shipment: z
    .object({
      id: z.string().uuid(),
      carrierCode: z.string(),
      trackingCode: z.string(),
      shippingStatus: z.enum([
        'READY_TO_PICK',
        'PICKED',
        'IN_TRANSIT',
        'OUT_FOR_DELIVERY',
        'DELIVERED',
        'DELIVERY_FAILED',
        'RETURNING',
        'RETURNED',
        'CANCELLED',
      ]),
      codStatus: z.enum(['UNCOLLECTED', 'COLLECTED', 'FAILED']),
      codAmountMinor: z.number(),
      deliveredAt: z.string().nullable(),
      codCollectedAt: z.string().nullable(),
    })
    .nullable()
    .optional(),
  rawSubtotalMinor: z.number(),
  vendorVoucherCodeSnapshot: z.string().nullable(),
  vendorDiscountMinor: z.number(),
  subOrderValueMinor: z.number(),
  platformDiscountAllocatedMinor: z.number(),
  shippingFeeMinor: z.number(),
  shippingDiscountAllocatedMinor: z.number(),
  payableMinor: z.number(),
  commissionRateBps: z.number().int(),
  commissionAmountMinor: z.number(),
  vendorNetEarningMinor: z.number(),
  totalWeightGrams: z.number().int(),
  confirmByAt: z.string().nullable(),
  deliveredAt: z.string().nullable(),
  completedAt: z.string().nullable(),
  items: z.array(OrderItemSummarySchema),
});

export const PaymentNextActionSchema = z.discriminatedUnion('type', [
  z.object({
    type: z.literal('QR_CODE'),
    qrPayload: z.string(),
    qrImageUrl: z.string(),
    bankName: z.string(),
    accountNumber: z.string(),
    accountHolderName: z.string(),
    transferContent: z.string(),
    amountMinor: z.number(),
    expiresAt: z.string(),
    checkoutUrl: z.string().nullable(),
  }),
  z.object({
    type: z.literal('REDIRECT'),
    redirectUrl: z.string(),
    expiresAt: z.string(),
  }),
]);

export const PaymentSummarySchema = z.object({
  id: z.string().uuid(),
  numericPaymentCode: z.number().int(),
  method: z.enum(['VIETQR', 'VNPAY', 'MOMO', 'ZALOPAY', 'COD']),
  provider: z.enum(['PAYOS', 'VNPAY', 'MOMO', 'ZALOPAY']),
  amountMinor: z.number(),
  currency: z.string(),
  status: z.enum(['PENDING', 'SUCCEEDED', 'FAILED', 'EXPIRED', 'CANCELLED']),
  providerTxnId: z.string().nullable(),
  expiresAt: z.string(),
  paidAt: z.string().nullable(),
  nextAction: PaymentNextActionSchema.nullable(),
  statementCounterparty: z
    .object({
      bankReferenceCode: z.string().optional(),
      counterAccountBankId: z.string().optional(),
      counterAccountBankName: z.string().optional(),
      counterAccountNumberMasked: z.string().optional(),
      counterAccountName: z.string().optional(),
      virtualAccountNumber: z.string().optional(),
      transferDescription: z.string().optional(),
    })
    .nullable(),
});

export const OrderStateHistoryItemSchema = z.object({
  id: z.string().uuid(),
  entityType: z.enum(['MASTER_ORDER', 'SUB_ORDER', 'PAYMENT', 'ESCROW']),
  subOrderId: z.string().uuid().nullable(),
  fromStatus: z.string().nullable(),
  toStatus: z.string(),
  actorType: z.enum(['BUYER', 'VENDOR', 'ADMIN', 'SYSTEM_WEBHOOK', 'SYSTEM_CRON']),
  reason: z.string().nullable(),
  createdAt: z.string(),
});

export const OrderDetailResponseSchema = z.object({
  id: z.string().uuid(),
  orderCode: z.string(),
  numericOrderCode: z.number().int(),
  status: z.enum([
    'PENDING_PAYMENT',
    'PAID',
    'PROCESSING',
    'PARTIALLY_COMPLETED',
    'COMPLETED',
    'CANCELLED',
    'REFUNDED',
  ]),
  selectedPaymentMethod: z.enum(['VIETQR', 'VNPAY', 'MOMO', 'ZALOPAY', 'COD']),
  merchandiseSubtotalMinor: z.number(),
  shippingTotalMinor: z.number(),
  vendorDiscountTotalMinor: z.number(),
  platformDiscountTotalMinor: z.number(),
  shippingDiscountTotalMinor: z.number(),
  totalDiscountMinor: z.number(),
  grandTotalMinor: z.number(),
  currency: z.string(),
  appliedPlatformVoucherCodeSnapshot: z.string().nullable(),
  deliveryAddressSnapshot: OrderDeliveryAddressSnapshotSchema,
  buyerNote: z.string().nullable(),
  expiresAt: z.string(),
  paidAt: z.string().nullable(),
  cancelledAt: z.string().nullable(),
  cancelReason: z.string().nullable(),
  completedAt: z.string().nullable(),
  createdAt: z.string(),
  activePayment: PaymentSummarySchema.nullable(),
  subOrders: z.array(SubOrderSummarySchema),
  stateHistory: z.array(OrderStateHistoryItemSchema),
});

export class OrderDetailResponseDto extends createZodDto(OrderDetailResponseSchema) {}

export const OrderListItemSchema = z.object({
  id: z.string().uuid(),
  orderCode: z.string(),
  status: z.enum([
    'PENDING_PAYMENT',
    'PAID',
    'PROCESSING',
    'PARTIALLY_COMPLETED',
    'COMPLETED',
    'CANCELLED',
    'REFUNDED',
  ]),
  selectedPaymentMethod: z.enum(['VIETQR', 'VNPAY', 'MOMO', 'ZALOPAY', 'COD']),
  grandTotalMinor: z.number(),
  subOrderCount: z.number().int(),
  totalItemQuantity: z.number().int(),
  firstItemThumbnailUrl: z.string().nullable(),
  firstItemProductName: z.string().nullable(),
  expiresAt: z.string(),
  paidAt: z.string().nullable(),
  createdAt: z.string(),
});

export class OrderListItemResponseDto extends createZodDto(OrderListItemSchema) {}

export const FinancialLedgerStatementItemSchema = z.object({
  id: z.string().uuid(),
  sequenceNo: z.number().int(),
  transactionRef: z.string(),
  entryType: z.enum([
    'PAYMENT_IN_ESCROW',
    'ESCROW_RELEASE_TO_VENDOR',
    'PLATFORM_COMMISSION',
    'VOUCHER_SUBSIDY',
    'SHIPPING_CLEARING',
    'REFUND_OUT',
    'PAYOUT_OUT',
    'COD_COLLECTED_BY_CARRIER',
    'CARRIER_RECONCILIATION_SETTLED',
    'COD_ESCROW_ALLOCATED',
  ]),
  direction: z.enum(['DEBIT', 'CREDIT']),
  accountBucket: z.enum([
    'PLATFORM_ESCROW',
    'VENDOR_PAYABLE',
    'PLATFORM_REVENUE',
    'PLATFORM_PROMOTION_EXPENSE',
    'PLATFORM_SHIPPING_CLEARING',
    'CUSTOMER_REFUND',
    'CARRIER_RECEIVABLE',
    'COD_CLEARING',
    'PLATFORM_BANK',
  ]),
  amountMinor: z.number(),
  balanceBeforeMinor: z.number(),
  balanceAfterMinor: z.number(),
  provider: z.string().nullable(),
  providerTxnId: z.string().nullable(),
  bankReferenceCode: z.string().nullable(),
  counterpartySnapshot: z.record(z.unknown()).nullable(),
  description: z.string(),
  prevEntryHash: z.string(),
  entryHash: z.string(),
  createdAt: z.string(),
});

export const OrderStatementDisputeResponseSchema = z.object({
  orderCode: z.string(),
  orderStatus: z.string(),
  grandTotalMinor: z.number(),
  ledgerIntegrityVerified: z.boolean(),
  totalLedgerEntries: z.number().int(),
  ledgerEntries: z.array(FinancialLedgerStatementItemSchema),
  stateTimeline: z.array(OrderStateHistoryItemSchema),
});

export class OrderStatementDisputeResponseDto extends createZodDto(
  OrderStatementDisputeResponseSchema,
) {}
