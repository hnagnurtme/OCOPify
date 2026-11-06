import {
  useMutation,
  useQuery,
  useQueryClient,
  type UseMutationResult,
  type UseQueryResult,
} from '@tanstack/react-query';

import type {
  AiAssistantMessageResponse,
  AiStatusResponse,
  PurchaseVendorAiPackDto,
  PurchaseVendorAiPackResponse,
  SendAiMessageDto,
  VendorAiQuotaDetails,
  VerifyVendorAiPurchaseResponse,
} from '@/features/ai-assistant/types';
import { apiClient, rawRequest, type ApiError } from '@/lib/http/client';

export const AI_ASSISTANT_QUERY_KEYS = {
  status: ['ai-assistant', 'status'] as const,
  vendorQuota: ['ai-assistant', 'vendor-quota'] as const,
};

/**
 * Check if the AI Assistant killswitch is active or enabled.
 */
export function useAiAssistantStatus(options?: {
  enabled?: boolean;
}): UseQueryResult<AiStatusResponse> {
  return useQuery({
    queryKey: AI_ASSISTANT_QUERY_KEYS.status,
    queryFn: async () => {
      const response = await apiClient.get('/api/v1/ai-assistant/status');
      return response;
    },
    staleTime: 5 * 60 * 1000,
    retry: false,
    enabled: options?.enabled ?? true,
  });
}

/**
 * Fetch detailed quota, available VietQR packages, and purchase history for a vendor.
 */
export function useVendorAiQuota(options?: {
  enabled?: boolean;
}): UseQueryResult<VendorAiQuotaDetails> {
  return useQuery({
    queryKey: AI_ASSISTANT_QUERY_KEYS.vendorQuota,
    queryFn: async () => {
      const response = await apiClient.get('/api/v1/ai-assistant/vendor-quota');
      return response;
    },
    staleTime: 60 * 1000,
    retry: false,
    enabled: options?.enabled ?? true,
  });
}

/**
 * Send a chat message to the Multi-role AI Copilot.
 */
export function useSendAiMessage(): UseMutationResult<
  AiAssistantMessageResponse,
  ApiError,
  SendAiMessageDto
> {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (payload: SendAiMessageDto) => {
      const response = await apiClient.post('/api/v1/ai-assistant/messages', payload);
      return response;
    },
    onSuccess: (data) => {
      const vendorQuota = data.vendorQuota;
      if (vendorQuota) {
        queryClient.setQueryData(
          AI_ASSISTANT_QUERY_KEYS.vendorQuota,
          (old: VendorAiQuotaDetails | undefined) => {
            if (!old) return old;
            return {
              ...old,
              quota: vendorQuota,
            };
          },
        );
      }
    },
  });
}

/**
 * Top up AI credits by purchasing a package via VietQR.
 */
export function usePurchaseVendorAiPack(): UseMutationResult<
  PurchaseVendorAiPackResponse,
  ApiError,
  PurchaseVendorAiPackDto
> {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (payload: PurchaseVendorAiPackDto) => {
      const idempotencyKey = crypto.randomUUID();
      const response = await apiClient.post('/api/v1/ai-assistant/vendor-quota/purchase', payload, {
        headers: {
          'Idempotency-Key': idempotencyKey,
        },
      });
      return response;
    },
    onSuccess: (data) => {
      if (data.purchase.status === 'COMPLETED') {
        queryClient.setQueryData(
          AI_ASSISTANT_QUERY_KEYS.vendorQuota,
          (old: VendorAiQuotaDetails | undefined) => {
            if (!old) return old;
            return {
              ...old,
              quota: data.quota,
              recentPurchases: [data.purchase, ...old.recentPurchases],
            };
          },
        );
        void queryClient.invalidateQueries({ queryKey: AI_ASSISTANT_QUERY_KEYS.status });
      }
    },
  });
}

/**
 * Verify and reconcile VietQR payment link status with PayOS.
 */
export function useVerifyVendorAiPurchase(): UseMutationResult<
  VerifyVendorAiPurchaseResponse,
  ApiError,
  string
> {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (orderCode: string) => {
      const response = await apiClient.get('/api/v1/ai-assistant/vendor-quota/verify/{orderCode}', {
        params: { orderCode },
      });
      return response;
    },
    onSuccess: (data) => {
      const quota = data.quota;
      const purchase = data.purchase;
      if (data.success && quota) {
        queryClient.setQueryData(
          AI_ASSISTANT_QUERY_KEYS.vendorQuota,
          (old: VendorAiQuotaDetails | undefined) => {
            if (!old) return old;
            return {
              ...old,
              quota,
              recentPurchases: purchase
                ? [purchase, ...old.recentPurchases.filter((p) => p.id !== purchase.id)]
                : old.recentPurchases,
            };
          },
        );
        void queryClient.invalidateQueries({ queryKey: AI_ASSISTANT_QUERY_KEYS.status });
        void queryClient.invalidateQueries({ queryKey: AI_ASSISTANT_QUERY_KEYS.vendorQuota });
      }
    },
  });
}

/**
 * Clear a conversation session by ID in Redis.
 */
export function useClearAiConversation(): UseMutationResult<undefined, ApiError, string> {
  return useMutation({
    mutationFn: async (conversationId: string) => {
      await rawRequest<undefined>(
        `/api/v1/ai-assistant/conversations/${encodeURIComponent(conversationId)}`,
        {
          method: 'DELETE',
        },
      );
      return undefined;
    },
  });
}
