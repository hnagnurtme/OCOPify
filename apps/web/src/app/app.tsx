import { BrowserRouter } from 'react-router-dom';

import { useAuthStore, useSessionSync } from '@/entities/session';
import { AiCopilotDrawer } from '@/features/ai-assistant';
import { useInitAuthSession } from '@/features/auth';
import { PageLoader } from '@/shared/ui';

import { ScrollRestoration } from './components/scroll-restoration';
import { AppProviders } from './providers';
import { AppRouter } from './router';

/**
 * Core app logic without router (for testing).
 */
export function AppCore() {
  useInitAuthSession();
  useSessionSync();

  const status = useAuthStore((state) => state.status);

  if (status === 'initializing') {
    return <PageLoader />;
  }

  return (
    <AppProviders>
      <ScrollRestoration />
      <AppRouter />
      <AiCopilotDrawer />
    </AppProviders>
  );
}

/**
 * Production app with BrowserRouter.
 */
export function App() {
  return (
    <BrowserRouter>
      <AppCore />
    </BrowserRouter>
  );
}
