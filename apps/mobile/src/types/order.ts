import type { components } from '@repo/api-contract';

export type OrderStatus =
  components['schemas']['VendorOrderPageResponseDto']['data'][number]['status'];
export type Order = components['schemas']['VendorOrderPageResponseDto']['data'][number];
export type OrderDetail = components['schemas']['VendorOrderDetailResponseDto']['data'];
