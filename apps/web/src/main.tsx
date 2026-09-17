import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';

import '@/lib/i18n';

import '@/app/styles/globals.css';

import { App } from '@/app/app';
import { useAuthStore } from '@/entities/session/store';
import { setTokenProvider, setUnauthorizedHandler } from '@/lib/http/client';

setTokenProvider(() => useAuthStore.getState().accessToken);
setUnauthorizedHandler(() => {
  useAuthStore.getState().clearAuth();
});

const container = document.getElementById('root');
if (!container) throw new Error('Root element not found');

createRoot(container).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
