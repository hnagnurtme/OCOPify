import { QueryClient, QueryClientProvider, useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef, useState, type ReactNode } from 'react';

import { AbilityProvider, useAuthStore } from '@/entities/session';
import { useChatDockStore } from '@/features/chat';
import { ToastProvider } from '@/shared/ui';

import { ErrorBoundary } from './components/error-boundary';
import { RealtimeSync } from './realtime/realtime-sync';

const STALE_MINUTES = 60;
const SECONDS_PER_MINUTE = 60;
const MS_PER_SECOND = 1000;
const STALE_TIME_MS = STALE_MINUTES * SECONDS_PER_MINUTE * MS_PER_SECOND;

/**
 * Automatically purges QueryClient cache and resets chat dock
 * whenever the authenticated user switches or logs out,
 * preventing cross-account state pollution without needing F5.
 */
function SessionQueryCacheSync({ children }: { children?: ReactNode }) {
  const queryClient = useQueryClient();
  const userId = useAuthStore((s) => s.user?.id);
  const status = useAuthStore((s) => s.status);
  const prevUserIdRef = useRef<string | undefined>(userId);
  const prevStatusRef = useRef<string>(status);

  useEffect(() => {
    const isUserChanged = prevUserIdRef.current !== userId;
    const isStatusChanged = prevStatusRef.current !== status;

    if (isUserChanged || isStatusChanged) {
      prevUserIdRef.current = userId;
      prevStatusRef.current = status;

      queryClient.clear();
      useChatDockStore.getState().resetDock();
    }
  }, [userId, status, queryClient]);

  return children ?? null;
}

export function AppProviders({ children }: { children?: ReactNode }) {
  const [queryClient] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            staleTime: STALE_TIME_MS,
            retry: 1,
            refetchOnWindowFocus: false,
          },
        },
      }),
  );

  return (
    <ErrorBoundary>
      <QueryClientProvider client={queryClient}>
        <SessionQueryCacheSync>
          <RealtimeSync />
          <ToastProvider>
            <AbilityProvider>{children}</AbilityProvider>
          </ToastProvider>
        </SessionQueryCacheSync>
      </QueryClientProvider>
    </ErrorBoundary>
  );
}
