import {
  useMutation,
  useQuery,
  type UseMutationResult,
  type UseQueryResult,
} from '@tanstack/react-query';

import type {
  AiAssistantMessageResponse,
  AiStatusResponse,
  SendAiMessageDto,
} from '@/features/ai-assistant/types';
import { apiClient, rawRequest, type ApiError } from '@/lib/http/client';

export const AI_ASSISTANT_QUERY_KEYS = {
  status: ['ai-assistant', 'status'] as const,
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
 * Send a chat message to the Multi-role AI Copilot.
 */
export function useSendAiMessage(): UseMutationResult<
  AiAssistantMessageResponse,
  ApiError,
  SendAiMessageDto
> {
  return useMutation({
    mutationFn: async (payload: SendAiMessageDto) => {
      const response = await apiClient.post('/api/v1/ai-assistant/messages', payload);
      return response;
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
