import { Redirect } from 'expo-router';

import { useSessionStore } from '@/entities/session/store';
import { getSessionHome } from '@/navigation/session-routing';

export default function IndexScreen() {
  const { accessToken, user, isHydrated } = useSessionStore();
  if (!isHydrated) return null;
  return <Redirect href={getSessionHome(accessToken, user?.role)} />;
}
