import React from 'react';
import { AppProviders } from './providers';
import { AppRouter } from './router';

export function App(): React.JSX.Element {
  return (
    <AppProviders>
      <AppRouter />
    </AppProviders>
  );
}
