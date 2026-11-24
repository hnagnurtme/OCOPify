import { useMutation, useQueryClient, type UseMutationResult } from '@tanstack/react-query';

import { DISPUTE_ENDPOINTS } from '@/features/disputes/endpoints';
import type { DisputeCase, DisputeDecision } from '@/features/disputes/types';
import { apiClient, type ApiError } from '@/lib/http/client';

import { disputeKeys } from './keys';

export interface DecideDisputeVariables {
  id: string;
  decision: DisputeDecision;
  notes?: string | undefined;
  /** Spec 7.1 / DR-0057 B8: approve less than claimed (buyer keeps the goods). */
  approvedAmountMinor?: number | undefined;
}

/** One of the three Figma buttons: `POST disputes/cases/:id/decision`. */
export function useDecideDispute(): UseMutationResult<
  DisputeCase,
  ApiError,
  DecideDisputeVariables
> {
  const queryClient = useQueryClient();

  return useMutation<DisputeCase, ApiError, DecideDisputeVariables>({
    mutationFn: async ({ id, decision, notes, approvedAmountMinor }) =>
      apiClient.post(
        DISPUTE_ENDPOINTS.DECISION,
        {
          decision,
          ...(notes === undefined || notes === '' ? {} : { notes }),
          ...(approvedAmountMinor === undefined ? {} : { approvedAmountMinor }),
        },
        { params: { id } },
      ),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: disputeKeys.all });
    },
  });
}
