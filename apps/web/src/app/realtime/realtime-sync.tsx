import { useQueryClient, type QueryKey } from '@tanstack/react-query';
import { useEffect } from 'react';

import { useAuthStore } from '@/entities/session';
import {
  MY_ORDERS_QUERY_KEY,
  ORDER_DETAIL_QUERY_KEY,
  ORDER_STATEMENT_QUERY_KEY,
} from '@/features/checkout';
import { disputeKeys } from '@/features/disputes';
import { LOGISTICS_SHIPMENTS_QUERY_KEY } from '@/features/logistics';
import {
  USER_NOTIFICATIONS_QUERY_KEY,
  USER_NOTIFICATIONS_UNREAD_COUNT_QUERY_KEY,
  USER_ORDERS_QUERY_KEY,
} from '@/features/profile';
import { vendorOrdersKeys } from '@/features/vendor-orders';
import { connectOrderStream } from '@/lib/realtime';

/** Signals arriving within this window are answered by one refetch. */
const DEBOUNCE_MS = 300;
/** A steady stream of signals cannot postpone that refetch longer than this. */
const MAX_WAIT_MS = 1000;

/** Everything that can show an order's state. Only mounted queries refetch. */
const ORDER_QUERY_KEYS: readonly QueryKey[] = [
  USER_ORDERS_QUERY_KEY,
  MY_ORDERS_QUERY_KEY,
  ORDER_DETAIL_QUERY_KEY,
  ORDER_STATEMENT_QUERY_KEY,
  USER_NOTIFICATIONS_QUERY_KEY,
  USER_NOTIFICATIONS_UNREAD_COUNT_QUERY_KEY,
  vendorOrdersKeys.all,
  vendorOrdersKeys.stats,
  disputeKeys.all,
  LOGISTICS_SHIPMENTS_QUERY_KEY,
];

/**
 * Holds the tab's order stream while somebody is signed in and turns its
 * signals into query invalidations.
 */
export function RealtimeSync() {
  const queryClient = useQueryClient();
  const userId = useAuthStore((s) => (s.status === 'authenticated' ? s.user?.id : undefined));
  // The API binds a stream to the shop of the token that opened it.
  const vendorId = useAuthStore((s) => s.sessionContext?.activeVendorId);

  useEffect(() => {
    if (userId === undefined) return;

    let timer: ReturnType<typeof setTimeout> | undefined;
    let deadline: number | undefined;

    const invalidate = (): void => {
      deadline = undefined;
      for (const queryKey of ORDER_QUERY_KEYS) {
        void queryClient.invalidateQueries({ queryKey });
      }
    };
    const disconnect = connectOrderStream(() => {
      deadline ??= Date.now() + MAX_WAIT_MS;
      clearTimeout(timer);
      timer = setTimeout(invalidate, Math.min(DEBOUNCE_MS, deadline - Date.now()));
    });

    return () => {
      disconnect();
      clearTimeout(timer);
    };
  }, [userId, vendorId, queryClient]);

  return null;
}
