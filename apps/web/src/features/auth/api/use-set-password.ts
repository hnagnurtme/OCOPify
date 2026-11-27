import { useMutation, useQueryClient, type UseMutationResult } from '@tanstack/react-query';

import { useAuthStore } from '@/entities/session';
import { AUTH_ENDPOINTS } from '@/features/auth/endpoints';
import type {
  RequestSetPasswordOtpResponse,
  SetPasswordDto,
  SetPasswordResponse,
} from '@/features/auth/types';
import { apiClient, type ApiError } from '@/lib/http/client';

export function useRequestSetPasswordOtp(): UseMutationResult<
  RequestSetPasswordOtpResponse,
  ApiError,
  undefined
> {
  return useMutation<RequestSetPasswordOtpResponse, ApiError, undefined>({
    mutationFn: () => apiClient.post(AUTH_ENDPOINTS.SET_PASSWORD_REQUEST_OTP),
  });
}

export function useSetPassword(): UseMutationResult<SetPasswordResponse, ApiError, SetPasswordDto> {
  const setAuth = useAuthStore((state) => state.setAuth);
  const queryClient = useQueryClient();

  return useMutation<SetPasswordResponse, ApiError, SetPasswordDto>({
    mutationFn: (payload: SetPasswordDto) => apiClient.post(AUTH_ENDPOINTS.SET_PASSWORD, payload),
    onSuccess: ({ accessToken, user, context }) => {
      setAuth(accessToken, user, context);
      void queryClient.invalidateQueries({ queryKey: ['user-profile'] });
    },
  });
}
