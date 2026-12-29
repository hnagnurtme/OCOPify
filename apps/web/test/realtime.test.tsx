import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, render, renderHook } from '@testing-library/react';
import { StrictMode, type ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { RealtimeSync } from '@/app/realtime/realtime-sync';
import { useAuthStore } from '@/entities/session';
import { useShipments } from '@/features/logistics';
import { useUnreadNotificationCount, useUserNotifications } from '@/features/profile';
import { setTokenProvider } from '@/lib/http/client';
import { setRefreshHandler } from '@/lib/http/refresh';
import { connectOrderStream, useRealtimeStatusStore } from '@/lib/realtime';
import { createSseParser } from '@/lib/realtime/sse-parser';

import { makeRefreshResponse, makeUser, makeVendorContext } from './fixtures/auth';

const SECOND = 1000;
const MINUTE = 60 * SECOND;
const CHANGE = 'id: 1\ndata: {"type":"order.changed","orderId":"order-1","subOrderId":null}\n\n';
const encoder = new TextEncoder();

interface FakeStream {
  signal: AbortSignal;
  send: (chunk: string | Uint8Array) => Promise<void>;
  end: () => Promise<void>;
  fail: () => Promise<void>;
}

let streams: FakeStream[] = [];
let streamRequests = 0;
let refreshRequests = 0;
let visibility: DocumentVisibilityState = 'visible';

const tick = (ms = 0): Promise<unknown> => act(() => vi.advanceTimersByTimeAsync(ms));

function openFakeStream(signal: AbortSignal): Response {
  let controller!: ReadableStreamDefaultController<Uint8Array>;
  const body = new ReadableStream<Uint8Array>({
    start(value) {
      controller = value;
    },
  });
  streams.push({
    signal,
    send: async (chunk) => {
      controller.enqueue(typeof chunk === 'string' ? encoder.encode(chunk) : chunk);
      await tick();
    },
    end: async () => {
      controller.close();
      await tick();
    },
    fail: async () => {
      controller.error(new TypeError('network error'));
      await tick();
    },
  });
  return new Response(body, { headers: { 'Content-Type': 'text/event-stream' } });
}

/** Answers the stream endpoint with `replies` in order, then with live streams. */
function stubApi(replies: Response[] = [], refreshStatus = 200): void {
  vi.stubGlobal(
    'fetch',
    vi.fn((url: string, init: RequestInit) => {
      if (url.includes('/api/v1/auth/refresh')) {
        refreshRequests += 1;
        const body = refreshStatus === 200 ? makeRefreshResponse() : { status: refreshStatus };
        return Promise.resolve(new Response(JSON.stringify(body), { status: refreshStatus }));
      }
      if (url.includes('/api/v1/realtime/orders')) {
        streamRequests += 1;
        return Promise.resolve(
          replies.shift() ?? openFakeStream(init.signal ?? new AbortController().signal),
        );
      }
      return Promise.resolve(new Response(JSON.stringify({ data: [] })));
    }),
  );
}

function latest(): FakeStream {
  const stream = streams.at(-1);
  if (!stream) throw new Error('No stream was opened');
  return stream;
}

const isLive = (): boolean => useRealtimeStatusStore.getState().isLive;

beforeEach(() => {
  vi.useFakeTimers();
  vi.spyOn(Math, 'random').mockReturnValue(0);
  streams = [];
  streamRequests = 0;
  refreshRequests = 0;
  visibility = 'visible';
  Object.defineProperty(document, 'visibilityState', {
    configurable: true,
    get: () => visibility,
  });
});

afterEach(() => {
  vi.restoreAllMocks();
  Reflect.deleteProperty(document, 'visibilityState');
});

describe('SSE parser', () => {
  it('joins events split anywhere and skips ids, comments and blank lines', () => {
    const received: string[] = [];
    const parser = createSseParser((data) => received.push(data));

    for (const character of `\n: ping\n\nid: 1\r\ndata: one\r\n\r\ndata:two\n\n`) {
      parser.push(character);
    }

    expect(received).toEqual(['one', 'two']);
  });
});

describe('order stream', () => {
  let onStale: ReturnType<typeof vi.fn<() => void>>;
  let disconnect: () => void;

  async function connect(): Promise<void> {
    onStale = vi.fn<() => void>();
    disconnect = connectOrderStream(onStale);
    await tick();
  }

  async function setVisibility(state: DocumentVisibilityState): Promise<void> {
    visibility = state;
    document.dispatchEvent(new Event('visibilitychange'));
    await tick();
  }

  afterEach(() => {
    disconnect();
  });

  it('reads signals split across chunks, inside a multibyte character too', async () => {
    stubApi();
    await connect();
    const bytes = encoder.encode('data: {"type":"order.changed","note":"đơn"}\n\n');
    const split = bytes.indexOf(0xc4) + 1;

    await latest().send(bytes.slice(0, split));
    expect(onStale).not.toHaveBeenCalled();
    await latest().send(bytes.slice(split));

    expect(onStale).toHaveBeenCalledOnce();
  });

  it('ignores pings, unknown types and data that is not JSON', async () => {
    stubApi();
    await connect();

    await latest().send(': ping\n\ndata: {"type":"other"}\n\ndata: nonsense\n\n');
    expect(onStale).not.toHaveBeenCalled();
    await latest().send('data: {"type":"resync"}\n\n');

    expect(onStale).toHaveBeenCalledOnce();
  });

  it('sends the token in a header, never in the URL', async () => {
    stubApi();
    setTokenProvider(() => 'token-1');
    await connect();

    const [url, init] = vi.mocked(fetch).mock.calls[0] ?? [];
    expect(url).not.toContain('token-1');
    expect(new Headers(init?.headers).get('Authorization')).toBe('Bearer token-1');
  });

  it('reports once after a reconnect, and nothing on the first connect', async () => {
    stubApi();
    await connect();
    expect(onStale).not.toHaveBeenCalled();

    await latest().fail();
    expect(isLive()).toBe(false);
    await tick(SECOND);

    expect(streams).toHaveLength(2);
    expect(isLive()).toBe(true);
    expect(onStale).toHaveBeenCalledOnce();
  });

  it('refreshes the session on 401 and reconnects', async () => {
    stubApi([new Response(null, { status: 401 })]);
    const refreshed = vi.fn();
    setRefreshHandler(refreshed);
    await connect();
    await tick(100);

    expect(refreshRequests).toBe(1);
    expect(refreshed).toHaveBeenCalledOnce();
    expect(isLive()).toBe(true);
  });

  it('stops when the session cannot be refreshed', async () => {
    stubApi([new Response(null, { status: 401 })], 401);
    await connect();
    await tick(10 * MINUTE);

    expect(streamRequests).toBe(1);
    expect(isLive()).toBe(false);
  });

  it('backs off when a refreshed token is refused again', async () => {
    stubApi([new Response(null, { status: 401 }), new Response(null, { status: 401 })]);
    await connect();
    await tick(100);

    expect(streamRequests).toBe(2);
    expect(refreshRequests).toBe(1);
  });

  it.each([404, 503])('retries only every five minutes after a %i', async (status) => {
    stubApi([new Response(null, { status })]);
    await connect();

    await tick(5 * MINUTE - SECOND);
    expect(streamRequests).toBe(1);
    expect(isLive()).toBe(false);
    await tick(SECOND);

    expect(streamRequests).toBe(2);
    expect(isLive()).toBe(true);
  });

  it('waits as long as Retry-After asks on 429', async () => {
    stubApi([new Response(null, { status: 429, headers: { 'Retry-After': '45' } })]);
    await connect();

    await tick(44 * SECOND);
    expect(streamRequests).toBe(1);
    await tick(SECOND);

    expect(streamRequests).toBe(2);
  });

  it('backs off streams that are closed soon after they open', async () => {
    stubApi();
    await connect();

    for (const delay of [1, 2, 4, 8, 16, 30, 30]) {
      const opened = streams.length;
      await latest().end();
      await tick(delay * SECOND - 1);
      expect(streams).toHaveLength(opened);
      await tick(1);
      expect(streams).toHaveLength(opened + 1);
    }
  });

  it('reconnects promptly when a long-lived stream ends', async () => {
    stubApi();
    await connect();
    await latest().end();
    await tick(SECOND);
    await latest().end();
    await tick(2 * SECOND);

    for (let elapsed = 0; elapsed < MINUTE; elapsed += 25 * SECOND) {
      await tick(25 * SECOND);
      await latest().send(': ping\n\n');
    }
    await latest().end();
    await tick(SECOND);

    expect(streams).toHaveLength(4);
  });

  it('treats a minute of silence as a dead connection', async () => {
    stubApi();
    await connect();
    const first = latest();

    await tick(MINUTE - 1);
    expect(first.signal.aborted).toBe(false);
    await tick(1);
    expect(first.signal.aborted).toBe(true);
    expect(isLive()).toBe(false);
    await tick(SECOND);

    expect(streams).toHaveLength(2);
  });

  it('closes after five minutes hidden and reopens when shown', async () => {
    stubApi();
    await connect();
    await setVisibility('hidden');
    for (let elapsed = 0; elapsed < 5 * MINUTE; elapsed += 30 * SECOND) {
      await latest().send(': ping\n\n');
      await tick(30 * SECOND);
    }

    expect(latest().signal.aborted).toBe(true);
    await tick(10 * MINUTE);
    expect(streams).toHaveLength(1);

    await setVisibility('visible');

    expect(streams).toHaveLength(2);
    expect(onStale).toHaveBeenCalledOnce();
  });

  it('keeps the stream through a short visit to another tab', async () => {
    stubApi();
    await connect();
    await setVisibility('hidden');
    await tick(50 * SECOND);
    await setVisibility('visible');

    expect(streams).toHaveLength(1);
    expect(latest().signal.aborted).toBe(false);
  });

  it('reconnects at once when the network returns, without waiting out the backoff', async () => {
    const offline = () => new Response(null, { status: 502 });
    stubApi([offline(), offline(), offline(), offline(), offline()]);
    await connect();
    for (const delay of [1, 2, 4, 8]) await tick(delay * SECOND);
    expect(streamRequests).toBe(5);

    window.dispatchEvent(new Event('online'));
    await tick();

    expect(streamRequests).toBe(6);
    expect(isLive()).toBe(true);
    expect(onStale).toHaveBeenCalledOnce();
  });

  it('opens nothing more once disconnected', async () => {
    stubApi();
    await connect();
    disconnect();
    window.dispatchEvent(new Event('online'));
    await tick(10 * MINUTE);

    expect(latest().signal.aborted).toBe(true);
    expect(streamRequests).toBe(1);
  });
});

describe('RealtimeSync', () => {
  let queryClient: QueryClient;

  function Wrapper({ children }: { children: ReactNode }) {
    return <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>;
  }

  async function signIn(userId: string, vendorId?: string): Promise<void> {
    act(() => {
      useAuthStore
        .getState()
        .setAuth(
          'token',
          makeUser({ id: userId }),
          vendorId === undefined ? null : makeVendorContext(vendorId),
        );
    });
    await tick();
  }

  async function mount() {
    queryClient = new QueryClient();
    const invalidate = vi.spyOn(queryClient, 'invalidateQueries');
    const view = render(
      <StrictMode>
        <RealtimeSync />
      </StrictMode>,
      { wrapper: Wrapper },
    );
    await tick();
    return {
      view,
      roots: () =>
        invalidate.mock.calls.map(([filters]) => (filters?.queryKey as string[] | undefined)?.[0]),
    };
  }

  beforeEach(() => {
    stubApi();
  });

  it('opens one stream under StrictMode, and only when signed in', async () => {
    useAuthStore.getState().clearAuth();
    await mount();
    expect(streamRequests).toBe(0);

    await signIn('user-1');

    expect(streamRequests).toBe(1);
  });

  it('answers a burst of signals with one invalidation of each key', async () => {
    const { roots } = await mount();
    await signIn('user-1');

    await latest().send(CHANGE.repeat(5));
    await tick(100);
    await latest().send(CHANGE);
    expect(roots()).toHaveLength(0);
    await tick(300);

    expect(roots().sort()).toEqual(
      [
        'disputes',
        'logistics-shipments',
        'my-orders',
        'order-detail',
        'order-statement',
        'user-notifications',
        'user-notifications-unread-count',
        'user-orders',
        'vendor-order-stats',
        'vendor-orders',
      ].sort(),
    );
  });

  it('is not starved by a steady stream of signals', async () => {
    const { roots } = await mount();
    await signIn('user-1');

    for (let sent = 0; sent < 6; sent += 1) {
      await latest().send(CHANGE);
      await tick(200);
    }

    expect(roots().filter((root) => root === 'my-orders')).toHaveLength(1);
  });

  it('closes on logout', async () => {
    await mount();
    await signIn('user-1');

    act(() => {
      useAuthStore.getState().clearAuth();
    });
    await tick(10 * MINUTE);

    expect(latest().signal.aborted).toBe(true);
    expect(streamRequests).toBe(1);
  });

  it('reopens for another account or shop, not for a new token', async () => {
    await mount();
    await signIn('user-1', 'vendor-a');
    await signIn('user-1', 'vendor-a');
    expect(streamRequests).toBe(1);

    await signIn('user-1', 'vendor-b');
    await signIn('user-2', 'vendor-b');

    expect(streamRequests).toBe(3);
    expect(streams.filter((stream) => !stream.signal.aborted)).toHaveLength(1);
  });

  it('stretches the polled queries only while the stream is live', async () => {
    queryClient = new QueryClient();
    await signIn('user-1');
    renderHook(
      () => {
        useUserNotifications();
        useUnreadNotificationCount();
        useShipments(true);
      },
      { wrapper: Wrapper },
    );
    const intervals = () =>
      queryClient
        .getQueryCache()
        .getAll()
        .map((query) => query.observers[0]?.options.refetchInterval);

    expect(intervals()).toEqual([15 * SECOND, 15 * SECOND, 5 * SECOND]);
    act(() => {
      useRealtimeStatusStore.setState({ isLive: true });
    });
    expect(intervals()).toEqual([MINUTE, MINUTE, MINUTE]);
    act(() => {
      useRealtimeStatusStore.setState({ isLive: false });
    });
    expect(intervals()).toEqual([15 * SECOND, 15 * SECOND, 5 * SECOND]);
  });
});
