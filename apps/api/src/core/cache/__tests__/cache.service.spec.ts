import { beforeEach, describe, expect, it, vi } from 'vitest';

import { CACHE_NAMESPACE } from '@/core/cache/cache.constants.js';
import { CacheService } from '@/core/cache/cache.service.js';
import type { RedisService } from '@/core/redis/index.js';

/** An in-memory stand-in for the subset of RedisService the cache touches. */
function fakeRedis(): { service: RedisService; setWithTtl: ReturnType<typeof vi.fn> } {
  const store = new Map<string, string>();
  const counters = new Map<string, number>();

  const setWithTtl = vi.fn((key: string, value: string) => {
    store.set(key, value);
    return Promise.resolve();
  });

  const service = {
    connectIfNeeded: vi.fn().mockResolvedValue(undefined),
    get: vi.fn((key: string) => {
      const counter = counters.get(key);
      if (counter !== undefined) return Promise.resolve(String(counter));
      return Promise.resolve(store.get(key) ?? null);
    }),
    setWithTtl,
    increment: vi.fn((key: string) => {
      const next = (counters.get(key) ?? 0) + 1;
      counters.set(key, next);
      return Promise.resolve(next);
    }),
  } as unknown as RedisService;

  return { service, setWithTtl };
}

/** A Redis whose every command rejects, as it does with the socket down. */
function brokenRedis(): RedisService {
  const fail = (): Promise<never> => Promise.reject(new Error('Stream isn’t writeable'));
  return {
    connectIfNeeded: fail,
    get: fail,
    setWithTtl: fail,
    increment: fail,
  } as unknown as RedisService;
}

describe('CacheService', () => {
  let redis: ReturnType<typeof fakeRedis>;
  let cache: CacheService;

  beforeEach(() => {
    redis = fakeRedis();
    cache = new CacheService(redis.service);
  });

  it('runs the loader once and serves the second read from the cache', async () => {
    const loader = vi.fn().mockResolvedValue({ items: ['a'], total: 1 });

    const first = await cache.getOrSet(CACHE_NAMESPACE.publicProducts, [1, 20], loader);
    const second = await cache.getOrSet(CACHE_NAMESPACE.publicProducts, [1, 20], loader);

    expect(first).toEqual({ items: ['a'], total: 1 });
    expect(second).toEqual({ items: ['a'], total: 1 });
    expect(loader).toHaveBeenCalledTimes(1);
  });

  it('treats different key parts as different entries', async () => {
    const loader = vi.fn().mockResolvedValueOnce('page-1').mockResolvedValueOnce('page-2');

    await expect(cache.getOrSet(CACHE_NAMESPACE.publicProducts, [1, 20], loader)).resolves.toBe(
      'page-1',
    );
    await expect(cache.getOrSet(CACHE_NAMESPACE.publicProducts, [2, 20], loader)).resolves.toBe(
      'page-2',
    );
    expect(loader).toHaveBeenCalledTimes(2);
  });

  it('keeps namespaces apart even when the key parts match', async () => {
    const loader = vi.fn().mockResolvedValueOnce('listing').mockResolvedValueOnce('detail');

    await cache.getOrSet(CACHE_NAMESPACE.publicProducts, ['x'], loader);
    await cache.getOrSet(CACHE_NAMESPACE.publicProductDetail, ['x'], loader);

    expect(loader).toHaveBeenCalledTimes(2);
  });

  it('stops serving an entry once the catalog generation is bumped', async () => {
    const loader = vi.fn().mockResolvedValueOnce('before').mockResolvedValueOnce('after');

    await expect(cache.getOrSet(CACHE_NAMESPACE.publicProducts, [1], loader)).resolves.toBe(
      'before',
    );

    await cache.invalidateCatalog();

    await expect(cache.getOrSet(CACHE_NAMESPACE.publicProducts, [1], loader)).resolves.toBe(
      'after',
    );
    expect(loader).toHaveBeenCalledTimes(2);
  });

  it('writes the entry with the TTL it was given', async () => {
    await cache.getOrSet(CACHE_NAMESPACE.vendorLiveCounts, ['v-1'], () => Promise.resolve(3), 120);

    expect(redis.setWithTtl).toHaveBeenCalledWith(expect.any(String), '3', 120);
  });

  it('serves the loader when Redis is unreachable', async () => {
    const offline = new CacheService(brokenRedis());
    const loader = vi.fn().mockResolvedValue('from-database');

    await expect(offline.getOrSet(CACHE_NAMESPACE.publicProducts, [1], loader)).resolves.toBe(
      'from-database',
    );
    expect(loader).toHaveBeenCalledTimes(1);
  });

  it('does not throw when invalidation cannot reach Redis', async () => {
    const offline = new CacheService(brokenRedis());

    await expect(offline.invalidateCatalog()).resolves.toBeUndefined();
  });
});
