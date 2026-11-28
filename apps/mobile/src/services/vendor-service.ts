import type { components } from '@repo/api-contract';

import type {
  VendorFinanceSummary,
  VendorOrderDetail,
  VendorOrderStats,
  VendorOrderStatus,
  VendorOrdersQuery,
  VendorOrdersResponse,
  VendorProductsQuery,
  VendorProductsResponse,
  VendorProfile,
} from '@/types/vendor';

import { ApiError, apiRequest } from './api-client';

type VendorProfileResponse = components['schemas']['VendorSelfProfileResponseDto'];
type VendorOrderDetailResponse = components['schemas']['VendorOrderDetailResponseDto'];
type VendorOrderStatsResponse = components['schemas']['VendorOrderStatsResponseDto'];
type VendorFinanceSummaryResponse = components['schemas']['VendorFinanceSummaryResponseDto'];
type VendorProductVariantResponse = components['schemas']['VendorProductVariantResponseDto'];

function queryString(values: Record<string, string | number | undefined>): string {
  const params = Object.entries(values).filter(
    (entry): entry is [string, string | number] => entry[1] !== undefined,
  );
  return params.length === 0
    ? ''
    : `?${new URLSearchParams(params.map(([key, value]) => [key, String(value)])).toString()}`;
}

export async function getVendorProfile(): Promise<VendorProfile> {
  const response = await apiRequest<VendorProfileResponse>('/vendor/profile');
  return response.data;
}

export async function getVendorProducts(
  query: VendorProductsQuery = {},
): Promise<VendorProductsResponse> {
  // The authenticated vendor endpoint resolves vendorId from the JWT by design.
  return apiRequest<VendorProductsResponse>(`/vendor/products${queryString({ ...query })}`);
}

export async function getVendorOrders(
  query: VendorOrdersQuery = {},
): Promise<VendorOrdersResponse> {
  return apiRequest<VendorOrdersResponse>(`/vendor/orders${queryString({ ...query })}`);
}

export async function getVendorOrderStats(): Promise<VendorOrderStats> {
  const response = await apiRequest<VendorOrderStatsResponse>('/vendor/orders/stats');
  return response.data;
}

export async function getVendorOrder(subOrderCode: string): Promise<VendorOrderDetail> {
  const response = await apiRequest<VendorOrderDetailResponse>(
    `/vendor/orders/${encodeURIComponent(subOrderCode)}`,
  );
  return response.data;
}

export async function getVendorFinanceSummary(): Promise<VendorFinanceSummary> {
  const response = await apiRequest<VendorFinanceSummaryResponse>('/vendor/finance/summary');
  return response.data;
}

export async function updateVendorVariantStock(
  variantId: string,
  stockQuantity: number,
  isActive: boolean,
): Promise<components['schemas']['VendorProductVariantResponseDto']['data']> {
  const response = await apiRequest<VendorProductVariantResponse>(
    `/vendor/product-variants/${encodeURIComponent(variantId)}/stock`,
    { method: 'PATCH', body: { stockQuantity, isActive } },
  );
  return response.data;
}

export async function updateOrderStatus(
  orderId: string,
  status: VendorOrderStatus,
): Promise<VendorOrderDetail> {
  const encodedOrderId = encodeURIComponent(orderId);
  let path: string;
  let body: unknown;

  switch (status) {
    case 'CONFIRMED':
      path = `/vendor/orders/${encodedOrderId}/confirmation`;
      body = undefined;
      break;
    case 'PACKING':
      path = `/vendor/orders/${encodedOrderId}/packing`;
      body = undefined;
      break;
    case 'SHIPPING':
      path = `/vendor/orders/${encodedOrderId}/handover`;
      body = {};
      break;
    case 'CANCELLED':
      path = `/vendor/orders/${encodedOrderId}/cancel-review`;
      body = { approved: true } satisfies components['schemas']['ReviewVendorCancelDto'];
      break;
    default:
      throw new ApiError(`Không thể chuyển đơn hàng sang trạng thái ${status}.`);
  }

  const response = await apiRequest<VendorOrderDetailResponse>(path, {
    method: 'POST',
    ...(body === undefined ? {} : { body }),
  });
  return response.data;
}
