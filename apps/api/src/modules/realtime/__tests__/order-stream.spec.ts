import type { MessageEvent } from '@nestjs/common';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { OrderEventsHub } from '@/modules/realtime/order-events.hub.js';
import { KEEP_ALIVE_INTERVAL_MS, orderStreamEvents } from '@/modules/realtime/order-stream.js';

const TTL_MS = 60_000;

let hub: OrderEventsHub;
let events: MessageEvent[];
let isDone: boolean;

function open(ttlMs: number): void {
  const { messages$ } = hub.subscribe({ userId: 'buyer-1', seesAll: false });
  orderStreamEvents(messages$, Date.now() + ttlMs).subscribe({
    next: (event) => events.push(event),
    complete: () => {
      isDone = true;
    },
  });
}

beforeEach(() => {
  vi.useFakeTimers();
  hub = new OrderEventsHub();
  events = [];
  isDone = false;
});

afterEach(() => {
  vi.useRealTimers();
});

describe('orderStreamEvents', () => {
  it('bọc tín hiệu trong data và gửi ping đều đặn', () => {
    open(TTL_MS);
    hub.broadcastResync();
    vi.advanceTimersByTime(KEEP_ALIVE_INTERVAL_MS * 2);

    expect(events).toEqual([
      { data: { type: 'resync' } },
      { comment: 'ping' },
      { comment: 'ping' },
    ]);
  });

  it('đóng khi token hết hạn và dọn mọi timer', () => {
    open(TTL_MS);
    vi.advanceTimersByTime(TTL_MS - 1);
    expect(isDone).toBe(false);

    vi.advanceTimersByTime(1);

    expect(isDone).toBe(true);
    expect(hub.streamCount).toBe(0);
    expect(vi.getTimerCount()).toBe(0);
  });

  it('hub đóng luồng thì kết thúc, không để lại timer', () => {
    open(TTL_MS);
    hub.closeAll();

    expect(isDone).toBe(true);
    expect(vi.getTimerCount()).toBe(0);
  });

  it('client rời đi thì gỡ luồng và dọn timer', () => {
    const { messages$ } = hub.subscribe({ userId: 'buyer-1', seesAll: false });
    orderStreamEvents(messages$, Date.now() + TTL_MS)
      .subscribe()
      .unsubscribe();

    expect(hub.streamCount).toBe(0);
    expect(vi.getTimerCount()).toBe(0);
  });
});
