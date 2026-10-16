/**
 * Cross-tab session synchronization via BroadcastChannel.
 *
 * When one tab logs out or refreshes, other tabs are notified to update their state.
 */

import { useEffect } from 'react';

import type { SessionContext } from '@repo/shared-types';

import { useAuthStore, type PublicUser } from './store';

/*
 * `context` travels with the message. Without it, a second tab that hears
 * `refreshed` rebuilds its ability from a null context and the gian hàng menu
 * disappears in that tab alone — the kind of bug nobody reproduces on purpose.
 */
type SessionMessage =
  | { type: 'logout' }
  | {
      type: 'refreshed';
      accessToken: string;
      user: PublicUser;
      context: SessionContext;
    };

const CHANNEL_NAME = 'ocopify_session';

export function useSessionSync(): void {
  useEffect(() => {
    // BroadcastChannel not available in all browsers
    if (typeof BroadcastChannel === 'undefined') {
      return;
    }

    const channel = new BroadcastChannel(CHANNEL_NAME);

    channel.onmessage = (event: MessageEvent<SessionMessage>) => {
      const message = event.data;

      switch (message.type) {
        case 'logout':
          useAuthStore.getState().clearAuth();
          break;

        case 'refreshed':
          useAuthStore.getState().setAuth(message.accessToken, message.user, message.context);
          break;
      }
    };

    return () => {
      channel.close();
    };
  }, []);
}

/**
 * Broadcast logout to other tabs.
 */
export function broadcastLogout(): void {
  if (typeof BroadcastChannel === 'undefined') return;

  const channel = new BroadcastChannel(CHANNEL_NAME);
  channel.postMessage({ type: 'logout' } satisfies SessionMessage);
  channel.close();
}

/**
 * Broadcast session refresh to other tabs.
 */
export function broadcastRefreshed(
  accessToken: string,
  user: PublicUser,
  context: SessionContext,
): void {
  if (typeof BroadcastChannel === 'undefined') return;

  const channel = new BroadcastChannel(CHANNEL_NAME);
  channel.postMessage({
    type: 'refreshed',
    accessToken,
    user,
    context,
  } satisfies SessionMessage);
  channel.close();
}
