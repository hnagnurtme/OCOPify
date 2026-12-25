import {
  useMutation,
  useQuery,
  useQueryClient,
  type UseMutationResult,
  type UseQueryResult,
} from '@tanstack/react-query';
import { z } from 'zod';

import { FINANCE_ENDPOINTS } from '@/features/finance/endpoints';
import { apiClient, type ApiError } from '@/lib/http/client';

import { financeKeys } from './keys';

/*
 * Carrier COD reconciliation, moved here from the shipper simulator (DR-0064).
 * The contract declares no body for these
 * `logistics` routes, so the shapes are parsed instead of assumed.
 */

/** The only carrier checkout assigns today (`CheckoutService`). */
const CARRIER_CODE = 'GHTK';

/** The contract types these request bodies as absent, so `post` is widened here. */
const postUntyped = apiClient.post as (
  endpoint: string,
  body: unknown,
  options?: { params: Record<string, string> },
) => Promise<unknown>;

const reconciliationSchema = z.object({
  id: z.string(),
  reconciliationCode: z.string(),
  carrierCode: z.string(),
  totalShipmentsCount: z.number(),
  totalCodCollectedMinor: z.number(),
  totalShippingFeeDeductedMinor: z.number(),
  netExpectedPayoutMinor: z.number(),
  status: z.string(),
  bankTransferReference: z.string().nullish(),
  settledAt: z.string().nullish(),
});

export type Reconciliation = z.infer<typeof reconciliationSchema>;

function useInvalidateFinance(): () => Promise<void> {
  const queryClient = useQueryClient();
  return async () => {
    await queryClient.invalidateQueries({ queryKey: financeKeys.all });
  };
}

export function useReconciliations(): UseQueryResult<Reconciliation[], ApiError> {
  return useQuery<Reconciliation[], ApiError>({
    queryKey: financeKeys.reconciliations(),
    queryFn: async () =>
      z.array(reconciliationSchema).parse(await apiClient.get(FINANCE_ENDPOINTS.RECONCILIATIONS)),
  });
}

export function useGenerateReconciliation(): UseMutationResult<Reconciliation, ApiError> {
  const invalidate = useInvalidateFinance();
  return useMutation<Reconciliation, ApiError, unknown>({
    mutationFn: async () =>
      reconciliationSchema.parse(
        await postUntyped(FINANCE_ENDPOINTS.RECONCILIATION_GENERATE, {
          carrierCode: CARRIER_CODE,
        }),
      ),
    onSuccess: invalidate,
  });
}

export interface SettleVariables {
  reconciliation: Reconciliation;
  bankTransferReference: string;
}

export function useSettleReconciliation(): UseMutationResult<
  Reconciliation,
  ApiError,
  SettleVariables
> {
  const invalidate = useInvalidateFinance();
  return useMutation<Reconciliation, ApiError, SettleVariables>({
    mutationFn: async ({ reconciliation, bankTransferReference }) =>
      reconciliationSchema.parse(
        await postUntyped(
          FINANCE_ENDPOINTS.RECONCILIATION_SETTLE,
          {
            actualReceivedAmountMinor: reconciliation.netExpectedPayoutMinor,
            bankTransferReference,
          },
          { params: { id: reconciliation.id } },
        ),
      ),
    onSuccess: invalidate,
  });
}
