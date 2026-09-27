import type { components, operations } from '@repo/api-contract';

export type LoginDto = components['schemas']['LoginDto'];
export type AuthResponse = operations['AuthController_login_v1']['responses'][200] extends {
  content?: { 'application/json': { data: infer D } };
}
  ? D
  : never;

export interface LoginFormValues {
  email: string;
  password: string;
  rememberMe: boolean;
}
