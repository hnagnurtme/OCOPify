import { createHash } from 'node:crypto';

import { Inject, Injectable, Logger } from '@nestjs/common';

import { RedisService } from '@/core/redis/index.js';

import {
  CACHE_KEY_PREFIX,
  CATALOG_TTL_SECONDS,
  CATALOG_VERSION_KEY,
  type CacheNamespace,
} from './cache.constants.js';

/** Anything that survives a JSON round trip unchanged. */
export type Cacheable = string | number | boolean | null;

/**
 * Read-through cache for the public catalog.
 *
 * Two rules hold everywhere in here:
 *
 * 1. **A cache fault is never a request fault.** Redis runs with
 *    `enableOfflineQueue: false`, so a command rejects the moment the socket is
 *    down instead of queueing. Every call below therefore falls through to the
 *    loader on error — a cache outage costs latency, never availability.
 * 2. **Only JSON-safe values go in.** A `Date` cached as JSON comes back as a
 *    string, so the second caller would get a different runtime type from the
 *    first. The response schemas this serves (`ProductCardSchema`,
 *    `ProductDetailSchema`) are strings, numbers, booleans and nulls only.
 */
@Injectable()
export class CacheService {
  private readonly logger = new Logger(CacheService.name);

  constructor(@Inject(RedisService) private readonly redis: RedisService) {}

  /**
   * Returns the cached value for `keyParts`, or runs `loader` and caches it.
   *
   * `loader` runs at most once per call and always runs when the cache cannot
   * answer, so a caller can treat this as a plain function call.
   */
  async getOrSet<T>(
    namespace: CacheNamespace,
    keyParts: readonly Cacheable[],
    loader: () => Promise<T>,
    ttlSeconds: number = CATALOG_TTL_SECONDS,
  ): Promise<T> {
    const key = await this.buildKey(namespace, keyParts);

    if (key !== undefined) {
      try {
        const hit = await this.redis.get(key);
        if (hit !== null) return JSON.parse(hit) as T;
      } catch (error) {
        this.logCacheFault('read', namespace, error);
      }
    }

    const value = await loader();

    if (key !== undefined) {
      try {
        await this.redis.setWithTtl(key, JSON.stringify(value), ttlSeconds);
      } catch (error) {
        this.logCacheFault('write', namespace, error);
      }
    }

    return value;
  }

  /**
   * Retires every cached catalog entry.
   *
   * Call this **after** the writing transaction commits. Bumping before the
   * commit lets a concurrent reader repopulate the new generation from
   * pre-commit rows, which pins the stale value in place for a full TTL —
   * exactly the outcome the bump was meant to prevent.
   */
  async invalidateCatalog(): Promise<void> {
    try {
      await this.redis.connectIfNeeded();
      await this.redis.increment(CATALOG_VERSION_KEY);
    } catch (error) {
      /* Swallowed on purpose: a failed bump leaves entries that expire on their
         own within CATALOG_TTL_SECONDS. Rethrowing would fail a write that has
         already committed, which trades bounded staleness for a lost response. */
      this.logCacheFault('invalidate', 'catalog', error);
    }
  }

  /**
   * `<prefix>:v<generation>:<namespace>:<digest>`.
   *
   * Returns `undefined` when the generation cannot be read, which is the signal
   * to bypass the cache entirely: guessing a generation risks serving an entry
   * that an earlier bump already retired.
   */
  private async buildKey(
    namespace: CacheNamespace,
    keyParts: readonly Cacheable[],
  ): Promise<string | undefined> {
    let version: string | null;
    try {
      /* Same reason as ConnectedRedisThrottlerStorage: with `lazyConnect` and
         `enableOfflineQueue: false`, a command issued before the socket is
         writable rejects outright instead of waiting. */
      await this.redis.connectIfNeeded();
      version = await this.redis.get(CATALOG_VERSION_KEY);
    } catch (error) {
      this.logCacheFault('version', namespace, error);
      return undefined;
    }

    // Never incremented yet: generation 0 is as valid as any other.
    const generation = version ?? '0';
    const digest = createHash('sha256').update(JSON.stringify(keyParts)).digest('hex').slice(0, 32);

    return `${CACHE_KEY_PREFIX}:v${generation}:${namespace}:${digest}`;
  }

  private logCacheFault(operation: string, namespace: string, error: unknown): void {
    this.logger.warn(
      `Cache ${operation} failed for ${namespace}, falling back to the database: ${
        error instanceof Error ? error.message : String(error)
      }`,
    );
  }
}
