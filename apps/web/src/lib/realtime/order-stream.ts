import type { paths } from '@repo/api-contract';

import { openStream } from '@/lib/http/client';
import { refreshSession } from '@/lib/http/refresh';

import { createSseParser } from './sse-parser';
import { useRealtimeStatusStore } from './status';

const ENDPOINT = '/api/v1/realtime/orders' satisfies keyof paths;

const BACKOFF_BASE_MS = 1000;
const BACKOFF_MAX_MS = 30_000;
/** Up to this share of the delay is added on top, so tabs do not return together. */
const JITTER_RATIO = 0.5;
/**
 * A stream has to live this long before the backoff starts over. The API keeps
 * five streams per account, so with more tabs every connect evicts another one,
 * and resetting at once would make them chase each other.
 */
const STABLE_AFTER_MS = 60_000;
/** The API pings every 25 s. Silence this long means the connection is dead. */
const SILENCE_LIMIT_MS = 60_000;
/** Retry period while the API has no stream: switched off, or not released yet. */
const UNAVAILABLE_RETRY_MS = 5 * 60_000;
const HIDDEN_LIMIT_MS = 5 * 60_000;

/** The API sends signals only, so which one it was does not matter to a caller. */
function isOrderSignal(data: string): boolean {
  try {
    const message: unknown = JSON.parse(data);
    if (typeof message !== 'object' || message === null || !('type' in message)) return false;
    return message.type === 'order.changed' || message.type === 'resync';
  } catch {
    return false;
  }
}

function retryAfterMs(response: Response): number {
  const seconds = Number(response.headers.get('Retry-After'));
  return Number.isFinite(seconds) && seconds > 0 ? seconds * 1000 : 0;
}

function isEventStream(response: Response): boolean {
  return response.headers.get('Content-Type')?.startsWith('text/event-stream') === true;
}

function withJitter(delayMs: number): number {
  return delayMs + Math.random() * delayMs * JITTER_RATIO;
}

/**
 * Keeps one order stream open for the signed-in session, reconnecting as needed.
 * `onStale` fires for every signal, and once after a reconnect because signals
 * sent in between are lost. Returns the function that closes it for good.
 */
export function connectOrderStream(onStale: () => void): () => void {
  let stopped = false;
  let suspended = false;
  let attempt: AbortController | undefined;
  let retryTimer: ReturnType<typeof setTimeout> | undefined;
  let silenceTimer: ReturnType<typeof setTimeout> | undefined;
  let hiddenTimer: ReturnType<typeof setTimeout> | undefined;
  let failures = 0;
  let missedSignals = false;
  let justRefreshed = false;

  function close(): void {
    attempt?.abort();
    clearTimeout(retryTimer);
    clearTimeout(silenceTimer);
    missedSignals = true;
    useRealtimeStatusStore.setState({ isLive: false });
  }

  function reconnectIn(delayMs: number): void {
    close();
    if (!stopped && !suspended) retryTimer = setTimeout(() => void run(), delayMs);
  }

  function nextBackoff(): number {
    const delay = Math.min(BACKOFF_BASE_MS * 2 ** failures, BACKOFF_MAX_MS);
    failures += 1;
    return withJitter(delay);
  }

  function stop(): void {
    stopped = true;
    close();
    clearTimeout(hiddenTimer);
    document.removeEventListener('visibilitychange', onVisibilityChange);
    window.removeEventListener('online', onOnline);
  }

  async function reauthenticate(isAborted: () => boolean): Promise<void> {
    // A token that is refused right after a refresh must not spin.
    if (justRefreshed) {
      justRefreshed = false;
      reconnectIn(nextBackoff());
      return;
    }

    const outcome = await refreshSession();
    if (isAborted()) return;

    if (outcome.kind === 'refreshed') {
      justRefreshed = true;
      reconnectIn(0);
    } else if (outcome.kind === 'unavailable') {
      reconnectIn(nextBackoff());
    } else {
      stop();
    }
  }

  async function run(): Promise<void> {
    const controller = new AbortController();
    const { signal } = controller;
    // A function, because an `await` can change the answer behind the narrowing.
    const isAborted = (): boolean => signal.aborted;
    attempt = controller;
    let openedAt: number | undefined;

    const delayAfterDrop = (): number => {
      if (openedAt !== undefined && Date.now() - openedAt >= STABLE_AFTER_MS) failures = 0;
      return nextBackoff();
    };
    const expectBytes = (): void => {
      clearTimeout(silenceTimer);
      silenceTimer = setTimeout(() => {
        reconnectIn(delayAfterDrop());
      }, SILENCE_LIMIT_MS);
    };

    expectBytes();

    try {
      const response = await openStream(ENDPOINT, signal);
      if (isAborted()) return;

      if (response.status === 401) {
        clearTimeout(silenceTimer);
        await reauthenticate(isAborted);
        return;
      }
      if (response.status === 429) {
        reconnectIn(Math.max(retryAfterMs(response), nextBackoff()));
        return;
      }
      // A 200 that is not a stream comes from something that is not this API.
      if (
        response.status === 404 ||
        response.status === 503 ||
        (response.ok && !isEventStream(response))
      ) {
        reconnectIn(withJitter(UNAVAILABLE_RETRY_MS));
        return;
      }
      if (!response.ok || response.body === null) {
        reconnectIn(nextBackoff());
        return;
      }

      const reader = response.body.getReader();
      signal.addEventListener('abort', () => void reader.cancel().catch(() => undefined));

      openedAt = Date.now();
      justRefreshed = false;
      useRealtimeStatusStore.setState({ isLive: true });
      expectBytes();
      if (missedSignals) {
        missedSignals = false;
        onStale();
      }

      const decoder = new TextDecoder();
      const parser = createSseParser((data) => {
        if (isOrderSignal(data)) onStale();
      });

      for (;;) {
        const { done, value } = await reader.read();
        if (isAborted()) return;
        if (done) break;
        expectBytes();
        parser.push(decoder.decode(value, { stream: true }));
      }
    } catch {
      // A failed connect or a dropped connection. Polling covers it meanwhile.
      if (isAborted()) return;
    }

    reconnectIn(delayAfterDrop());
  }

  function onVisibilityChange(): void {
    clearTimeout(hiddenTimer);

    if (document.visibilityState === 'hidden') {
      hiddenTimer = setTimeout(() => {
        suspended = true;
        close();
      }, HIDDEN_LIMIT_MS);
    } else if (suspended) {
      suspended = false;
      failures = 0;
      void run();
    }
  }

  /*
   * The network is back. The backoff grew while it was gone, so waiting it out
   * would leave the screen stale, and a connection that survived may be dead.
   */
  function onOnline(): void {
    if (suspended) return;
    failures = 0;
    reconnectIn(0);
  }

  document.addEventListener('visibilitychange', onVisibilityChange);
  window.addEventListener('online', onOnline);
  onVisibilityChange();
  // Deferred, so a mount that is undone at once (StrictMode) sends no request.
  retryTimer = setTimeout(() => void run(), 0);

  return stop;
}
