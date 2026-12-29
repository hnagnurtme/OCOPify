import type { MessageEvent } from '@nestjs/common';
import { endWith, interval, map, merge, takeWhile, timer, type Observable } from 'rxjs';

import type { OrderStreamMessage } from './order-event.js';

/** Cloudflare drops a connection that stays silent for 100 seconds. */
export const KEEP_ALIVE_INTERVAL_MS = 25_000;

/**
 * What goes on the wire for one viewer: each signal as a `data:` event and a
 * `: ping` comment in between. Completes when the hub closes the stream or when
 * the access token expires, which also clears both timers.
 */
export function orderStreamEvents(
  messages$: Observable<OrderStreamMessage>,
  expiresAt: number,
): Observable<MessageEvent> {
  // `null` marks either end. Nested under `data` because Nest would read a bare
  // message's `type` as the SSE event name and send no data.
  return merge(
    messages$.pipe(
      map((message): MessageEvent => ({ data: message })),
      endWith(null),
    ),
    interval(KEEP_ALIVE_INTERVAL_MS).pipe(map((): MessageEvent => ({ comment: 'ping' }))),
    timer(new Date(expiresAt)).pipe(map(() => null)),
  ).pipe(takeWhile((event) => event !== null));
}
