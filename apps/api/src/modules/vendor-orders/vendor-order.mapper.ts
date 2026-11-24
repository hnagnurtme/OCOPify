import type * as schema from '@/core/database/schema/index.js';

import type { VendorSubOrderRow } from './vendor-orders.repository.js';
import type {
  VendorOrderDetail,
  VendorOrderHistoryEntry,
  VendorOrderItem,
  VendorOrderShipment,
  VendorOrderSummary,
} from './vendor-orders.response.js';

/**
 * Every amount on `sub_orders` is in VND minor units; there is no per-order
 * currency column, and the platform settles in one currency
 * (`products.repository.ts:441` states the same literal for the same reason).
 */
const CURRENCY_CODE = 'VND';

function iso(value: Date | null): string | null {
  return value === null ? null : value.toISOString();
}

export function toVendorOrderSummary(row: VendorSubOrderRow): VendorOrderSummary {
  const { subOrder } = row;

  return {
    id: subOrder.id,
    subOrderCode: subOrder.subOrderCode,
    status: subOrder.status,
    escrowStatus: subOrder.escrowStatus,
    payoutStatus: subOrder.payoutStatus,
    itemCount: row.itemCount,
    totalQuantity: row.totalQuantity,
    payableMinor: subOrder.payableMinor,
    vendorNetEarningMinor: subOrder.vendorNetEarningMinor,
    currencyCode: CURRENCY_CODE,
    recipientName: row.recipientName,
    shippingStatus: row.shippingStatus,
    trackingCode: row.trackingCode,
    confirmByAt: iso(subOrder.confirmByAt),
    confirmedAt: iso(subOrder.confirmedAt),
    createdAt: subOrder.createdAt.toISOString(),
  };
}

export function toVendorOrderItem(item: schema.OrderItem): VendorOrderItem {
  return {
    id: item.id,
    productId: item.productId,
    variantId: item.variantId,
    productName: item.productNameSnapshot,
    productSlug: item.productSlugSnapshot,
    variantName: item.variantNameSnapshot,
    sku: item.skuSnapshot,
    unitLabel: item.unitLabelSnapshot,
    thumbnailUrl: item.thumbnailUrlSnapshot,
    quantity: item.quantity,
    unitPriceMinor: item.unitPriceMinor,
    lineTotalMinor: item.lineTotalMinor,
  };
}

export function toVendorOrderShipment(shipment: schema.Shipment): VendorOrderShipment {
  const address = shipment.recipientAddressSnapshot;

  return {
    id: shipment.id,
    carrierCode: shipment.carrierCode,
    trackingCode: shipment.trackingCode,
    shippingStatus: shipment.shippingStatus,
    codStatus: shipment.codStatus,
    codAmountMinor: shipment.codAmountMinor,
    shippingFeeMinor: shipment.shippingFeeMinor,
    weightGrams: shipment.weightGrams,
    carrierNotes: shipment.carrierNotes,
    deliveredAt: iso(shipment.deliveredAt),
    recipientAddress: {
      name: address.name,
      phone: address.phone,
      addressLine: address.addressLine,
      wardName: address.wardName,
      districtName: address.districtName ?? null,
      provinceName: address.provinceName,
      fullAddressText: address.fullAddressText,
    },
  };
}

export function toVendorOrderHistoryEntry(
  entry: schema.OrderStateHistory,
): VendorOrderHistoryEntry {
  return {
    id: entry.id,
    fromStatus: entry.fromStatus,
    toStatus: entry.toStatus,
    actorType: entry.actorType,
    reason: entry.reason,
    createdAt: entry.createdAt.toISOString(),
  };
}

export function toVendorOrderDetail(
  row: VendorSubOrderRow,
  items: schema.OrderItem[],
  shipment: schema.Shipment | null,
  history: schema.OrderStateHistory[],
  retrieval: schema.Shipment | null = null,
): VendorOrderDetail {
  const { subOrder } = row;

  return {
    ...toVendorOrderSummary(row),
    rawSubtotalMinor: subOrder.rawSubtotalMinor,
    vendorDiscountMinor: subOrder.vendorDiscountMinor,
    shippingFeeMinor: subOrder.shippingFeeMinor,
    commissionRateBps: subOrder.commissionRateBps,
    commissionAmountMinor: subOrder.commissionAmountMinor,
    vendorVoucherCode: subOrder.vendorVoucherCodeSnapshot,
    cancelReason: subOrder.cancelReason,
    shippedAt: iso(subOrder.shippedAt),
    deliveredAt: iso(subOrder.deliveredAt),
    completedAt: iso(subOrder.completedAt),
    cancelledAt: iso(subOrder.cancelledAt),
    items: items.map(toVendorOrderItem),
    shipment: shipment === null ? null : toVendorOrderShipment(shipment),
    history: history.map(toVendorOrderHistoryEntry),
    pendingReturnReceipt: pendingReturnReceipt(subOrder, shipment, retrieval),
  };
}

/** Which "Đã nhận lại hàng" the shop owes, if any (DR-0057 A2, B3). */
export function pendingReturnReceipt(
  subOrder: Pick<schema.SubOrder, 'status'>,
  forward: Pick<schema.Shipment, 'shippingStatus' | 'returnReceivedAt'> | null,
  retrieval: Pick<schema.Shipment, 'shippingStatus' | 'returnReceivedAt'> | null,
): 'RTO' | 'RETRIEVAL' | null {
  if (
    subOrder.status === 'DISPUTED' &&
    retrieval?.shippingStatus === 'DELIVERED' &&
    retrieval.returnReceivedAt === null
  ) {
    return 'RETRIEVAL';
  }
  if (
    subOrder.status !== 'RETURNED' &&
    forward?.shippingStatus === 'RETURNED' &&
    forward.returnReceivedAt === null
  ) {
    return 'RTO';
  }
  return null;
}
