import { create } from 'zustand';

export interface PublicUser {
  id: string;
  email: string;
  fullName: string;
  role: 'PLATFORM_ADMIN' | 'VENDOR_ADMIN' | 'VENDOR_STAFF' | 'CUSTOMER';
  vendorId?: string | null;
}

interface AuthState {
  accessToken: string | null;
  user: PublicUser | null;
  isAuthenticated: boolean;
  setAuth: (accessToken: string, user: PublicUser) => void;
  setUser: (user: PublicUser) => void;
  clearAuth: () => void;
}

export const useAuthStore = create<AuthState>((set) => ({
  accessToken: null,
  user: null,
  isAuthenticated: false,
  setAuth: (accessToken, user) => {
    set({ accessToken, user, isAuthenticated: true });
  },
  setUser: (user) => {
    set({ user });
  },
  clearAuth: () => {
    set({ accessToken: null, user: null, isAuthenticated: false });
  },
}));
