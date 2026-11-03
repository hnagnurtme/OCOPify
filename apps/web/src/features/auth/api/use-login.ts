import { useMutation, useQueryClient, type UseMutationResult } from '@tanstack/react-query';

import { useAuthStore } from '@/entities/session';
import { AUTH_ENDPOINTS } from '@/features/auth/endpoints';
import type { AuthResponse, LoginDto } from '@/features/auth/types';
import { useChatDockStore } from '@/features/chat';
import { apiClient, type ApiError } from '@/lib/http/client';

export function useLogin(): UseMutationResult<AuthResponse, ApiError, LoginDto> {
  const setAuth = useAuthStore((state) => state.setAuth);
  const queryClient = useQueryClient();

  return useMutation<AuthResponse, ApiError, LoginDto>({
    mutationFn: (credentials: LoginDto) => apiClient.post(AUTH_ENDPOINTS.LOGIN, credentials),
    onSuccess: ({ accessToken, user, context }) => {
      queryClient.clear();
      useChatDockStore.getState().resetDock();
      setAuth(accessToken, user, context);
    },
  });
}
