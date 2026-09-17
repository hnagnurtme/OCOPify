import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useState, type ComponentProps } from 'react';
import { BrowserRouter } from 'react-router-dom';

import { ToastProvider } from '@/shared/ui';

import { ErrorBoundary } from './components/error-boundary';

const STALE_MINUTES = 60;
const SECONDS_PER_MINUTE = 60;
const MS_PER_SECOND = 1000;
const STALE_TIME_MS = STALE_MINUTES * SECONDS_PER_MINUTE * MS_PER_SECOND;

export function AppProviders({
  children,
}: {
  children?: ComponentProps<typeof BrowserRouter>['children'];
}) {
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
        <ToastProvider>
          <BrowserRouter>{children}</BrowserRouter>
        </ToastProvider>
      </QueryClientProvider>
    </ErrorBoundary>
  );
}
