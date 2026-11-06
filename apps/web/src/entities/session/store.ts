import { create } from 'zustand';

import type { SessionContext, UserContext } from '@repo/shared-types';

import type { SessionUser } from '@/lib/http/session-user';

/**
 * One shape for the signed-in user, defined in `lib/http` because `refresh.ts`
 * needs it too and `lib` may not import `entities`.
 */
export type PublicUser = SessionUser;

export type SessionStatus = 'initializing' | 'authenticated' | 'anonymous';

interface AuthState {
  status: SessionStatus;
  accessToken: string | null;
  user: PublicUser | null;
  sessionContext: SessionContext | null;
  isAuthenticated: boolean;
  setAuth: (accessToken: string, user: PublicUser, sessionContext?: SessionContext | null) => void;
  setUser: (user: PublicUser) => void;
  clearAuth: () => void;
}

export const useAuthStore = create<AuthState>((set) => ({
  status: 'initializing',
  accessToken: null,
  user: null,
  sessionContext: null,
  isAuthenticated: false,
  setAuth: (accessToken, user, sessionContext = null) => {
    set({
      status: 'authenticated',
      accessToken,
      user,
      sessionContext,
      isAuthenticated: true,
    });
  },
  setUser: (user) => {
    set({ user });
  },
  clearAuth: () => {
    set({
      status: 'anonymous',
      accessToken: null,
      user: null,
      sessionContext: null,
      isAuthenticated: false,
    });
  },
}));

/**
 * The slice `selectUserContext` needs. Narrower than `AuthState` on purpose:
 * the provider holds these two fields and nothing else, so it can call this
 * without a cast.
 */
export interface SessionSlice {
  user: PublicUser | null;
  sessionContext: SessionContext | null;
}

export function selectUserContext(state: SessionSlice): UserContext | null {
  if (!state.user) return null;

  return {
    id: state.user.id,
    role: state.user.role,
    vendorId: state.user.vendorId ?? undefined,
    isCustomer: state.user.role === 'CUSTOMER',
    activeVendorId: state.sessionContext?.activeVendorId ?? undefined,
    activeVendorRole: state.sessionContext?.activeVendorRole ?? undefined,
    memberships: state.sessionContext?.memberships ?? [],
    platformDesk: state.sessionContext?.platformDesk ?? undefined,
  };
}

/**
 * Whether the session is bound to one gian hàng — the same question
 * `RouteGuard` asks before it lets anyone into `/vendor`. Neither the role
 * column nor `user.vendorId` answers it: an approved applicant keeps
 * `CUSTOMER` until their next login, and a `VENDOR_ADMIN` row with no ACTIVE
 * membership is bounced from `/vendor` straight back to `/`.
 */
export function selectHasActiveVendor(state: SessionSlice): boolean {
  return state.sessionContext?.activeVendorId != null;
}
