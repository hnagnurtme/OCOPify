import type { ApiRequestBody, ApiResponseData } from '@/lib/http/types';

import type { AUTH_ENDPOINTS } from './endpoints';

export type LoginDto = ApiRequestBody<typeof AUTH_ENDPOINTS.LOGIN>;
export type AuthResponse = ApiResponseData<typeof AUTH_ENDPOINTS.LOGIN>;

export interface LoginFormValues {
  email: string;
  password: string;
  rememberMe: boolean;
}
