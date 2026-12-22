import type { components } from '@repo/api-contract';

export type VendorProfile = components['schemas']['VendorSelfProfileResponseDto']['data'];
export type VendorProduct =
  components['schemas']['VendorProductSummaryPageResponseDto']['data'][number];
export type VendorProductsResponse = components['schemas']['VendorProductSummaryPageResponseDto'];
export type VendorOrder = components['schemas']['VendorOrderPageResponseDto']['data'][number];
export type VendorOrdersResponse = components['schemas']['VendorOrderPageResponseDto'];
export type VendorOrderStatus = VendorOrder['status'];
export type VendorOrderDetail = components['schemas']['VendorOrderDetailResponseDto']['data'];
export type VendorOrderStats = {
  byStatus: Record<VendorOrderStatus, number>;
  total: number;
  overdueConfirmationCount: number;
};
export type VendorFinanceSummary = components['schemas']['VendorFinanceSummaryResponseDto']['data'];
export type VendorRevenueSeries = components['schemas']['VendorRevenueSeriesResponseDto']['data'];

export type VendorProductsQuery = {
  page?: number;
  limit?: number;
  search?: string;
  status?: string;
  categoryId?: string;
  certificationState?: string;
  stockState?: string;
  sortBy?: string;
  sortOrder?: string;
};

export type VendorOrdersQuery = {
  page?: number;
  limit?: number;
  status?: string;
  from?: string;
  to?: string;
  search?: string;
  sortOrder?: string;
};
