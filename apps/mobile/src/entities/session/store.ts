import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';
import { create } from 'zustand';

import { ApiError, isRecord } from '@/services/api-client';
import { parseAuthUser, refreshAuthSession } from '@/services/auth';
import type { AuthSession, AuthUser } from '@/services/auth';

export const ACCESS_TOKEN_STORAGE_KEY = 'ocopify.access-token';
export const REFRESH_TOKEN_STORAGE_KEY = 'ocopify.refresh-token';
export const SESSION_USER_STORAGE_KEY = 'ocopify.session-user';

const SECURE_STORE_OPTIONS: SecureStore.SecureStoreOptions = {
  keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY,
};

interface WebStorage {
  getItem: (key: string) => string | null;
  setItem: (key: string, value: string) => void;
  removeItem: (key: string) => void;
}

interface Base64Global {
  atob?: (data: string) => string;
  localStorage?: WebStorage;
}

function getWebStorage(): WebStorage | undefined {
  return (globalThis as Base64Global).localStorage;
}

const BASE64_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';

async function readSecureItem(key: string): Promise<string | null> {
  try {
    if (Platform.OS === 'web') {
      return getWebStorage()?.getItem(key) ?? null;
    }
    return await SecureStore.getItemAsync(key, SECURE_STORE_OPTIONS);
  } catch {
    return null;
  }
}

async function writeSecureItem(key: string, value: string): Promise<void> {
  try {
    if (Platform.OS === 'web') {
      getWebStorage()?.setItem(key, value);
      return;
    }
    await SecureStore.setItemAsync(key, value, SECURE_STORE_OPTIONS);
  } catch {
    // Ignore storage write errors on unsupported environments
  }
}

async function removeSecureItem(key: string): Promise<void> {
  try {
    if (Platform.OS === 'web') {
      getWebStorage()?.removeItem(key);
      return;
    }
    await SecureStore.deleteItemAsync(key, SECURE_STORE_OPTIONS);
  } catch {
    // Ignore storage deletion errors on unsupported environments
  }
}

function decodeBase64UrlSegment(segment: string): string | null {
  const normalized = segment.replace(/-/g, '+').replace(/_/g, '/');
  const padded = normalized.padEnd(Math.ceil(normalized.length / 4) * 4, '=');

  const nativeAtob = (globalThis as Base64Global).atob;
  if (typeof nativeAtob === 'function') {
    try {
      return nativeAtob(padded);
    } catch {
      return null;
    }
  }

  let buffer = 0;
  let bitsCollected = 0;
  const bytes: number[] = [];

  for (const char of padded) {
    if (char === '=') {
      break;
    }
    const index = BASE64_ALPHABET.indexOf(char);
    if (index === -1) {
      return null;
    }
    buffer = (buffer << 6) | index;
    bitsCollected += 6;
    if (bitsCollected >= 8) {
      bitsCollected -= 8;
      bytes.push((buffer >> bitsCollected) & 0xff);
    }
  }

  try {
    return decodeURIComponent(
      bytes.map((byte) => `%${byte.toString(16).padStart(2, '0')}`).join(''),
    );
  } catch {
    return String.fromCharCode(...bytes);
  }
}

function isJwtExpired(token: string, skewSeconds = 30): boolean {
  const parts = token.split('.');
  const payloadSegment = parts[1];
  if (!payloadSegment) {
    return false;
  }

  const decoded = decodeBase64UrlSegment(payloadSegment);
  if (!decoded) {
    return false;
  }

  try {
    const parsed: unknown = JSON.parse(decoded);
    if (!isRecord(parsed)) {
      return false;
    }
    const exp = parsed['exp'];
    if (typeof exp !== 'number' || !Number.isFinite(exp)) {
      return false;
    }
    const nowSeconds = Math.floor(Date.now() / 1000);
    return exp <= nowSeconds + skewSeconds;
  } catch {
    return false;
  }
}

function parseStoredUser(rawJson: string | null): AuthUser | null {
  if (!rawJson) {
    return null;
  }
  try {
    const parsed: unknown = JSON.parse(rawJson);
    return parseAuthUser(parsed);
  } catch {
    return null;
  }
}

async function saveSessionToSecureStore(
  accessToken: string,
  user: AuthUser,
  refreshToken?: string | null,
): Promise<void> {
  const tasks: Promise<void>[] = [
    writeSecureItem(ACCESS_TOKEN_STORAGE_KEY, accessToken),
    writeSecureItem(SESSION_USER_STORAGE_KEY, JSON.stringify(user)),
  ];

  if (typeof refreshToken === 'string' && refreshToken.length > 0) {
    tasks.push(writeSecureItem(REFRESH_TOKEN_STORAGE_KEY, refreshToken));
  } else if (refreshToken === null) {
    tasks.push(removeSecureItem(REFRESH_TOKEN_STORAGE_KEY));
  }

  await Promise.all(tasks);
}

async function clearSessionFromSecureStore(): Promise<void> {
  await Promise.all([
    removeSecureItem(ACCESS_TOKEN_STORAGE_KEY),
    removeSecureItem(REFRESH_TOKEN_STORAGE_KEY),
    removeSecureItem(SESSION_USER_STORAGE_KEY),
  ]);
}

interface SessionState {
  accessToken: string | null;
  refreshToken: string | null;
  user: AuthUser | null;
  isHydrated: boolean;
  setAuth: (accessToken: string, user: AuthUser, refreshToken?: string | null) => void;
  persistAuthSession: (session: AuthSession) => Promise<void>;
  clearAuth: () => void;
  loadStoredSession: () => Promise<boolean>;
  checkAuth: () => Promise<boolean>;
}

let hydrationPromise: Promise<boolean> | null = null;
let sessionRevision = 0;

export const useSessionStore = create<SessionState>((set, get) => ({
  accessToken: null,
  refreshToken: null,
  user: null,
  isHydrated: false,
  setAuth: (accessToken, user, refreshToken) => {
    sessionRevision += 1;
    const nextRefreshToken = refreshToken === undefined ? get().refreshToken : refreshToken;
    set({
      accessToken,
      refreshToken: nextRefreshToken,
      user,
      isHydrated: true,
    });
    void saveSessionToSecureStore(accessToken, user, refreshToken);
  },
  persistAuthSession: async (session) => {
    sessionRevision += 1;
    const nextRefreshToken = session.refreshToken ?? get().refreshToken;
    set({
      accessToken: session.accessToken,
      refreshToken: nextRefreshToken,
      user: session.user,
      isHydrated: true,
    });
    await saveSessionToSecureStore(session.accessToken, session.user, session.refreshToken);
  },
  clearAuth: () => {
    sessionRevision += 1;
    set({
      accessToken: null,
      refreshToken: null,
      user: null,
      isHydrated: true,
    });
    void clearSessionFromSecureStore();
  },
  loadStoredSession: async () => {
    if (get().isHydrated) return Boolean(get().accessToken);
    if (hydrationPromise) {
      return hydrationPromise;
    }

    const revisionAtStart = sessionRevision;
    const wasSessionChanged = () => revisionAtStart !== sessionRevision;
    const currentSessionResult = () => Boolean(get().accessToken);
    hydrationPromise = (async () => {
      try {
        const [storedAccessToken, storedRefreshToken, storedUserRaw] = await Promise.all([
          readSecureItem(ACCESS_TOKEN_STORAGE_KEY),
          readSecureItem(REFRESH_TOKEN_STORAGE_KEY),
          readSecureItem(SESSION_USER_STORAGE_KEY),
        ]);

        const storedUser = parseStoredUser(storedUserRaw);
        if (wasSessionChanged()) return currentSessionResult();

        // 1. Access token & user still valid -> restore immediately without forcing re-login
        if (storedAccessToken && storedUser && !isJwtExpired(storedAccessToken)) {
          set({
            accessToken: storedAccessToken,
            refreshToken: storedRefreshToken,
            user: storedUser,
            isHydrated: true,
          });
          return true;
        }

        // 2. Access token expired or missing, but we have refreshToken -> refresh session
        if (storedRefreshToken) {
          try {
            const refreshed = await refreshAuthSession(storedRefreshToken);
            if (wasSessionChanged()) return currentSessionResult();
            const nextRefreshToken = refreshed.refreshToken ?? storedRefreshToken;
            set({
              accessToken: refreshed.accessToken,
              refreshToken: nextRefreshToken,
              user: refreshed.user,
              isHydrated: true,
            });
            await saveSessionToSecureStore(refreshed.accessToken, refreshed.user, nextRefreshToken);
            return true;
          } catch (error: unknown) {
            if (wasSessionChanged()) return currentSessionResult();
            const isAuthRejected =
              error instanceof ApiError && (error.status === 401 || error.status === 403);
            if (!isAuthRejected && storedAccessToken && storedUser) {
              // Keep stored session when offline/transient network error so user isn't kicked out
              set({
                accessToken: storedAccessToken,
                refreshToken: storedRefreshToken,
                user: storedUser,
                isHydrated: true,
              });
              return true;
            }
            await clearSessionFromSecureStore();
            set({
              accessToken: null,
              refreshToken: null,
              user: null,
              isHydrated: true,
            });
            return false;
          }
        }

        // 3. No refresh token, but non-expired access token exists
        if (storedAccessToken && storedUser) {
          set({
            accessToken: storedAccessToken,
            refreshToken: null,
            user: storedUser,
            isHydrated: true,
          });
          return true;
        }

        set({
          accessToken: null,
          refreshToken: null,
          user: null,
          isHydrated: true,
        });
        return false;
      } finally {
        hydrationPromise = null;
      }
    })();

    return hydrationPromise;
  },
  checkAuth: async () => get().loadStoredSession(),
}));
