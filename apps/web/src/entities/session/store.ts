import { create } from 'zustand';

import type { SessionContext, UserContext } from '@repo/shared-types';

export interface PublicUser {
  id: string;
  email: string;
  fullName: string;
  role: 'PLATFORM_ADMIN' | 'VENDOR_ADMIN' | 'VENDOR_STAFF' | 'CUSTOMER';
  vendorId?: string | null;
}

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

export const useAuthStore = create<AuthState>((set, get) => ({
  status: 'initializing',
  accessToken: null,
  user: null,
  sessionContext: null,
  get isAuthenticated() {
    return get().status === 'authenticated';
  },
  setAuth: (accessToken, user, sessionContext = null) => {
    set({ status: 'authenticated', accessToken, user, sessionContext });
  },
  setUser: (user) => {
    set({ user });
  },
  clearAuth: () => {
    set({ status: 'anonymous', accessToken: null, user: null, sessionContext: null });
  },
}));

export function selectUserContext(state: AuthState): UserContext | null {
  if (!state.user) return null;

  return {
    id: state.user.id,
    role: state.user.role,
    vendorId: state.user.vendorId ?? undefined,
    isCustomer: state.user.role === 'CUSTOMER',
    activeVendorId: state.sessionContext?.activeVendorId ?? undefined,
    activeVendorRole: state.sessionContext?.activeVendorRole ?? undefined,
    memberships: state.sessionContext?.memberships ?? [],
  };
}
