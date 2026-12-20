/// <reference types="node" />
import assert from 'node:assert/strict';
import { afterEach, mock, test } from 'node:test';
import { randomUUID } from 'node:crypto';

import { createGuestSessionStore, guestSession } from '@/lib/storage/guest-session';
import { apiRequest } from '@/services/api-client';

afterEach(() => mock.restoreAll());

test('UUID lưu một lần khi nhiều request đồng thời và tái sử dụng sau khi mở lại app', async () => {
  const values = new Map<string, string>();
  const storage = {
    getItem: async (key: string) => values.get(key) ?? null,
    setItem: mock.fn(async (key: string, value: string) => {
      values.set(key, value);
    }),
  };
  const generate = mock.fn(randomUUID);
  const session = createGuestSessionStore(storage, generate);
  const ids = await Promise.all(Array.from({ length: 10 }, () => session.getId()));
  assert.equal(new Set(ids).size, 1);
  assert.equal(generate.mock.callCount(), 1);
  assert.equal(storage.setItem.mock.callCount(), 1);
  const restarted = createGuestSessionStore(storage, generate);
  assert.equal(await restarted.getId(), ids[0]);
  assert.equal(generate.mock.callCount(), 1);
});

test('không gửi UUID chưa lưu; lỗi storage được thử lại khi thiết bị hoạt động', async () => {
  let isFailing = true;
  const session = createGuestSessionStore(
    {
      getItem: async () => 'invalid',
      setItem: async () => {
        if (isFailing) throw new Error('storage unavailable');
      },
    },
    randomUUID,
  );
  await assert.rejects(session.getId(), /storage unavailable/);
  isFailing = false;
  assert.match(await session.getId(), /^[0-9a-f-]{36}$/);
});

test('đổi phiên hết hạn chỉ một lần khi các request cùng báo hết hạn', async () => {
  let saved: string | null = null;
  const generate = mock.fn(randomUUID);
  const session = createGuestSessionStore(
    {
      getItem: async () => saved,
      setItem: async (_key, value) => {
        saved = value;
      },
    },
    generate,
  );
  const old = await session.getId();
  const ids = await Promise.all(Array.from({ length: 8 }, () => session.renewId(old)));
  assert.notEqual(ids[0], old);
  assert.equal(new Set(ids).size, 1);
  assert.equal(await session.getId(), ids[0]);
  assert.equal(generate.mock.callCount(), 2);
});

test('mọi API request kể cả GET và JWT đều gửi X-Session-Id', async () => {
  process.env.EXPO_PUBLIC_API_BASE_URL = 'http://api.test/api/v1';
  const id = randomUUID();
  mock.method(guestSession, 'getId', async () => id);
  const fetchMock = mock.method(globalThis, 'fetch', async (_url: string, options: RequestInit) => {
    assert.equal(new Headers(options.headers).get('X-Session-Id'), id);
    return Response.json({ data: [] });
  });
  await apiRequest('/products');
  await apiRequest('/cart/items', { accessToken: 'jwt', method: 'POST', body: { quantity: 1 } });
  assert.equal(fetchMock.mock.callCount(), 2);
});

test('chỉ retry lỗi phiên hết hạn một lần và dùng UUID mới', async () => {
  process.env.EXPO_PUBLIC_API_BASE_URL = 'http://api.test/api/v1';
  const old = randomUUID();
  const renewed = randomUUID();
  mock.method(guestSession, 'getId', async () => old);
  const renew = mock.method(guestSession, 'renewId', async (expiredId: string) => {
    assert.equal(expiredId, old);
    return renewed;
  });
  const headers: (string | null)[] = [];
  mock.method(globalThis, 'fetch', async (_url: string, options: RequestInit) => {
    headers.push(new Headers(options.headers).get('X-Session-Id'));
    return Response.json({ code: 'BROWSING_SESSION_EXPIRED' }, { status: 410 });
  });
  await assert.rejects(apiRequest('/cart/items', { method: 'POST' }));
  assert.deepEqual(headers, [old, renewed]);
  assert.equal(renew.mock.callCount(), 1);
});

test('lỗi lưu UUID không gọi HTTP không định danh', async () => {
  mock.method(guestSession, 'getId', async () => {
    throw new Error('disk');
  });
  const fetchMock = mock.method(globalThis, 'fetch', async () => Response.json({}));
  await assert.rejects(apiRequest('/cart'), /Không thể lưu phiên/);
  assert.equal(fetchMock.mock.callCount(), 0);
});
