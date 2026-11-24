import {
  keepPreviousData,
  useMutation,
  useQuery,
  useQueryClient,
  type UseMutationResult,
  type UseQueryResult,
} from '@tanstack/react-query';
import { useCallback } from 'react';

import { VENDOR_ORDERS_ENDPOINTS } from '@/features/vendor-orders/endpoints';
import { toOrderDetail, toOrderSummary } from '@/features/vendor-orders/normalize';
import type {
  VendorOrderDetail,
  VendorOrderList,
  VendorOrderQuery,
  VendorOrderStats,
} from '@/features/vendor-orders/types';
import { apiClient, type ApiError } from '@/lib/http/client';

import { vendorOrdersKeys } from './keys';

/**
 * The shop's own sub-orders.
 *
 * `getEnvelope`, not `get`: `meta` is a sibling of `data` and carries the page
 * count. Unwrapping would hand back the rows and drop it.
 *
 * `keepPreviousData` is what makes `DataTable`'s `reloading` state possible —
 * changing a tab keeps the previous rows under a staleness marker instead of
 * blanking the page under the reader's eyes.
 */
export function useVendorOrders(
  query: VendorOrderQuery,
  vendorId?: string,
): UseQueryResult<VendorOrderList, ApiError> {
  return useQuery<VendorOrderList, ApiError>({
    queryKey: vendorOrdersKeys.list(query, vendorId),
    queryFn: async () => {
      const params = {
        page: query.page,
        limit: query.limit,
        sortOrder: query.sortOrder,
        ...(query.status === undefined ? {} : { status: query.status }),
        ...(query.search === undefined || query.search === '' ? {} : { search: query.search }),
        ...(query.from === undefined ? {} : { from: query.from }),
        ...(query.to === undefined ? {} : { to: query.to }),
      };
      const envelope =
        vendorId === undefined
          ? await apiClient.getEnvelope(VENDOR_ORDERS_ENDPOINTS.ORDERS, { params })
          : await apiClient.getEnvelope(VENDOR_ORDERS_ENDPOINTS.ADMIN_ORDERS, {
              params: { ...params, vendorId },
            });

      return { items: envelope.data.map(toOrderSummary), meta: envelope.meta };
    },
    placeholderData: keepPreviousData,
  });
}

/** The counters behind the tab badges, computed over the whole shop. */
export function useVendorOrderStats(vendorId?: string): UseQueryResult<VendorOrderStats, ApiError> {
  return useQuery<VendorOrderStats, ApiError>({
    queryKey: vendorId === undefined ? vendorOrdersKeys.stats : vendorOrdersKeys.statsFor(vendorId),
    queryFn: async () =>
      vendorId === undefined
        ? apiClient.get(VENDOR_ORDERS_ENDPOINTS.ORDER_STATS)
        : apiClient.get(VENDOR_ORDERS_ENDPOINTS.ADMIN_ORDER_STATS, { params: { vendorId } }),
  });
}

export function useVendorOrderDetail(
  subOrderCode: string | undefined,
): UseQueryResult<VendorOrderDetail, ApiError> {
  return useQuery<VendorOrderDetail, ApiError>({
    queryKey: vendorOrdersKeys.detail(subOrderCode ?? ''),
    queryFn: async () =>
      toOrderDetail(
        await apiClient.get(VENDOR_ORDERS_ENDPOINTS.ORDER, {
          params: { subOrderCode: subOrderCode ?? '' },
        }),
      ),
    enabled: subOrderCode !== undefined && subOrderCode !== '',
  });
}

/**
 * Both roots at once after any step: the row that moved is on the list, and
 * the tab badge that counts it is on the counters. Refreshing one and not the
 * other is how a queue ends up showing "Chờ xác nhận · 4" over three rows.
 */
function useInvalidateOrders(): (detail?: VendorOrderDetail) => Promise<void> {
  const queryClient = useQueryClient();

  return useCallback(
    async (detail?: VendorOrderDetail) => {
      /* The step answered with the order as it now stands. Seat it first so
         the page changes at once, then let the refetch confirm it. */
      if (detail !== undefined) {
        queryClient.setQueryData(vendorOrdersKeys.detail(detail.subOrderCode), detail);
      }
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: vendorOrdersKeys.all }),
        queryClient.invalidateQueries({ queryKey: vendorOrdersKeys.stats }),
      ]);
    },
    [queryClient],
  );
}

export function useConfirmVendorOrder(): UseMutationResult<VendorOrderDetail, ApiError, string> {
  const invalidate = useInvalidateOrders();

  return useMutation<VendorOrderDetail, ApiError, string>({
    mutationFn: async (subOrderCode) =>
      toOrderDetail(
        await apiClient.post(VENDOR_ORDERS_ENDPOINTS.ORDER_CONFIRMATION, undefined, {
          params: { subOrderCode },
        }),
      ),
    onSuccess: async (detail) => {
      await invalidate(detail);
    },
  });
}

export function usePackVendorOrder(): UseMutationResult<VendorOrderDetail, ApiError, string> {
  const invalidate = useInvalidateOrders();

  return useMutation<VendorOrderDetail, ApiError, string>({
    mutationFn: async (subOrderCode) =>
      toOrderDetail(
        await apiClient.post(VENDOR_ORDERS_ENDPOINTS.ORDER_PACKING, undefined, {
          params: { subOrderCode },
        }),
      ),
    onSuccess: async (detail) => {
      await invalidate(detail);
    },
  });
}

export interface HandoverInput {
  subOrderCode: string;
  carrierNotes?: string | undefined;
}

export function useHandOverVendorOrder(): UseMutationResult<
  VendorOrderDetail,
  ApiError,
  HandoverInput
> {
  const invalidate = useInvalidateOrders();

  return useMutation<VendorOrderDetail, ApiError, HandoverInput>({
    mutationFn: async ({ subOrderCode, carrierNotes }) =>
      toOrderDetail(
        await apiClient.post(
          VENDOR_ORDERS_ENDPOINTS.ORDER_HANDOVER,
          carrierNotes === undefined || carrierNotes === '' ? {} : { carrierNotes },
          { params: { subOrderCode } },
        ),
      ),
    onSuccess: async (detail) => {
      await invalidate(detail);
    },
  });
}

export interface CancelReviewInput {
  subOrderCode: string;
  approved: boolean;
  rejectionReason?: string | undefined;
  /** With `approved` and no buyer request pending: the shop's own reason. */
  cancelReason?: string | undefined;
}

export function useReviewVendorOrderCancellation(): UseMutationResult<
  VendorOrderDetail,
  ApiError,
  CancelReviewInput
> {
  const invalidate = useInvalidateOrders();

  return useMutation<VendorOrderDetail, ApiError, CancelReviewInput>({
    mutationFn: async ({ subOrderCode, approved, rejectionReason, cancelReason }) =>
      toOrderDetail(
        await apiClient.post(
          VENDOR_ORDERS_ENDPOINTS.ORDER_CANCEL_REVIEW,
          {
            approved,
            ...(rejectionReason === undefined || rejectionReason === '' ? {} : { rejectionReason }),
            ...(cancelReason === undefined || cancelReason === '' ? {} : { cancelReason }),
          },
          { params: { subOrderCode } },
        ),
      ),
    onSuccess: async (detail) => {
      await invalidate(detail);
    },
  });
}

export interface ReturnReceiptInput {
  subOrderCode: string;
  condition: 'RESELLABLE' | 'DISCARDED' | 'MISMATCH';
  note?: string | undefined;
}

/** "Đã nhận lại hàng" for a returned or retrieved parcel (DR-0057). */
export function useReceiveVendorOrderReturn(): UseMutationResult<
  VendorOrderDetail,
  ApiError,
  ReturnReceiptInput
> {
  const invalidate = useInvalidateOrders();

  return useMutation<VendorOrderDetail, ApiError, ReturnReceiptInput>({
    mutationFn: async ({ subOrderCode, condition, note }) =>
      toOrderDetail(
        await apiClient.post(
          VENDOR_ORDERS_ENDPOINTS.ORDER_RETURN_RECEIPT,
          { condition, ...(note === undefined || note === '' ? {} : { note }) },
          { params: { subOrderCode } },
        ),
      ),
    onSuccess: async (detail) => {
      await invalidate(detail);
    },
  });
}
