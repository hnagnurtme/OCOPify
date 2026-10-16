import { useEffect } from 'react';

import { useAuthStore } from '@/entities/session';
import { refreshSession } from '@/lib/http/refresh';

/**
 * Initialize auth session on app mount by attempting to refresh from httpOnly cookie.
 * Only runs once when status is 'initializing'.
 * Does not show toast errors - silent rehydration.
 *
 * A signed-out visitor gets `401 /api/v1/auth/refresh` in the console on every
 * first load, and that is the correct answer rather than a bug: the refresh
 * token lives in an httpOnly cookie, so asking the server is the only way to
 * find out whether a session exists. After a real login the same call returns
 * 200, which is what a reload relies on.
 */
export function useInitAuthSession(): void {
  const status = useAuthStore((state) => state.status);

  useEffect(() => {
    if (status === 'initializing') {
      // refreshHandler will update store, no need to handle result here
      void refreshSession();
    }
  }, [status]);
}
