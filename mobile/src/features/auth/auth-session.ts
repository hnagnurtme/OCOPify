import { useSessionStore } from '@/entities/session/store';
import type { AuthSession } from '@/services/auth';

export async function activateAuthSession(session: AuthSession): Promise<void> {
  await useSessionStore.getState().persistAuthSession(session);
}

export async function loadStoredSession(): Promise<boolean> {
  return useSessionStore.getState().loadStoredSession();
}

export async function checkAuth(): Promise<boolean> {
  return useSessionStore.getState().checkAuth();
}
