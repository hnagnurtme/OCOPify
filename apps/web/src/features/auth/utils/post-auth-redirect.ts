import type { PlatformDesk, SessionContext } from '@repo/shared-types';

import { env } from '@/config/env';
import type { SessionUser } from '@/lib/http/session-user';

/** Where each platform desk starts (plan/10 Q46). */
const DESK_HOME: Record<PlatformDesk, string> = {
  COMPLIANCE: '/compliance',
  FINANCE: '/finance',
  DISPUTE: '/disputes',
};

/**
 * Only a relative path inside this SPA may be followed after authentication.
 * Protocol-relative URLs (`//evil.test`) and full origins are rejected.
 */
export function safeNextPath(raw: string | null | undefined): string | undefined {
  if (raw === null || raw === undefined || raw === '') return undefined;
  if (!raw.startsWith('/') || raw.startsWith('//')) return undefined;
  return raw;
}

export function resolvePostAuthDestination(params: {
  user?: Pick<SessionUser, 'role'> | undefined;
  context?: Pick<SessionContext, 'activeVendorId' | 'platformDesk'> | null | undefined;
  next?: string | null | undefined;
}): string {
  const safeNext = safeNextPath(params.next);
  if (safeNext !== undefined) return safeNext;

  if (params.user?.role === 'PLATFORM_ADMIN') {
    const desk = params.context?.platformDesk ?? null;
    return desk === null ? '/admin' : DESK_HOME[desk];
  }

  const activeVendorId = params.context?.activeVendorId;
  if (activeVendorId !== null && activeVendorId !== undefined) {
    return '/vendor';
  }

  return '/';
}

export function buildGoogleOAuthStartUrl(redirectTo?: string | null): string {
  const baseUrl = env.VITE_API_URL.replace(/\/$/, '');
  const url = new URL(`${baseUrl}/api/v1/auth/oauth/google`);
  const safeNext = safeNextPath(redirectTo);
  if (safeNext !== undefined) {
    url.searchParams.set('redirectTo', safeNext);
  }
  return url.toString();
}
