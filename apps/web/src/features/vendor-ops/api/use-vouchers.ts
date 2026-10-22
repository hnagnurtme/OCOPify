import {
  keepPreviousData,
  useMutation,
  useQuery,
  useQueryClient,
  type UseMutationResult,
  type UseQueryResult,
} from '@tanstack/react-query';
import { useCallback } from 'react';

import { VENDOR_OPS_ENDPOINTS } from '@/features/vendor-ops/endpoints';
import { toVoucher } from '@/features/vendor-ops/normalize';
import type {
  VendorVoucher,
  VendorVoucherList,
  VendorVoucherQuery,
} from '@/features/vendor-ops/types';
import { apiClient, type ApiError } from '@/lib/http/client';

import { vendorOpsKeys } from './keys';

export interface CreateVoucherBody {
  code: string;
  title: string;
  description?: string | null;
  discountType: 'PERCENTAGE' | 'FIXED_AMOUNT';
  discountValue: number;
  minOrderValueMinor: number;
  maxDiscountMinor?: number | null;
  usageLimit?: number | null;
  startsAt: string;
  expiresAt: string;
  isActive: boolean;
}

export type UpdateVoucherBody = Partial<CreateVoucherBody>;

function useInvalidateVouchers(): () => Promise<void> {
  const queryClient = useQueryClient();

  return useCallback(async () => {
    await queryClient.invalidateQueries({ queryKey: vendorOpsKeys.vouchers });
  }, [queryClient]);
}

/**
 * The shop's vouchers.
 *
 * `getEnvelope`, not `get`: `meta` is a sibling of `data` and carries the page
 * count the pager needs. `keepPreviousData` is what lets `DataTable` show the
 * `reloading` state instead of blanking the page when a tab changes.
 */
export function useVendorVouchers(
  query: VendorVoucherQuery,
): UseQueryResult<VendorVoucherList, ApiError> {
  return useQuery<VendorVoucherList, ApiError>({
    queryKey: vendorOpsKeys.voucherList(query),
    queryFn: async () => {
      const envelope = await apiClient.getEnvelope(VENDOR_OPS_ENDPOINTS.VOUCHERS, {
        params: {
          page: query.page,
          limit: query.limit,
          sortBy: query.sortBy,
          sortOrder: query.sortOrder,
          ...(query.status === undefined ? {} : { status: query.status }),
          ...(query.search === undefined || query.search === '' ? {} : { search: query.search }),
        },
      });

      return { items: envelope.data.map(toVoucher), meta: envelope.meta };
    },
    placeholderData: keepPreviousData,
  });
}

export function useCreateVoucher(): UseMutationResult<VendorVoucher, ApiError, CreateVoucherBody> {
  const invalidate = useInvalidateVouchers();

  return useMutation<VendorVoucher, ApiError, CreateVoucherBody>({
    mutationFn: async (body) =>
      toVoucher(await apiClient.post(VENDOR_OPS_ENDPOINTS.VOUCHERS, body)),
    onSuccess: invalidate,
  });
}

export function useUpdateVoucher(
  id: string | undefined,
): UseMutationResult<VendorVoucher, ApiError, UpdateVoucherBody> {
  const invalidate = useInvalidateVouchers();

  return useMutation<VendorVoucher, ApiError, UpdateVoucherBody>({
    mutationFn: async (body) => {
      if (id === undefined) throw new Error('No voucher to update');
      return toVoucher(
        await apiClient.patch(VENDOR_OPS_ENDPOINTS.VOUCHER, body, { params: { id } }),
      );
    },
    onSuccess: invalidate,
  });
}

/**
 * Pause and resume are two calls on one path, not a boolean inside `PATCH`:
 * "bật ưu đãi" is one decision with one audit entry, and a client should not
 * have to send the whole voucher to make it (rule 06).
 */
export function useSetVoucherActivation(): UseMutationResult<
  VendorVoucher,
  ApiError,
  { id: string; isActive: boolean }
> {
  const invalidate = useInvalidateVouchers();

  return useMutation<VendorVoucher, ApiError, { id: string; isActive: boolean }>({
    mutationFn: async ({ id, isActive }) =>
      toVoucher(
        isActive
          ? await apiClient.post(VENDOR_OPS_ENDPOINTS.VOUCHER_ACTIVATION, undefined, {
              params: { id },
            })
          : await apiClient.delete(VENDOR_OPS_ENDPOINTS.VOUCHER_ACTIVATION, {
              params: { id },
            }),
      ),
    onSuccess: invalidate,
  });
}

export function useDeleteVoucher(): UseMutationResult<undefined, ApiError, string> {
  const invalidate = useInvalidateVouchers();

  return useMutation<undefined, ApiError, string>({
    mutationFn: async (id) => {
      await apiClient.delete(VENDOR_OPS_ENDPOINTS.VOUCHER, { params: { id } });
      return undefined;
    },
    onSuccess: invalidate,
  });
}
