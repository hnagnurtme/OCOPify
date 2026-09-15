import { useAuthStore, type PublicUser } from '@/entities/session/store';
import { useMutation } from '@tanstack/react-query';
import type { LoginDto } from '../types';
import { apiClient } from '@/lib/http/client';

interface AuthResponse {
  accessToken: string;
  user: PublicUser;
}

export function useLogin() {
  const setAuth = useAuthStore((state) => state.setAuth);

  return useMutation({
    mutationFn: async (credentials: LoginDto) => {
      return apiClient<AuthResponse>('/api/v1/auth/login', {
        method: 'POST',
        body: JSON.stringify(credentials),
      });
    },
    onSuccess: (data) => {
      setAuth(data.accessToken, data.user);
    },
  });
}
