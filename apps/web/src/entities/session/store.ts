import { create } from 'zustand';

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
  isAuthenticated: boolean;
  setAuth: (accessToken: string, user: PublicUser) => void;
  setUser: (user: PublicUser) => void;
  clearAuth: () => void;
}

export const useAuthStore = create<AuthState>((set, get) => ({
  status: 'initializing',
  accessToken: null,
  user: null,
  get isAuthenticated() {
    return get().status === 'authenticated';
  },
  setAuth: (accessToken, user) => {
    set({ status: 'authenticated', accessToken, user });
  },
  setUser: (user) => {
    set({ user });
  },
  clearAuth: () => {
    set({ status: 'anonymous', accessToken: null, user: null });
  },
}));
