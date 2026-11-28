import type { components } from '@repo/api-contract';

export type VendorProfile = components['schemas']['VendorSelfProfileResponseDto']['data'];
export type VendorProduct =
  components['schemas']['VendorProductSummaryPageResponseDto']['data'][number];
export type VendorProductsResponse = components['schemas']['VendorProductSummaryPageResponseDto'];
export type VendorOrder = components['schemas']['VendorOrderPageResponseDto']['data'][number];
export type VendorOrdersResponse = components['schemas']['VendorOrderPageResponseDto'];
export type VendorOrderStatus = VendorOrder['status'];
export type VendorOrderDetail = components['schemas']['VendorOrderDetailResponseDto']['data'];
export interface VendorOrderStats {
  byStatus: Record<VendorOrderStatus, number>;
  total: number;
  overdueConfirmationCount: number;
}
export type VendorFinanceSummary = components['schemas']['VendorFinanceSummaryResponseDto']['data'];
export type VendorRevenueSeries = components['schemas']['VendorRevenueSeriesResponseDto']['data'];

export interface VendorProductsQuery {
  page?: number | undefined;
  limit?: number | undefined;
  search?: string | undefined;
  status?: string | undefined;
  categoryId?: string | undefined;
  certificationState?: string | undefined;
  stockState?: string | undefined;
  sortBy?: string | undefined;
  sortOrder?: string | undefined;
}

export interface VendorOrdersQuery {
  page?: number | undefined;
  limit?: number | undefined;
  status?: string | undefined;
  from?: string | undefined;
  to?: string | undefined;
  search?: string | undefined;
  sortOrder?: string | undefined;
}
