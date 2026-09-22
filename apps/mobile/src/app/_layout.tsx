import { Slot } from 'expo-router';

import { AppProviders } from '@/shared/providers';

export default function RootLayout() {
  return (
    <AppProviders>
      <Slot />
    </AppProviders>
  );
}
