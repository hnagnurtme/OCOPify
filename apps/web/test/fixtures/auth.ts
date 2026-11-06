import type { SessionContext } from '@repo/shared-types';

import type { SessionUser } from '@/lib/http/session-user';

export type PublicUser = SessionUser;

export interface AuthBody {
  accessToken: string;
  user: PublicUser;
  context: SessionContext;
  csrfToken?: string;
  refreshToken?: string;
}

/** A customer with no gian hàng: the shape most tests should see. */
export function makeSessionContext(overrides?: Partial<SessionContext>): SessionContext {
  return {
    activeVendorId: null,
    activeVendorRole: null,
    memberships: [],
    ...overrides,
    platformDesk: overrides?.platformDesk ?? null,
  };
}

/** An owner of one gian hàng, for the tests that exercise vendor abilities. */
export function makeVendorContext(vendorId = 'vendor-a'): SessionContext {
  return {
    activeVendorId: vendorId,
    activeVendorRole: 'OWNER',
    memberships: [{ vendorId, role: 'OWNER', status: 'ACTIVE' }],
    platformDesk: null,
  };
}

export function makeUser(overrides?: Partial<PublicUser>): PublicUser {
  return {
    id: 'user-123',
    email: 'test@example.com',
    fullName: 'Test User',
    role: 'CUSTOMER',
    vendorId: null,
    ...overrides,
  };
}

export function makeRefreshResponse(overrides?: Partial<AuthBody>): { data: AuthBody } {
  return {
    data: {
      accessToken: 'mock-access-token',
      user: makeUser(),
      context: makeSessionContext(),
      csrfToken: 'mock-csrf-token',
      ...overrides,
    },
  };
}

export function problem(
  status: number,
  code: string,
  detail?: string,
): {
  status: number;
  title: string;
  code: string;
  detail: string;
  traceId: string;
} {
  return {
    status,
    title: code
      .split('_')
      .map((w) => w.charAt(0) + w.slice(1).toLowerCase())
      .join(' '),
    code,
    detail: detail ?? `Error: ${code}`,
    traceId: 'trace-123',
  };
}
