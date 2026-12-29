import { describe, expect, it } from 'vitest';

import {
  isRecipient,
  parseOrderEvent,
  type OrderEvent,
  type OrderStreamMessage,
  type RealtimeViewer,
} from '@/modules/realtime/order-event.js';
import {
  MAX_STREAMS_PER_ACCOUNT,
  OrderEventsHub,
  type OrderStream,
} from '@/modules/realtime/order-events.hub.js';

const event: OrderEvent = {
  table: 'sub_orders',
  orderId: 'order-1',
  subOrderId: 'sub-1',
  buyerId: 'buyer-1',
  vendorId: 'vendor-1',
};

const viewer = (overrides: Partial<RealtimeViewer>): RealtimeViewer => ({
  userId: 'someone',
  seesAll: false,
  ...overrides,
});

function collect(stream: OrderStream): { messages: OrderStreamMessage[]; done: () => boolean } {
  const messages: OrderStreamMessage[] = [];
  let isDone = false;
  stream.messages$.subscribe({
    next: (message) => messages.push(message),
    complete: () => {
      isDone = true;
    },
  });
  return { messages, done: () => isDone };
}

describe('isRecipient', () => {
  it.each([
    ['người mua của đơn', viewer({ userId: 'buyer-1' }), true],
    ['người mua khác', viewer({ userId: 'buyer-2' }), false],
    ['gian hàng của đơn', viewer({ vendorId: 'vendor-1' }), true],
    ['gian hàng khác', viewer({ vendorId: 'vendor-2' }), false],
    ['thành viên HTX khác tự mua hàng', viewer({ userId: 'buyer-1', vendorId: 'vendor-2' }), true],
    ['admin xem được mọi đơn', viewer({ seesAll: true }), true],
  ])('%s', (_name, who, expected) => {
    expect(isRecipient(event, who)).toBe(expected);
  });

  it('sự kiện không có gian hàng không khớp người không có gian hàng', () => {
    expect(isRecipient({ ...event, vendorId: null }, viewer({}))).toBe(false);
  });
});

describe('parseOrderEvent', () => {
  it.each([undefined, '', 'not json', '{}', '{"table":"users"}'])('bỏ payload %j', (raw) => {
    expect(parseOrderEvent(raw)).toBeUndefined();
  });
});

describe('OrderEventsHub', () => {
  it('chỉ gửi tín hiệu cho đúng người, không kèm id chủ sở hữu', () => {
    const hub = new OrderEventsHub();
    const buyer = collect(hub.subscribe(viewer({ userId: 'buyer-1' })));
    const stranger = collect(hub.subscribe(viewer({})));

    hub.publish(event);

    expect(buyer.messages).toEqual([
      { type: 'order.changed', orderId: 'order-1', subOrderId: 'sub-1' },
    ]);
    expect(stranger.messages).toEqual([]);
  });

  it('gửi resync cho mọi luồng', () => {
    const hub = new OrderEventsHub();
    const first = collect(hub.subscribe(viewer({})));
    const second = collect(hub.subscribe(viewer({ seesAll: true })));

    hub.broadcastResync();

    expect(first.messages).toEqual([{ type: 'resync' }]);
    expect(second.messages).toEqual([{ type: 'resync' }]);
  });

  it('close() bỏ đúng một luồng và kết thúc nó', () => {
    const hub = new OrderEventsHub();
    const stream = hub.subscribe(viewer({ seesAll: true }));
    hub.subscribe(viewer({}));
    const seen = collect(stream);

    stream.close();
    hub.publish(event);

    expect(hub.streamCount).toBe(1);
    expect(seen.done()).toBe(true);
    expect(seen.messages).toEqual([]);
  });

  it('huỷ đăng ký observable cũng đóng luồng', () => {
    const hub = new OrderEventsHub();

    hub.subscribe(viewer({})).messages$.subscribe().unsubscribe();

    expect(hub.streamCount).toBe(0);
  });

  it('closeAll() kết thúc mọi luồng', () => {
    const hub = new OrderEventsHub();
    const seen = [collect(hub.subscribe(viewer({}))), collect(hub.subscribe(viewer({})))];

    hub.closeAll();

    expect(hub.streamCount).toBe(0);
    expect(seen.map((entry) => entry.done())).toEqual([true, true]);
  });

  it('không nhận thêm luồng khi đang tắt', () => {
    const hub = new OrderEventsHub();
    hub.onModuleDestroy();

    const seen = collect(hub.subscribe(viewer({})));

    expect(hub.streamCount).toBe(0);
    expect(seen.done()).toBe(true);
  });
});

describe('OrderEventsHub — giới hạn luồng mỗi tài khoản', () => {
  it('luồng thứ sáu đóng luồng cũ nhất của đúng tài khoản đó', () => {
    const hub = new OrderEventsHub();
    const other = collect(hub.subscribe(viewer({ userId: 'other' })));
    const open = Array.from({ length: MAX_STREAMS_PER_ACCOUNT + 1 }, () =>
      collect(hub.subscribe(viewer({ userId: 'buyer-1' }))),
    );

    expect(open.map((stream) => stream.done())).toEqual([true, false, false, false, false, false]);
    expect(other.done()).toBe(false);
    expect(hub.streamCount).toBe(MAX_STREAMS_PER_ACCOUNT + 1);
  });
});
