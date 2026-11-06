import { useMutation, useQueryClient, type UseMutationResult } from '@tanstack/react-query';

import { DISPUTE_ENDPOINTS } from '@/features/disputes/endpoints';
import type { RtoAssessment, RtoVerdict } from '@/features/disputes/types';
import { apiClient, type ApiError } from '@/lib/http/client';

import { disputeKeys } from './keys';

export interface AssessRtoVariables {
  id: string;
  verdict: RtoVerdict;
  note?: string | undefined;
}

/** "Lỗi do Khách hàng" / "Fake RTO (Lỗi Bưu tá)": `POST disputes/returns/:id/assessment`. */
export function useAssessRto(): UseMutationResult<RtoAssessment, ApiError, AssessRtoVariables> {
  const queryClient = useQueryClient();

  return useMutation<RtoAssessment, ApiError, AssessRtoVariables>({
    mutationFn: async ({ id, verdict, note }) =>
      apiClient.post(
        DISPUTE_ENDPOINTS.ASSESSMENT,
        { verdict, ...(note === undefined || note === '' ? {} : { note }) },
        { params: { id } },
      ),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: disputeKeys.all });
    },
  });
}
