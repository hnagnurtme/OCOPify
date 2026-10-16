/**
 * Refresh session management with single-flight and cross-tab coordination.
 *
 * Single-flight: Multiple concurrent calls to refreshSession() share one network request.
 * Cross-tab lock: Uses navigator.locks to prevent multiple tabs from refreshing simultaneously,
 * avoiding TOKEN_REUSE_DETECTED from backend.
 */

import type { SessionContext } from '@repo/shared-types';

import { env } from '@/config/env';

import type { SessionUser } from './session-user';

/**
 * The session as `/auth/refresh` returns it. Typed, not `unknown`: the handler
 * writes this straight into the store, and an `as never` there is what let
 * `context` go missing for as long as it did.
 */
export interface RefreshedSession {
  accessToken: string;
  user: SessionUser;
  context: SessionContext;
  csrfToken?: string;
}

export type RefreshOutcome =
  | ({ kind: 'refreshed' } & RefreshedSession)
  | { kind: 'unauthenticated' } // 401 UNAUTHENTICATED: not logged in / expired
  | { kind: 'reuse-detected' } // 401 TOKEN_REUSE_DETECTED: family revoked
  | { kind: 'unavailable' }; // 429 / 5xx / network error

type RefreshHandler = (outcome: RefreshOutcome) => void;

let refreshHandler: RefreshHandler | null = null;
let inFlight: Promise<RefreshOutcome> | null = null;

const REFRESH_LOCK_NAME = 'ocopify-refresh';
const REFRESH_ENDPOINT = `${env.VITE_API_URL.replace(/\/$/, '')}/api/v1/auth/refresh`;

/**
 * Get CSRF token from cookie.
 */
function getCsrfToken(): string | null {
  const regex = /(?:^|;\s*)csrf_token=([^;]+)/;
  const match = regex.exec(document.cookie);
  return match?.[1] ?? null;
}

/**
 * Refresh session. Multiple concurrent calls share one promise (single-flight).
 * Uses navigator.locks to coordinate across tabs.
 */
export async function refreshSession(): Promise<RefreshOutcome> {
  // Single-flight: return existing promise if already in progress
  if (inFlight) {
    return inFlight;
  }

  // Create new refresh promise
  inFlight = executeRefresh();

  try {
    const outcome = await inFlight;
    refreshHandler?.(outcome);
    return outcome;
  } finally {
    inFlight = null;
  }
}

async function executeRefresh(): Promise<RefreshOutcome> {
  // Use navigator.locks if available for cross-tab coordination
  const nav =
    typeof navigator !== 'undefined' ? (navigator as unknown as Record<string, unknown>) : null;
  if (nav?.['locks']) {
    return (nav['locks'] as LockManager).request(REFRESH_LOCK_NAME, async () => {
      return performRefresh();
    });
  }

  // Fallback: no cross-tab lock (accept risk of concurrent refresh)
  return performRefresh();
}

async function performRefresh(): Promise<RefreshOutcome> {
  const csrfToken = getCsrfToken();

  try {
    const response = await fetch(REFRESH_ENDPOINT, {
      method: 'POST',
      credentials: 'include',
      headers: {
        'Content-Type': 'application/json',
        ...(csrfToken && { 'x-csrf-token': csrfToken }),
      },
    });

    if (response.ok) {
      const body = (await response.json()) as { data: RefreshedSession };
      const result: RefreshOutcome = {
        kind: 'refreshed',
        accessToken: body.data.accessToken,
        user: body.data.user,
        context: body.data.context,
      };
      if (body.data.csrfToken) {
        result.csrfToken = body.data.csrfToken;
      }
      return result;
    }

    // Handle error responses
    if (response.status === 401) {
      const problem = (await response.json().catch(() => ({}))) as { code?: string };
      if (problem.code === 'TOKEN_REUSE_DETECTED') {
        return { kind: 'reuse-detected' };
      }
      return { kind: 'unauthenticated' };
    }

    // 429, 5xx, or other errors
    return { kind: 'unavailable' };
  } catch {
    // Network error
    return { kind: 'unavailable' };
  }
}

/**
 * Register handler to be called after each refresh.
 * Called once per actual refresh (not per concurrent caller).
 */
export function setRefreshHandler(handler: RefreshHandler): void {
  refreshHandler = handler;
}

/**
 * Reset for tests only.
 */
export function resetRefreshForTests(): void {
  refreshHandler = null;
  inFlight = null;
}
