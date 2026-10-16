import { useMutation, useQueryClient, type UseMutationResult } from '@tanstack/react-query';

import { CART_ENDPOINTS } from '@/features/cart/endpoints';
import type { ApplyVoucherInput, CartDetailResponse } from '@/features/cart/types';
import { apiClient, type ApiError } from '@/lib/http/client';

import { CART_QUERY_KEY } from './use-cart';

interface ApplyVendorVoucherParams {
  vendorId: string;
  code: string | null;
}

export function useApplyVendorVoucher(): UseMutationResult<
  CartDetailResponse,
  ApiError,
  ApplyVendorVoucherParams
> {
  const queryClient = useQueryClient();

  return useMutation<CartDetailResponse, ApiError, ApplyVendorVoucherParams>({
    mutationFn: ({ vendorId, code }: ApplyVendorVoucherParams) => {
      const body: ApplyVoucherInput = { code };
      return apiClient.put(CART_ENDPOINTS.VENDOR_VOUCHER, body, {
        params: { vendorId },
      });
    },
    onSuccess: (data) => {
      queryClient.setQueryData(CART_QUERY_KEY, data);
    },
  });
}
