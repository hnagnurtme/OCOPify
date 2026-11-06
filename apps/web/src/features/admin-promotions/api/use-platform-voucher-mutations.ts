import { useMutation, useQueryClient, type UseMutationResult } from '@tanstack/react-query';

import { ADMIN_PROMOTION_ENDPOINTS } from '@/features/admin-promotions/endpoints';
import { toPlatformVoucher } from '@/features/admin-promotions/normalize';
import type {
  CreatePlatformVoucherBody,
  PlatformVoucher,
  PlatformVoucherBudget,
  UpdatePlatformVoucherBody,
} from '@/features/admin-promotions/types';
import { apiClient, type ApiError } from '@/lib/http/client';

import { adminPromotionKeys } from './keys';

/*
 * The mutations are written out one by one rather than through a helper taking
 * a path: the request body type is derived from the literal path, and a helper
 * over a union of paths cannot resolve it without a cast.
 */

function useInvalidateAdminPromotions(): () => Promise<void> {
  const queryClient = useQueryClient();
  return async () => {
    await queryClient.invalidateQueries({ queryKey: adminPromotionKeys.all });
  };
}

export function useCreatePlatformVoucher(): UseMutationResult<
  PlatformVoucher,
  ApiError,
  CreatePlatformVoucherBody
> {
  const invalidate = useInvalidateAdminPromotions();

  return useMutation<PlatformVoucher, ApiError, CreatePlatformVoucherBody>({
    mutationFn: async (body) =>
      toPlatformVoucher(await apiClient.post(ADMIN_PROMOTION_ENDPOINTS.VOUCHERS, body)),
    onSuccess: invalidate,
  });
}

export interface UpdatePlatformVoucherVariables {
  id: string;
  body: UpdatePlatformVoucherBody;
}

/** "Chỉnh sửa Voucher" and "Gia hạn Voucher" are both this `PATCH` (plan/09 §3.4). */
export function useUpdatePlatformVoucher(): UseMutationResult<
  PlatformVoucher,
  ApiError,
  UpdatePlatformVoucherVariables
> {
  const invalidate = useInvalidateAdminPromotions();

  return useMutation<PlatformVoucher, ApiError, UpdatePlatformVoucherVariables>({
    mutationFn: async ({ id, body }) =>
      toPlatformVoucher(
        await apiClient.patch(ADMIN_PROMOTION_ENDPOINTS.VOUCHER, body, { params: { id } }),
      ),
    onSuccess: invalidate,
  });
}

export interface VoucherActivationVariables {
  id: string;
  isActive: boolean;
}

/**
 * Pause and resume are two verbs on one path rather than a boolean inside the
 * `PATCH`: each is one decision with one audit entry.
 */
export function useSetPlatformVoucherActivation(): UseMutationResult<
  PlatformVoucher,
  ApiError,
  VoucherActivationVariables
> {
  const invalidate = useInvalidateAdminPromotions();

  return useMutation<PlatformVoucher, ApiError, VoucherActivationVariables>({
    mutationFn: async ({ id, isActive }) =>
      toPlatformVoucher(
        isActive
          ? await apiClient.post(ADMIN_PROMOTION_ENDPOINTS.ACTIVATION, undefined, {
              params: { id },
            })
          : await apiClient.delete(ADMIN_PROMOTION_ENDPOINTS.ACTIVATION, { params: { id } }),
      ),
    onSuccess: invalidate,
  });
}

/** Soft delete. The server answers 409 once the voucher has been redeemed (Q36). */
export function useDeletePlatformVoucher(): UseMutationResult<undefined, ApiError, string> {
  const invalidate = useInvalidateAdminPromotions();

  return useMutation<undefined, ApiError, string>({
    mutationFn: async (id) => {
      await apiClient.delete(ADMIN_PROMOTION_ENDPOINTS.VOUCHER, { params: { id } });
      return undefined;
    },
    onSuccess: invalidate,
  });
}

export interface SetPlatformVoucherBudgetVariables {
  /** `YYYY-MM`, Vietnam time. */
  month: string;
  amountMinor: number;
}

/**
 * Sets or replaces the platform-wide budget of one month (Q35). `PUT`: the same
 * amount twice is the same row. Invalidating `all` refreshes the budget tile.
 */
export function useSetPlatformVoucherBudget(): UseMutationResult<
  PlatformVoucherBudget,
  ApiError,
  SetPlatformVoucherBudgetVariables
> {
  const invalidate = useInvalidateAdminPromotions();

  return useMutation<PlatformVoucherBudget, ApiError, SetPlatformVoucherBudgetVariables>({
    mutationFn: async ({ month, amountMinor }) =>
      apiClient.put(ADMIN_PROMOTION_ENDPOINTS.BUDGET, { amountMinor }, { params: { month } }),
    onSuccess: invalidate,
  });
}
