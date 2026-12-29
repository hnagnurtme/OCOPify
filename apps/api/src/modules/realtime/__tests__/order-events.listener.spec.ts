import { EventEmitter } from 'node:events';

import type { PinoLogger } from 'nestjs-pino';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { AppConfig } from '@/config/index.js';
import type { TransactionManager } from '@/core/database/transaction.manager.js';
import type { OrderEventsHub } from '@/modules/realtime/order-events.hub.js';
import {
  OrderEventsListener,
  RECONNECT_MAX_DELAY_MS,
  REPORT_INTERVAL_MS,
  REPORT_MESSAGE,
} from '@/modules/realtime/order-events.listener.js';

const ORDER_ID = '11111111-1111-4111-8111-111111111111';
const SUB_ORDER_ID = '22222222-2222-4222-8222-222222222222';
const BUYER_ID = '33333333-3333-4333-8333-333333333333';
const VENDOR_ID = '44444444-4444-4444-8444-444444444444';

class FakeClient extends EventEmitter {
  connect = vi.fn<() => Promise<void>>().mockResolvedValue(undefined);
  query = vi.fn<(text: string) => Promise<void>>().mockResolvedValue(undefined);
  end = vi.fn<() => Promise<void>>().mockResolvedValue(undefined);

  notify(payload: string): void {
    this.emit('notification', { payload });
  }
}

function setup(options: { enabled?: boolean; failingConnects?: number } = {}) {
  const clients: FakeClient[] = [];
  const createClient = vi.fn(() => {
    const client = new FakeClient();
    if (clients.length < (options.failingConnects ?? 0)) {
      client.connect.mockRejectedValue(new Error('down'));
    }
    clients.push(client);
    return client;
  });
  const hub = { publish: vi.fn(), broadcastResync: vi.fn(), streamCount: 3 };
  const txManager = { runAsAdmin: vi.fn() };
  const logger = {
    setContext: vi.fn(),
    info: vi.fn(),
    warn: vi.fn(),
    error: vi.fn(),
    debug: vi.fn(),
  };
  const listener = new OrderEventsListener(
    createClient,
    hub as unknown as OrderEventsHub,
    txManager as unknown as TransactionManager,
    { realtimeEnabled: options.enabled ?? true } as unknown as AppConfig,
    logger as unknown as PinoLogger,
  );
  return { listener, clients, createClient, hub, txManager, logger };
}

const flush = () => vi.advanceTimersByTimeAsync(0);

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
});

describe('OrderEventsListener', () => {
  it('nghe kênh order_events và không resync ở lần nối đầu', async () => {
    const { listener, clients, hub } = setup();

    listener.onModuleInit();
    await flush();

    expect(clients[0]?.query).toHaveBeenCalledWith('LISTEN order_events');
    expect(hub.broadcastResync).not.toHaveBeenCalled();
  });

  it('không kết nối khi REALTIME_ENABLED tắt', () => {
    const { listener, createClient } = setup({ enabled: false });

    listener.onModuleInit();

    expect(createClient).not.toHaveBeenCalled();
  });

  it('nối lại khi rớt rồi gửi resync một lần', async () => {
    const { listener, clients, hub } = setup();
    listener.onModuleInit();
    await flush();

    clients[0]?.emit('error', new Error('terminated'));
    clients[0]?.emit('end');
    await vi.advanceTimersByTimeAsync(1_000);

    expect(clients).toHaveLength(2);
    expect(hub.broadcastResync).toHaveBeenCalledTimes(1);
  });

  it('giãn dần thời gian nối lại, tối đa 30 giây', async () => {
    const { listener, createClient, logger } = setup({ failingConnects: 8 });

    listener.onModuleInit();
    await vi.advanceTimersByTimeAsync(200_000);

    const delays = logger.warn.mock.calls.flatMap(([context, message]) =>
      message === REPORT_MESSAGE ? [] : [(context as { delayMs: number }).delayMs],
    );
    expect(delays).toEqual([
      1_000,
      2_000,
      4_000,
      8_000,
      16_000,
      RECONNECT_MAX_DELAY_MS,
      RECONNECT_MAX_DELAY_MS,
      RECONNECT_MAX_DELAY_MS,
    ]);
    expect(createClient).toHaveBeenCalledTimes(9);
  });

  it('bỏ payload hỏng và ghi log', async () => {
    const { listener, clients, hub, logger } = setup();
    listener.onModuleInit();
    await flush();

    clients[0]?.notify('not json');
    await flush();

    expect(hub.publish).not.toHaveBeenCalled();
    expect(logger.warn).toHaveBeenCalledTimes(1);
  });

  it('tra người mua và đơn khi bảng đổi không mang theo', async () => {
    const { listener, clients, hub, txManager } = setup();
    txManager.runAsAdmin.mockResolvedValue([{ orderId: ORDER_ID, buyerId: BUYER_ID }]);
    listener.onModuleInit();
    await flush();

    clients[0]?.notify(
      JSON.stringify({
        table: 'disputes',
        orderId: null,
        subOrderId: SUB_ORDER_ID,
        buyerId: BUYER_ID,
        vendorId: VENDOR_ID,
      }),
    );
    await flush();

    expect(hub.publish).toHaveBeenCalledWith({
      table: 'disputes',
      orderId: ORDER_ID,
      subOrderId: SUB_ORDER_ID,
      buyerId: BUYER_ID,
      vendorId: VENDOR_ID,
    });
  });

  it('đóng kết nối khi tắt và không nối lại', async () => {
    const { listener, clients } = setup();
    listener.onModuleInit();
    await flush();

    await listener.onModuleDestroy();
    clients[0]?.emit('end');
    await vi.advanceTimersByTimeAsync(RECONNECT_MAX_DELAY_MS);

    expect(clients[0]?.end).toHaveBeenCalled();
    expect(clients).toHaveLength(1);
  });

  it('mỗi phút ghi số luồng, số sự kiện và số lần nối lại', async () => {
    const { listener, clients, logger } = setup();
    listener.onModuleInit();
    await flush();
    clients[0]?.emit('end');
    await vi.advanceTimersByTimeAsync(1_000);
    clients[1]?.notify(
      JSON.stringify({
        table: 'orders',
        orderId: ORDER_ID,
        subOrderId: null,
        buyerId: BUYER_ID,
        vendorId: null,
      }),
    );
    await flush();

    await vi.advanceTimersByTimeAsync(REPORT_INTERVAL_MS * 2);

    const reports = logger.info.mock.calls.filter(([, message]) => message === REPORT_MESSAGE);
    expect(reports.map(([context]) => (context as { realtime: unknown }).realtime)).toEqual([
      { openStreams: 3, eventsPerMinute: 1, listenerReconnects: 1, listenerDownSeconds: 0 },
      { openStreams: 3, eventsPerMinute: 0, listenerReconnects: 1, listenerDownSeconds: 0 },
    ]);
  });

  it('báo ở mức warn số giây listener đã mất kết nối', async () => {
    const { listener, logger } = setup({ failingConnects: 100 });

    listener.onModuleInit();
    await vi.advanceTimersByTimeAsync(REPORT_INTERVAL_MS * 3);

    const down = logger.warn.mock.calls.flatMap(([context, message]) =>
      message === REPORT_MESSAGE
        ? [(context as { realtime: { listenerDownSeconds: number } }).realtime.listenerDownSeconds]
        : [],
    );
    expect(down).toEqual([60, 120, 180]);
  });

  it('dừng ghi số liệu khi ứng dụng tắt', async () => {
    const { listener, logger } = setup();
    listener.onModuleInit();
    await flush();

    await listener.onModuleDestroy();
    await vi.advanceTimersByTimeAsync(REPORT_INTERVAL_MS * 2);

    expect(logger.info).not.toHaveBeenCalled();
  });
});
