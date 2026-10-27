import type { components, operations } from '@repo/api-contract';

/*
 * Every shape starts at the generated contract. The one thing restated is
 * nullability: `openapi-typescript` renders a nullable column as
 * `T | unknown`, which collapses to `unknown`, so those keys are re-declared
 * with `Omit` — the same approach `features/vendor-ops/types.ts` takes, and the
 * reason no `as` appears in this feature (rule 12 §I.3). `normalize.ts` is what
 * checks the shape at runtime.
 */

type RawSummary = components['schemas']['VendorOrderPageResponseDto']['data'][number];
type RawDetail = components['schemas']['VendorOrderDetailResponseDto']['data'];
type RawItem = RawDetail['items'][number];
type RawHistoryEntry = RawDetail['history'][number];

export type VendorOrderListMeta = components['schemas']['VendorOrderPageResponseDto']['meta'];
export type VendorOrderStats = components['schemas']['VendorOrderStatsResponseDto']['data'];

export type VendorOrderStatus = RawSummary['status'];

/**
 * Declared rather than derived. The contract renders both `shipment` and
 * `shippingStatus` as nullable, which `openapi-typescript` writes as
 * `T | unknown`; every attempt to read the union back out of that collapses to
 * `unknown` and then to `never`. `normalize.ts` is what checks the value at
 * runtime, against this list.
 */
export type VendorShipmentStatus =
  | 'READY_TO_PICK'
  | 'PICKED'
  | 'IN_TRANSIT'
  | 'OUT_FOR_DELIVERY'
  | 'DELIVERED'
  | 'DELIVERY_FAILED'
  | 'RETURNING'
  | 'RETURNED'
  | 'CANCELLED';

/**
 * The tabs of "Quản lý đơn hàng", in the order a package moves through them.
 *
 * `PENDING_PAYMENT` is deliberately absent: an order the buyer has not paid
 * for is not work the shop can do anything about, and a tab whose only action
 * is "wait" costs a glance on every visit. It is still reachable through the
 * `all` tab, which applies no status filter at all.
 */
export const VENDOR_ORDER_TABS = [
  'all',
  'AWAITING_CONFIRMATION',
  'CONFIRMED',
  'PACKING',
  'SHIPPING',
  'DELIVERED',
  'COMPLETED',
  'CANCELLED',
] as const;

export type VendorOrderTab = (typeof VENDOR_ORDER_TABS)[number];

/** Every status the badge column may have to render, tab or not. */
export const VENDOR_ORDER_STATUSES = [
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
] as const satisfies readonly VendorOrderStatus[];

export interface VendorOrderSummary extends Omit<
  RawSummary,
  'recipientName' | 'shippingStatus' | 'trackingCode' | 'confirmByAt' | 'confirmedAt'
> {
  recipientName: string | null;
  shippingStatus: VendorShipmentStatus | null;
  trackingCode: string | null;
  confirmByAt: string | null;
  confirmedAt: string | null;
}

export interface VendorOrderAddress {
  name: string;
  phone: string;
  addressLine: string;
  wardName: string;
  districtName: string | null;
  provinceName: string;
  fullAddressText: string;
}

/**
 * Declared rather than derived: the contract renders `shipment` as nullable,
 * so `NonNullable<RawDetail['shipment']>` collapses to `{}` and would type
 * every field away.
 */
export interface VendorOrderShipment {
  id: string;
  carrierCode: string;
  trackingCode: string;
  shippingStatus: VendorShipmentStatus;
  codStatus: 'UNCOLLECTED' | 'COLLECTED' | 'FAILED';
  codAmountMinor: number;
  shippingFeeMinor: number;
  weightGrams: number;
  carrierNotes: string | null;
  deliveredAt: string | null;
  recipientAddress: VendorOrderAddress;
}

export interface VendorOrderItem extends Omit<RawItem, 'thumbnailUrl'> {
  thumbnailUrl: string | null;
}

export interface VendorOrderHistoryEntry extends Omit<RawHistoryEntry, 'fromStatus' | 'reason'> {
  fromStatus: string | null;
  reason: string | null;
}

export interface VendorOrderDetail
  extends
    VendorOrderSummary,
    Omit<
      RawDetail,
      | keyof RawSummary
      | 'vendorVoucherCode'
      | 'cancelReason'
      | 'shippedAt'
      | 'deliveredAt'
      | 'completedAt'
      | 'cancelledAt'
      | 'items'
      | 'shipment'
      | 'history'
    > {
  vendorVoucherCode: string | null;
  cancelReason: string | null;
  shippedAt: string | null;
  deliveredAt: string | null;
  completedAt: string | null;
  cancelledAt: string | null;
  items: VendorOrderItem[];
  shipment: VendorOrderShipment | null;
  history: VendorOrderHistoryEntry[];
}

export interface VendorOrderList {
  items: VendorOrderSummary[];
  meta: VendorOrderListMeta;
}

/** The query string the list endpoint accepts, straight from the contract. */
export type VendorOrderQueryParams = NonNullable<
  operations['VendorOrdersController_listOrders_v1']['parameters']['query']
>;

export interface VendorOrderQuery {
  page: number;
  limit: number;
  sortOrder: 'asc' | 'desc';
  status?: VendorOrderStatus | undefined;
  search?: string | undefined;
  from?: string | undefined;
  to?: string | undefined;
}

/**
 * The step a row offers next, or `null` when the shop has nothing left to do.
 * One source for both the row's button and the detail page's primary action.
 */
export type VendorOrderAction = 'confirmation' | 'packing' | 'handover';

export function nextActionFor(status: VendorOrderStatus): VendorOrderAction | null {
  if (status === 'AWAITING_CONFIRMATION') return 'confirmation';
  if (status === 'CONFIRMED') return 'packing';
  if (status === 'PACKING') return 'handover';
  return null;
}
