import type { components } from '@repo/api-contract';

import { ApiError, apiRequest } from './api-client';

export type OrderDetail = components['schemas']['OrderDetailResponseDto'];
export type PlaceOrderInput = components['schemas']['PlaceOrderDto'];
export type RefundReasonCode = components['schemas']['RequestRefundDto']['reason'];
export type RefundDestinationCode =
  components['schemas']['RequestRefundDto']['refundDestinationType'];

export interface OrderPackageProductItem {
  id: string;
  productId: string;
  variantId?: string;
  productName: string;
  variantName: string;
  thumbnailUrl: string | null;
  quantity: number;
  unitPriceMinor: number;
  hasReviewed: boolean;
  userRating?: number;
  userReviewContent?: string;
}

export interface SubmitRefundRequestInput {
  subOrderId: string;
  reason: RefundReasonCode;
  description: string;
  evidenceImages: string[];
  isReturnRequired?: boolean;
  refundDestinationType?: RefundDestinationCode;
  bankAccount?: {
    bankCode: string;
    bankName: string;
    accountNumber: string;
    accountHolderName: string;
    saveForFuture?: boolean;
  };
}

export interface SubmitProductReviewInput {
  orderCode: string;
  variantId?: string;
  rating: number;
  content: string;
  imageUrls?: string[];
}

const STATUS_LABELS: Record<string, string> = {
  PENDING_PAYMENT: 'Chờ thanh toán',
  PAID: 'Đã thanh toán',
  PROCESSING: 'Đang xử lý',
  AWAITING_CONFIRMATION: 'Chờ HTX xác nhận',
  CONFIRMED: 'HTX đã xác nhận',
  PACKING: 'Đang đóng gói',
  SHIPPING: 'Đang vận chuyển',
  DELIVERED: 'Đã giao hàng',
  COMPLETED: 'Hoàn thành',
  CANCELLED: 'Đã hủy',
  DISPUTED: 'Đang khiếu nại',
  RETURNED: 'Đã hoàn hàng',
  REFUNDED: 'Đã hoàn tiền',
  HOLDING: 'Đang giữ ký quỹ',
  FROZEN: 'Tạm khóa ký quỹ',
  RELEASED: 'Đã mở khóa ký quỹ',
};

export function orderStatusLabel(status: string): string {
  return STATUS_LABELS[status] ?? status;
}

export async function fetchOrder(orderCode: string): Promise<OrderDetail> {
  const response = await apiRequest<{ data: OrderDetail }>(
    `/orders/${encodeURIComponent(orderCode)}`,
  );
  return response.data;
}

export async function placeOrder(input: PlaceOrderInput): Promise<OrderDetail> {
  const response = await apiRequest<{ data: OrderDetail }>('/checkout', {
    method: 'POST',
    headers: { 'Idempotency-Key': input.idempotencyKey },
    body: input,
  });
  return response.data;
}

type OrderSubOrder = OrderDetail['subOrders'][number];

export interface OrderPackage {
  id: string;
  subOrderCode: string;
  vendorId: OrderSubOrder['vendorId'];
  vendorName: OrderSubOrder['vendorName'];
  productName: string;
  status: string;
  rawStatus: OrderSubOrder['status'];
  rawEscrowStatus: OrderSubOrder['escrowStatus'];
  payableMinor: OrderSubOrder['payableMinor'];
  carrier: string;
  indexStr: string;
  img: string | null;
  items: OrderPackageProductItem[];
  history: { id: string; label: string; date: string }[];
  escrowStatus: string;
}

export function orderPackages(order: OrderDetail): OrderPackage[] {
  return order.subOrders.map((sub, index) => ({
    id: sub.id,
    subOrderCode: sub.subOrderCode,
    vendorId: sub.vendorId,
    vendorName: sub.vendorName,
    productName: sub.items
      .map((item) => `${item.productNameSnapshot} (x${String(item.quantity)})`)
      .join(', '),
    status: orderStatusLabel(sub.status),
    rawStatus: sub.status,
    rawEscrowStatus: sub.escrowStatus,
    payableMinor: sub.payableMinor,
    carrier: sub.shipment
      ? `${sub.shipment.carrierCode} · ${sub.shipment.trackingCode}`
      : 'Chưa có vận đơn',
    indexStr: `Kiện số ${String(index + 1)}/${String(order.subOrders.length)}`,
    img: sub.items[0]?.thumbnailUrlSnapshot ?? null,
    items: sub.items.map((item): OrderPackageProductItem => ({
      id: item.id,
      productId: item.productId,
      ...(item.variantId ? { variantId: item.variantId } : {}),
      productName: item.productNameSnapshot,
      variantName: item.variantNameSnapshot,
      thumbnailUrl: item.thumbnailUrlSnapshot ?? null,
      quantity: item.quantity,
      unitPriceMinor: item.unitPriceMinor,
      hasReviewed: Boolean(item.hasReviewed),
      ...(typeof item.userRating === 'number' ? { userRating: item.userRating } : {}),
      ...(typeof item.userReviewContent === 'string'
        ? { userReviewContent: item.userReviewContent }
        : {}),
    })),
    history: order.stateHistory
      .filter((entry) => entry.subOrderId === sub.id)
      .map((entry) => ({
        id: entry.id,
        label: orderStatusLabel(entry.toStatus),
        date: new Date(entry.createdAt).toLocaleString('vi-VN'),
      })),
    escrowStatus: orderStatusLabel(sub.escrowStatus),
  }));
}

export async function confirmSubOrderDelivery(subOrderId: string): Promise<unknown> {
  const encodedId = encodeURIComponent(subOrderId);
  try {
    return await apiRequest(`/api/logistics/sub-orders/${encodedId}/confirm-delivery`, {
      method: 'POST',
    });
  } catch (error: unknown) {
    if (error instanceof ApiError && (error.status === 404 || error.status === 403)) {
      return await apiRequest(`/api/v1/orders/sub-orders/${encodedId}/confirm-delivery`, {
        method: 'POST',
      });
    }
    throw error;
  }
}

export async function requestSubOrderRefund(input: SubmitRefundRequestInput): Promise<unknown> {
  return await apiRequest('/api/logistics/refunds/request', {
    method: 'POST',
    body: {
      subOrderId: input.subOrderId,
      reason: input.reason,
      isReturnRequired: input.isReturnRequired ?? false,
      refundDestinationType: input.refundDestinationType ?? 'PLATFORM_VOUCHER',
      description: input.description.trim(),
      ...(input.evidenceImages.length > 0 ? { evidenceImages: input.evidenceImages } : {}),
      ...(input.bankAccount ? { bankAccount: input.bankAccount } : {}),
    },
  });
}

export async function submitProductReview(
  productId: string,
  input: SubmitProductReviewInput,
): Promise<unknown> {
  const validImageUrls = (input.imageUrls ?? []).filter((url) => url.trim().length > 0);
  const mediaItems =
    validImageUrls.length > 0
      ? validImageUrls.map((url) => ({
          type: 'IMAGE' as const,
          url,
        }))
      : undefined;

  const baseBody = {
    orderCode: input.orderCode,
    rating: input.rating,
    content: input.content.trim(),
    ...(input.variantId ? { variantId: input.variantId } : {}),
    ...(mediaItems ? { media: mediaItems } : {}),
  };

  try {
    return await apiRequest(`/api/products/${encodeURIComponent(productId)}/reviews`, {
      method: 'POST',
      body: {
        ...baseBody,
        ...(validImageUrls.length > 0 ? { imageUrls: validImageUrls } : {}),
      },
    });
  } catch (error: unknown) {
    if (validImageUrls.length > 0) {
      return await apiRequest(`/api/products/${encodeURIComponent(productId)}/reviews`, {
        method: 'POST',
        body: baseBody,
      });
    }
    throw error;
  }
}

export async function cancelOrderByCode(orderCode: string, reason?: string): Promise<unknown> {
  const encodedCode = encodeURIComponent(orderCode);
  return await apiRequest(`/api/orders/${encodedCode}/cancel`, {
    method: 'POST',
    body: {
      reason: reason ?? 'Khách hàng chủ động hủy đơn hàng trên ứng dụng Mobile',
    },
  });
}
