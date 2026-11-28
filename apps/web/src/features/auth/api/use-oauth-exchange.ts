import { useMutation, type UseMutationResult } from '@tanstack/react-query';

import { useAuthStore } from '@/entities/session';
import { AUTH_ENDPOINTS } from '@/features/auth/endpoints';
import type { OAuthExchangeDto, OAuthExchangeResponse } from '@/features/auth/types';
import { apiClient, type ApiError } from '@/lib/http/client';

export function useOAuthExchange(): UseMutationResult<
  OAuthExchangeResponse,
  ApiError,
  OAuthExchangeDto
> {
  const setAuth = useAuthStore((state) => state.setAuth);

  return useMutation<OAuthExchangeResponse, ApiError, OAuthExchangeDto>({
    mutationFn: (payload: OAuthExchangeDto) =>
      apiClient.post(AUTH_ENDPOINTS.OAUTH_EXCHANGE, payload, { skipAuthRefresh: true }),
    onSuccess: ({ accessToken, user, context }) => {
      setAuth(accessToken, user, context);
    },
  });
}
