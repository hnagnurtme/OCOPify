import {
  VENDOR_ORDER_STATUSES,
  type VendorOrderAddress,
  type VendorOrderDetail,
  type VendorOrderHistoryEntry,
  type VendorOrderItem,
  type VendorOrderShipment,
  type VendorOrderStatus,
  type VendorOrderSummary,
  type VendorShipmentStatus,
} from './types';

/*
 * `openapi-typescript` renders a nullable column as `T | unknown`, which
 * collapses to `unknown`. Every such field is narrowed here, at the one place
 * a response enters the feature, with a runtime check rather than a cast:
 * `as unknown as T` compiles for exactly as long as the two shapes happen to
 * agree, and the day they stop agreeing the difference shows up as a field
 * that is quietly `undefined` on screen (rule 12 §I.3).
 */

const SHIPPING_STATUSES = [
  'READY_TO_PICK',
  'PICKED',
  'IN_TRANSIT',
  'OUT_FOR_DELIVERY',
  'DELIVERED',
  'DELIVERY_FAILED',
  'RETURNING',
  'RETURNED',
  'CANCELLED',
] as const satisfies readonly VendorShipmentStatus[];

const COD_STATUSES = ['UNCOLLECTED', 'COLLECTED', 'FAILED'] as const;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function text(value: unknown): string | null {
  return typeof value === 'string' && value !== '' ? value : null;
}

function count(value: unknown): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : 0;
}

function orderStatus(value: unknown): VendorOrderStatus {
  const match = VENDOR_ORDER_STATUSES.find((candidate) => candidate === value);
  // An unknown status is treated as "waiting for the shop": it is the only
  // value that makes the row show up in the queue a human will look at,
  // rather than disappearing into a tab nobody opens.
  return match ?? 'AWAITING_CONFIRMATION';
}

function shippingStatus(value: unknown): VendorShipmentStatus | null {
  return SHIPPING_STATUSES.find((candidate) => candidate === value) ?? null;
}

function codStatus(value: unknown): VendorOrderShipment['codStatus'] {
  return COD_STATUSES.find((candidate) => candidate === value) ?? 'UNCOLLECTED';
}

function address(value: unknown): VendorOrderAddress {
  if (!isRecord(value)) {
    return {
      name: '',
      phone: '',
      addressLine: '',
      wardName: '',
      districtName: null,
      provinceName: '',
      fullAddressText: '',
    };
  }

  return {
    name: text(value['name']) ?? '',
    phone: text(value['phone']) ?? '',
    addressLine: text(value['addressLine']) ?? '',
    wardName: text(value['wardName']) ?? '',
    districtName: text(value['districtName']),
    provinceName: text(value['provinceName']) ?? '',
    fullAddressText: text(value['fullAddressText']) ?? '',
  };
}

export function toOrderSummary(value: unknown): VendorOrderSummary {
  const row = isRecord(value) ? value : {};

  return {
    id: text(row['id']) ?? '',
    subOrderCode: text(row['subOrderCode']) ?? '',
    status: orderStatus(row['status']),
    escrowStatus: escrowStatus(row['escrowStatus']),
    payoutStatus: payoutStatus(row['payoutStatus']),
    itemCount: count(row['itemCount']),
    totalQuantity: count(row['totalQuantity']),
    payableMinor: count(row['payableMinor']),
    vendorNetEarningMinor: count(row['vendorNetEarningMinor']),
    currencyCode: text(row['currencyCode']) ?? 'VND',
    recipientName: text(row['recipientName']),
    shippingStatus: shippingStatus(row['shippingStatus']),
    trackingCode: text(row['trackingCode']),
    confirmByAt: text(row['confirmByAt']),
    confirmedAt: text(row['confirmedAt']),
    createdAt: text(row['createdAt']) ?? '',
  };
}

const ESCROW_STATUSES = ['HOLDING', 'FROZEN', 'RELEASED', 'REFUNDED'] as const;
const PAYOUT_STATUSES = ['HOLDING', 'ELIGIBLE', 'PROCESSING', 'PAID', 'ON_HOLD'] as const;

function escrowStatus(value: unknown): VendorOrderSummary['escrowStatus'] {
  return ESCROW_STATUSES.find((candidate) => candidate === value) ?? 'HOLDING';
}

function payoutStatus(value: unknown): VendorOrderSummary['payoutStatus'] {
  return PAYOUT_STATUSES.find((candidate) => candidate === value) ?? 'HOLDING';
}

function toItem(value: unknown): VendorOrderItem {
  const row = isRecord(value) ? value : {};

  return {
    id: text(row['id']) ?? '',
    productId: text(row['productId']) ?? '',
    variantId: text(row['variantId']) ?? '',
    productName: text(row['productName']) ?? '',
    productSlug: text(row['productSlug']) ?? '',
    variantName: text(row['variantName']) ?? '',
    sku: text(row['sku']) ?? '',
    unitLabel: text(row['unitLabel']) ?? '',
    thumbnailUrl: text(row['thumbnailUrl']),
    quantity: count(row['quantity']),
    unitPriceMinor: count(row['unitPriceMinor']),
    lineTotalMinor: count(row['lineTotalMinor']),
  };
}

function toHistoryEntry(value: unknown): VendorOrderHistoryEntry {
  const row = isRecord(value) ? value : {};

  return {
    id: text(row['id']) ?? '',
    fromStatus: text(row['fromStatus']),
    toStatus: text(row['toStatus']) ?? '',
    actorType: text(row['actorType']) ?? 'SYSTEM_CRON',
    reason: text(row['reason']),
    createdAt: text(row['createdAt']) ?? '',
  };
}

/** `null` when the payload carries no shipment at all. */
function toShipment(value: unknown): VendorOrderShipment | null {
  if (!isRecord(value)) return null;

  const id = text(value['id']);
  const trackingCode = text(value['trackingCode']);
  const status = shippingStatus(value['shippingStatus']);
  if (id === null || trackingCode === null || status === null) return null;

  return {
    id,
    carrierCode: text(value['carrierCode']) ?? '',
    trackingCode,
    shippingStatus: status,
    codStatus: codStatus(value['codStatus']),
    codAmountMinor: count(value['codAmountMinor']),
    shippingFeeMinor: count(value['shippingFeeMinor']),
    weightGrams: count(value['weightGrams']),
    carrierNotes: text(value['carrierNotes']),
    deliveredAt: text(value['deliveredAt']),
    recipientAddress: address(value['recipientAddress']),
  };
}

export function toOrderDetail(value: unknown): VendorOrderDetail {
  const row = isRecord(value) ? value : {};
  const items = Array.isArray(row['items']) ? row['items'] : [];
  const history = Array.isArray(row['history']) ? row['history'] : [];

  return {
    ...toOrderSummary(row),
    rawSubtotalMinor: count(row['rawSubtotalMinor']),
    vendorDiscountMinor: count(row['vendorDiscountMinor']),
    shippingFeeMinor: count(row['shippingFeeMinor']),
    commissionRateBps: count(row['commissionRateBps']),
    commissionAmountMinor: count(row['commissionAmountMinor']),
    vendorVoucherCode: text(row['vendorVoucherCode']),
    cancelReason: text(row['cancelReason']),
    shippedAt: text(row['shippedAt']),
    deliveredAt: text(row['deliveredAt']),
    completedAt: text(row['completedAt']),
    cancelledAt: text(row['cancelledAt']),
    items: items.map(toItem),
    shipment: toShipment(row['shipment']),
    history: history.map(toHistoryEntry),
    pendingReturnReceipt:
      row['pendingReturnReceipt'] === 'RTO' || row['pendingReturnReceipt'] === 'RETRIEVAL'
        ? row['pendingReturnReceipt']
        : null,
  };
}
