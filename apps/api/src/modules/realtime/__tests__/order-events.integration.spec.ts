import { randomUUID } from 'node:crypto';

import { Test, type TestingModule } from '@nestjs/testing';
import { drizzle } from 'drizzle-orm/node-postgres';
import { ClsModule } from 'nestjs-cls';
import { PinoLogger } from 'nestjs-pino';
import { Pool } from 'pg';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import { AppConfig, getEnv } from '@/config/index.js';
import { DATABASE } from '@/core/database/drizzle.module.js';
import * as schema from '@/core/database/schema/index.js';
import { TransactionManager } from '@/core/database/transaction.manager.js';
import { LISTEN_CLIENT_FACTORY, pgListenClientFactory } from '@/modules/realtime/listen-client.js';
import { ORDER_EVENTS_CHANNEL, type OrderStreamMessage } from '@/modules/realtime/order-event.js';
import { OrderEventsHub } from '@/modules/realtime/order-events.hub.js';
import { OrderEventsListener } from '@/modules/realtime/order-events.listener.js';

/**
 * The triggers of migration 0054 against a real Postgres. Writes go through
 * `TransactionManager` as `boilerplate_app`, the way the services make them.
 *
 * "No event" is proven without waiting: notifications arrive in commit order,
 * so once a later sentinel is seen, anything earlier would have been too.
 */
const env = getEnv();

const suffix = randomUUID();
const vendorId = randomUUID();
const buyerId = randomUUID();
const orderId = randomUUID();
const subOrderId = randomUUID();
const shipmentId = randomUUID();
const orderCode = `OCOP-RT-${suffix.slice(0, 8)}`;

let appPool: Pool;
let ownerPool: Pool;
let moduleRef: TestingModule;
let txManager: TransactionManager;
let hub: OrderEventsHub;
let messages: OrderStreamMessage[] = [];
/** Order ids of the sentinels; a retried one can still arrive during a later wait. */
const markers = new Set<string>();

const changed = (subOrder: string): OrderStreamMessage => ({
  type: 'order.changed',
  orderId,
  subOrderId: subOrder,
});

async function write(table: 'sub_orders' | 'shipments', id: string, set: string): Promise<void> {
  await ownerPool.query(`UPDATE ${table} SET ${set} WHERE id = $1`, [id]);
}

/**
 * Sends a marker with an order id of its own, waits for it, and returns what
 * arrived before it.
 */
async function deliveredBeforeSentinel(): Promise<OrderStreamMessage[]> {
  const marker = randomUUID();
  markers.add(marker);
  const sentinel = { type: 'order.changed', orderId: marker, subOrderId: null } as const;
  const payload = JSON.stringify({
    table: 'orders',
    orderId: marker,
    subOrderId: null,
    buyerId,
    vendorId: null,
  });

  // Retried because the listener connects in the background on the first call.
  await vi.waitFor(async () => {
    await ownerPool.query('SELECT pg_notify($1, $2)', [ORDER_EVENTS_CHANNEL, payload]);
    expect(messages).toContainEqual(sentinel);
  });
  const end = messages.findIndex(
    (message) => message.type === 'order.changed' && message.orderId === marker,
  );
  return messages
    .slice(0, end)
    .filter((message) => message.type !== 'order.changed' || !markers.has(message.orderId));
}

beforeAll(async () => {
  appPool = new Pool({ connectionString: env.DATABASE_URL, max: 2 });
  ownerPool = new Pool({ connectionString: env.MIGRATION_DATABASE_URL, max: 1 });

  await ownerPool.query(
    `INSERT INTO vendors (id, name, slug, is_active) VALUES ($1, 'RT Vendor', $2, true)`,
    [vendorId, `rt-${suffix}`],
  );
  await ownerPool.query(
    `INSERT INTO users (id, email, password_hash, full_name, role)
     VALUES ($1, $2, 'x', 'RT Buyer', 'CUSTOMER')`,
    [buyerId, `rt-buyer-${suffix}@ocopify.test`],
  );
  await ownerPool.query(
    `INSERT INTO orders
       (id, order_code, numeric_order_code, buyer_id, idempotency_key, status,
        selected_payment_method, merchandise_subtotal_minor, shipping_total_minor,
        grand_total_minor, delivery_address_snapshot, expires_at)
     VALUES ($1, $2, $3, $4, $5, 'PAID', 'COD', 100000, 20000, 120000, '{}'::jsonb,
             now() + interval '1 day')`,
    [orderId, orderCode, Math.floor(Math.random() * 1_000_000_000), buyerId, randomUUID()],
  );
  await ownerPool.query(
    `INSERT INTO sub_orders
       (id, sub_order_code, order_id, vendor_id, buyer_id, status,
        raw_subtotal_minor, sub_order_value_minor, payable_minor)
     VALUES ($1, $2, $3, $4, $5, 'CONFIRMED', 50000, 50000, 50000)`,
    [subOrderId, `${orderCode}-P1`, orderId, vendorId, buyerId],
  );
  await ownerPool.query(
    `INSERT INTO shipments
       (id, sub_order_id, order_id, vendor_id, carrier_code, tracking_code,
        sender_address_snapshot, recipient_address_snapshot)
     VALUES ($1, $2, $3, $4, 'GHTK', $5, '{}'::jsonb, '{}'::jsonb)`,
    [shipmentId, subOrderId, orderId, vendorId, `RT-${suffix.slice(0, 8)}`],
  );

  moduleRef = await Test.createTestingModule({
    imports: [ClsModule.forRoot()],
    providers: [
      AppConfig,
      TransactionManager,
      OrderEventsHub,
      OrderEventsListener,
      { provide: LISTEN_CLIENT_FACTORY, inject: [AppConfig], useFactory: pgListenClientFactory },
      { provide: DATABASE, useValue: drizzle(appPool, { schema, casing: 'snake_case' }) },
      {
        provide: PinoLogger,
        useValue: { setContext: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn() },
      },
    ],
  }).compile();
  await moduleRef.init();

  txManager = moduleRef.get(TransactionManager);
  hub = moduleRef.get(OrderEventsHub);
  // The buyer's own stream: receiving shipment events proves the buyer was resolved.
  hub.subscribe({ userId: buyerId, seesAll: false }).messages$.subscribe((message) => {
    messages.push(message);
  });
});

beforeEach(async () => {
  await deliveredBeforeSentinel();
  messages = [];
});

afterAll(async () => {
  await moduleRef.close();
  await ownerPool.query('DELETE FROM disputes WHERE vendor_id = $1', [vendorId]);
  await ownerPool.query('DELETE FROM shipments WHERE vendor_id = $1', [vendorId]);
  await ownerPool.query('DELETE FROM sub_orders WHERE vendor_id = $1', [vendorId]);
  await ownerPool.query('DELETE FROM orders WHERE id = $1', [orderId]);
  await ownerPool.query('DELETE FROM users WHERE id = $1', [buyerId]);
  await ownerPool.query('DELETE FROM vendors WHERE id = $1', [vendorId]);
  await Promise.all([appPool.end(), ownerPool.end()]);
});

describe('order_events — trigger tới luồng người xem', () => {
  it('đổi trạng thái rồi commit thì nhận đúng một sự kiện', async () => {
    await txManager.runInVendorContext(vendorId, (tx) =>
      tx.execute(`UPDATE sub_orders SET status = 'PACKING' WHERE id = '${subOrderId}'`),
    );

    expect(await deliveredBeforeSentinel()).toEqual([changed(subOrderId)]);
  });

  it('rollback thì không nhận sự kiện', async () => {
    await expect(
      txManager.runAsAdmin('test:rollback', async (tx) => {
        await tx.execute(`UPDATE sub_orders SET status = 'SHIPPING' WHERE id = '${subOrderId}'`);
        throw new Error('rollback');
      }),
    ).rejects.toThrow('rollback');

    expect(await deliveredBeforeSentinel()).toEqual([]);
  });

  it('cập nhật cột khác thì không nhận sự kiện', async () => {
    await write('sub_orders', subOrderId, `total_weight_grams = 900, status = status`);
    await write('shipments', shipmentId, `weight_grams = 900`);
    await ownerPool.query(`UPDATE orders SET updated_at = now() WHERE id = $1`, [orderId]);

    expect(await deliveredBeforeSentinel()).toEqual([]);
  });

  it('vận đơn đổi trạng thái tới được người mua', async () => {
    await write('shipments', shipmentId, `shipping_status = 'PICKED'`);

    await vi.waitFor(() => {
      expect(messages).toContainEqual(changed(subOrderId));
    });
  });

  it('khiếu nại mới tới được người mua kèm mã đơn', async () => {
    await ownerPool.query(
      `INSERT INTO disputes
         (dispute_code, sub_order_id, vendor_id, buyer_id, reason_code, claimed_amount_minor)
       VALUES ($1, $2, $3, $4, 'DAMAGED', 1000)`,
      [`RT-${suffix.slice(0, 8)}`, subOrderId, vendorId, buyerId],
    );

    await vi.waitFor(() => {
      expect(messages).toContainEqual(changed(subOrderId));
    });
  });

  it('đơn cha đổi trạng thái tới được người mua', async () => {
    await ownerPool.query(`UPDATE orders SET status = 'PROCESSING' WHERE id = $1`, [orderId]);

    await vi.waitFor(() => {
      expect(messages).toContainEqual({ type: 'order.changed', orderId, subOrderId: null });
    });
  });
});
