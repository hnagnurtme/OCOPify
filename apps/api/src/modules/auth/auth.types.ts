import type { SessionContext, UserRole } from '@repo/shared-types';

/**
 * The user as the outside world may see them. Built explicitly rather than by
 * deleting fields from the row: a whitelist keeps a column added next year from
 * leaking by default (docs/rules/06-api-design.md C6).
 */
export interface PublicUser {
  id: string;
  email: string;
  fullName: string;
  role: UserRole;
  vendorId: string | undefined;
  avatarUrl?: string | null | undefined;
  /** True when the account has an Argon2id password; false for OAuth-only accounts. */
  hasPassword: boolean;
}

export interface RegisteredUser {
  id: string;
  email: string;
  fullName: string;
}

export interface AuthBody {
  accessToken: string;
  user: PublicUser;
  /**
   * Vendor membership the caller is acting under, so the SPA can build the same
   * CASL ability the API enforces. Computed by `resolveUserContext` — the very
   * function `JwtAuthGuard` calls — so the two never disagree.
   */
  context: SessionContext;
  /** Present for mobile clients only; web receives it as an httpOnly cookie. */
  refreshToken?: string;
  /** Present for web clients only; mirrors the readable CSRF cookie. */
  csrfToken?: string;
}

/**
 * `/auth/me`. `PublicUser` plus the membership context, so a page reloaded at a
 * protected route rebuilds the same ability without a second request.
 */
export interface MeBody extends PublicUser {
  context: SessionContext;
}

export interface RegisterResponse {
  email: string;
  message: string;
  expiresInSeconds: number;
}

export interface ResendOtpResponse {
  email: string;
  message: string;
  cooldownSeconds: number;
}

export interface VerifyEmailResponse {
  user: PublicUser;
  message: string;
}

export interface ForgotPasswordResponse {
  message: string;
  expiresInSeconds: number;
}
export interface ResetPasswordResponse {
  message: string;
}
export interface ChangePasswordResponse {
  message: string;
}

export interface RequestSetPasswordOtpResponse {
  email: string;
  message: string;
  expiresInSeconds: number;
  cooldownSeconds: number;
}

export interface OAuthExchangeBody extends AuthBody {
  /** Sanitized relative path to navigate to after completing OAuth login, or null. */
  redirectTo: string | null;
}

export interface OAuthRedirectTarget {
  url: string;
  statusCode: number;
}

export type GoogleResolutionOutcome =
  'existing_link' | 'auto_linked' | 'claimed_unverified' | 'created';

export interface GoogleResolutionResult {
  user: PublicUser;
  outcome: GoogleResolutionOutcome;
}

export interface CookieInstruction {
  name: string;
  value: string;
  maxAgeMs: number;
  httpOnly: boolean;
  path: string;
}

/**
 * A handler result that also needs `Set-Cookie` headers.
 *
 * The controller returns one of these and `AuthCookieInterceptor` applies it,
 * which is how the auth routes set cookies without any controller touching
 * `Response` (docs/rules/02-backend-nestjs.md B2).
 */
export class AuthResult<T> {
  constructor(
    readonly body: T,
    readonly cookies: CookieInstruction[] = [],
    readonly clearCookies: string[] = [],
  ) {}
}
