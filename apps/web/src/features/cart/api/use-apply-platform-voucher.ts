import { useMutation, useQueryClient, type UseMutationResult } from '@tanstack/react-query';

import { CART_ENDPOINTS } from '@/features/cart/endpoints';
import type { ApplyVoucherInput, CartDetailResponse } from '@/features/cart/types';
import { apiClient, type ApiError } from '@/lib/http/client';

import { CART_QUERY_KEY } from './use-cart';

export function useApplyPlatformVoucher(): UseMutationResult<
  CartDetailResponse,
  ApiError,
  string | null
> {
  const queryClient = useQueryClient();

  return useMutation<CartDetailResponse, ApiError, string | null>({
    mutationFn: (code: string | null) => {
      const body: ApplyVoucherInput = { code };
      return apiClient.put(CART_ENDPOINTS.PLATFORM_VOUCHER, body);
    },
    onSuccess: (data) => {
      queryClient.setQueryData(CART_QUERY_KEY, data);
    },
  });
}
