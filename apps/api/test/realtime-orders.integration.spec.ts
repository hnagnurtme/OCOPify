// Same rule as main.ts: the tracer patches `http` at import time, so it comes
// first, and the stream route's exclusion from tracing is part of what runs.
import '../src/core/telemetry/tracer.js';

import { randomUUID } from 'node:crypto';
import { get, type IncomingMessage } from 'node:http';
import type { AddressInfo } from 'node:net';

import type { INestApplication } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Test } from '@nestjs/testing';
import { Pool } from 'pg';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';

import type { UserRole } from '@repo/shared-types';

import { AppModule } from '../src/app.module.js';
import { AppConfig, getEnv } from '../src/config/index.js';
import { AccessTokenService } from '../src/core/auth/access-token.service.js';
import { RedisService } from '../src/core/redis/redis.service.js';
import { OrderEventsHub } from '../src/modules/realtime/order-events.hub.js';
import { setupGlobals, setupRouting } from '../src/setup.js';

/** `GET /api/v1/realtime/orders` over real HTTP, fed by real database writes. */
const env = getEnv();
const suffix = randomUUID();

const vendors = { a: randomUUID(), b: randomUUID() };
const users = {
  customerA: randomUUID(),
  customerB: randomUUID(),
  shopA: randomUUID(),
  shopB: randomUUID(),
  admin: randomUUID(),
  compliance: randomUUID(),
  capped: randomUUID(),
};
type Who = keyof typeof users;

const roles: Record<Who, UserRole> = {
  customerA: 'CUSTOMER',
  customerB: 'CUSTOMER',
  shopA: 'VENDOR_ADMIN',
  shopB: 'VENDOR_ADMIN',
  admin: 'PLATFORM_ADMIN',
  compliance: 'PLATFORM_ADMIN',
  capped: 'CUSTOMER',
};

interface Order {
  orderId: string;
  subOrderId: string;
}

let ownerPool: Pool;
let app: INestApplication;
let isClosed = false;
let url: string;
/** Bought by customer A from shop A, by B from B, and by shop A's owner from B. */
let orderA: Order;
let orderB: Order;
let orderOfShopOwner: Order;
const open: IncomingMessage[] = [];

interface Stream {
  response: IncomingMessage;
  /** Everything received so far, byte for byte. */
  raw(): string;
  /** Order ids of the `order.changed` events received. */
  orderIds(): string[];
  isEnded(): boolean;
  leave(): void;
}

async function token(who: Who, expiresInSeconds?: number): Promise<string> {
  const claims = {
    sub: users[who],
    email: `${users[who]}@example.test`,
    role: roles[who],
  };
  if (expiresInSeconds === undefined) {
    return (await app.get(AccessTokenService).issue(claims)).token;
  }
  return app
    .get(JwtService, { strict: false })
    .signAsync(
      { ...claims, jti: randomUUID() },
      { secret: app.get(AppConfig).jwt.accessSecret, expiresIn: expiresInSeconds },
    );
}

/** Resolves as soon as the response headers arrive. */
function httpGet(target: string, bearer?: string): Promise<IncomingMessage> {
  const headers = bearer === undefined ? {} : { authorization: `Bearer ${bearer}` };
  return new Promise((resolve, reject) => {
    get(target, { headers }, (response) => {
      open.push(response);
      resolve(response);
    }).on('error', reject);
  });
}

async function connect(who: Who, expiresInSeconds?: number): Promise<Stream> {
  const response = await httpGet(url, await token(who, expiresInSeconds));
  let raw = '';
  let isEnded = false;
  response.setEncoding('utf8');
  response.on('data', (chunk: string) => {
    raw += chunk;
  });
  response.on('end', () => {
    isEnded = true;
  });

  return {
    response,
    raw: () => raw,
    orderIds: () =>
      [...raw.matchAll(/^data: (.+)$/gmu)].flatMap(([, json]) => {
        const message = JSON.parse(json ?? '') as { orderId?: string };
        return message.orderId === undefined ? [] : [message.orderId];
      }),
    isEnded: () => isEnded,
    leave: () => {
      response.destroy();
    },
  };
}

async function createOrder(buyerId: string, vendorId: string): Promise<Order> {
  const orderId = randomUUID();
  const subOrderId = randomUUID();
  const code = `OCOP-SSE-${orderId.slice(0, 8)}`;
  await ownerPool.query(
    `INSERT INTO orders
       (id, order_code, numeric_order_code, buyer_id, idempotency_key, status,
        selected_payment_method, merchandise_subtotal_minor, shipping_total_minor,
        grand_total_minor, delivery_address_snapshot, expires_at)
     VALUES ($1, $2, $3, $4, $5, 'PAID', 'COD', 100000, 20000, 120000, '{}'::jsonb,
             now() + interval '1 day')`,
    [orderId, code, Math.floor(Math.random() * 1_000_000_000), buyerId, randomUUID()],
  );
  await ownerPool.query(
    `INSERT INTO sub_orders
       (id, sub_order_code, order_id, vendor_id, buyer_id, status,
        raw_subtotal_minor, sub_order_value_minor, payable_minor)
     VALUES ($1, $2, $3, $4, $5, 'CONFIRMED', 50000, 50000, 50000)`,
    [subOrderId, `${code}-P1`, orderId, vendorId, buyerId],
  );
  return { orderId, subOrderId };
}

/** A real status change, so the signal travels trigger, listener, hub, HTTP. */
async function touch({ subOrderId }: Order): Promise<void> {
  await ownerPool.query(
    `UPDATE sub_orders
     SET status = CASE WHEN status = 'PACKING' THEN 'CONFIRMED' ELSE 'PACKING' END
     WHERE id = $1`,
    [subOrderId],
  );
}

beforeAll(async () => {
  ownerPool = new Pool({ connectionString: env.MIGRATION_DATABASE_URL, max: 1 });

  for (const id of Object.values(vendors)) {
    await ownerPool.query(
      `INSERT INTO vendors (id, name, slug, is_active) VALUES ($1, 'SSE Vendor', $2, true)`,
      [id, `sse-${id}`],
    );
  }
  for (const who of Object.keys(users) as Who[]) {
    await ownerPool.query(
      `INSERT INTO users (id, email, password_hash, full_name, role, platform_desk, vendor_id)
       VALUES ($1, $2, 'x', 'SSE User', $3, $4, $5)`,
      [
        users[who],
        `sse-${who}-${suffix}@ocopify.test`,
        roles[who],
        who === 'compliance' ? 'COMPLIANCE' : null,
        who === 'shopA' ? vendors.a : who === 'shopB' ? vendors.b : null,
      ],
    );
  }
  for (const [userId, vendorId] of [
    [users.shopA, vendors.a],
    [users.shopB, vendors.b],
  ]) {
    await ownerPool.query(
      `INSERT INTO vendor_memberships (user_id, vendor_id, role) VALUES ($1, $2, 'OWNER')`,
      [userId, vendorId],
    );
  }
  orderA = await createOrder(users.customerA, vendors.a);
  orderB = await createOrder(users.customerB, vendors.b);
  orderOfShopOwner = await createOrder(users.shopA, vendors.b);

  const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
  app = moduleRef.createNestApplication({ bufferLogs: true });
  setupGlobals(app);
  setupRouting(app, env);
  await app.get(RedisService).ping();
  await app.listen(0, '127.0.0.1');
  const { port } = app.getHttpServer().address() as AddressInfo;
  url = `http://127.0.0.1:${String(port)}/api/v1/realtime/orders`;
});

afterEach(() => {
  for (const response of open.splice(0)) response.destroy();
  vi.restoreAllMocks();
});

afterAll(async () => {
  if (!isClosed) await app.close();
  const vendorIds = Object.values(vendors);
  const userIds = Object.values(users);
  await ownerPool.query('DELETE FROM sub_orders WHERE vendor_id = ANY($1)', [vendorIds]);
  await ownerPool.query('DELETE FROM orders WHERE buyer_id = ANY($1)', [userIds]);
  await ownerPool.query('DELETE FROM vendor_memberships WHERE user_id = ANY($1)', [userIds]);
  await ownerPool.query('DELETE FROM audit_logs WHERE actor_id = ANY($1)', [userIds]);
  await ownerPool.query('DELETE FROM users WHERE id = ANY($1)', [userIds]);
  await ownerPool.query('DELETE FROM vendors WHERE id = ANY($1)', [vendorIds]);
  await ownerPool.end();
});

describe('GET /api/v1/realtime/orders', () => {
  it('thiếu token trả 401, token trong URL không được nhận', async () => {
    const bare = await httpGet(url);
    const inUrl = await httpGet(`${url}?access_token=${await token('customerA')}`);

    expect([bare.statusCode, inUrl.statusCode]).toEqual([401, 401]);
    expect(bare.headers['content-type']).toContain('application/problem+json');
  });

  it('trả header ngay khi nối, thân là SSE thô không bọc envelope', async () => {
    const stream = await connect('customerA');

    // The response arrived before any event existed: the headers are already out.
    expect(stream.response.statusCode).toBe(200);
    expect(stream.response.headers['content-type']).toBe('text/event-stream');
    expect(stream.response.headers['cache-control']).toContain('no-cache');
    expect(stream.response.headers['cache-control']).toContain('no-transform');
    expect(stream.response.headers['x-accel-buffering']).toBe('no');

    // The listener connects in the background, so retry until it is listening.
    await vi.waitFor(async () => {
      await touch(orderA);
      expect(stream.orderIds()).toContain(orderA.orderId);
    });
    const data = JSON.stringify({ type: 'order.changed', ...orderA });
    expect(stream.raw().startsWith(`\nid: 1\ndata: ${data}\n\n`)).toBe(true);
  });

  it('mỗi người chỉ nhận sự kiện của mình', async () => {
    const streams = {
      customerA: await connect('customerA'),
      customerB: await connect('customerB'),
      shopA: await connect('shopA'),
      shopB: await connect('shopB'),
      admin: await connect('admin'),
      compliance: await connect('compliance'),
    };

    // Notifications arrive in commit order: once the last write reaches the
    // admin, everything written before it has been delivered.
    await touch(orderA);
    await touch(orderOfShopOwner);
    await touch(orderB);
    await vi.waitFor(() => {
      expect(streams.admin.orderIds()).toContain(orderB.orderId);
      expect(streams.shopB.orderIds()).toContain(orderB.orderId);
      expect(streams.customerB.orderIds()).toContain(orderB.orderId);
    });

    const received = (who: keyof typeof streams): string[] => [...new Set(streams[who].orderIds())];
    expect(received('customerA')).toEqual([orderA.orderId]);
    expect(received('customerB')).toEqual([orderB.orderId]);
    // Shop A's order, plus what its owner bought from shop B; never B's own sale.
    expect(received('shopA')).toEqual([orderA.orderId, orderOfShopOwner.orderId]);
    expect(received('shopB')).toEqual([orderOfShopOwner.orderId, orderB.orderId]);
    expect(received('admin')).toEqual([orderA.orderId, orderOfShopOwner.orderId, orderB.orderId]);
    expect(received('compliance')).toEqual([]);
  });

  it('đóng luồng khi access token hết hạn', async () => {
    const stream = await connect('customerA', 2);
    expect(stream.isEnded()).toBe(false);

    await vi.waitFor(
      () => {
        expect(stream.isEnded()).toBe(true);
      },
      { timeout: 4000 },
    );
  });

  it('luồng thứ sáu đóng luồng cũ nhất', async () => {
    const streams: Stream[] = [];
    for (let index = 0; index < 6; index += 1) streams.push(await connect('capped'));

    await vi.waitFor(() => {
      expect(streams[0]?.isEnded()).toBe(true);
    });
    expect(streams.slice(1).map((stream) => stream.isEnded())).not.toContain(true);
  });

  it('client rời đi thì luồng được gỡ, luồng khác vẫn nhận', async () => {
    const hub = app.get(OrderEventsHub);
    await vi.waitFor(() => {
      expect(hub.streamCount).toBe(0);
    });
    const leaving = await connect('customerA');
    const staying = await connect('customerA');
    await vi.waitFor(() => {
      expect(hub.streamCount).toBe(2);
    });

    leaving.leave();

    await vi.waitFor(() => {
      expect(hub.streamCount).toBe(1);
    });
    await touch(orderA);
    await vi.waitFor(() => {
      expect(staying.orderIds()).toContain(orderA.orderId);
    });
  });

  it('REALTIME_ENABLED=false trả 503 problem+json', async () => {
    vi.spyOn(app.get(AppConfig), 'realtimeEnabled', 'get').mockReturnValue(false);

    const response = await httpGet(url, await token('customerA'));

    expect(response.statusCode).toBe(503);
    expect(response.headers['content-type']).toContain('application/problem+json');
  });

  // Last: it closes the application.
  it('app.close() đóng mọi luồng đang mở mà không treo', async () => {
    const stream = await connect('customerA');
    const startedAt = Date.now();

    await app.close();
    isClosed = true;

    expect(Date.now() - startedAt).toBeLessThan(5000);
    await vi.waitFor(() => {
      expect(stream.isEnded()).toBe(true);
    });
  });
});
