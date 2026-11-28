import { Inject, Injectable } from '@nestjs/common';
import { Redis } from 'ioredis';

import { REDIS } from './redis.constants.js';

/**
 * The only way into Redis from outside `core`.
 *
 * Feature modules are barred from importing `ioredis` directly, so the set of
 * operations the application relies on stays visible in one file — and
 * swapping the client, or adding a namespace prefix, does not become a
 * repo-wide edit.
 */
@Injectable()
export class RedisService {
  private connectionPromise: Promise<void> | undefined;

  constructor(@Inject(REDIS) private readonly client: Redis) {}

  async get(key: string): Promise<string | null> {
    return this.client.get(key);
  }

  /**
   * Atomically reads and removes a key (Redis 6.2+ GETDEL).
   * Used for one-time OAuth state and exchange codes so concurrent callbacks
   * cannot replay the same code.
   */
  async getAndDelete(key: string): Promise<string | null> {
    return this.client.getdel(key);
  }

  /** Sets a key that expires on its own; nothing here is worth keeping forever. */
  async setWithTtl(key: string, value: string, ttlSeconds: number): Promise<void> {
    await this.client.set(key, value, 'EX', ttlSeconds);
  }

  /**
   * Atomically sets a key only if it does not already exist (SET ... EX NX).
   * Returns true when this caller acquired the slot, false when already set.
   */
  async setIfNotExistsWithTtl(key: string, value: string, ttlSeconds: number): Promise<boolean> {
    const result = await this.client.set(key, value, 'EX', ttlSeconds, 'NX');
    return result === 'OK';
  }

  async exists(key: string): Promise<boolean> {
    return (await this.client.exists(key)) === 1;
  }

  async delete(key: string): Promise<void> {
    await this.client.del(key);
  }

  /** Returns the new count, so a caller can act on the first increment. */
  async increment(key: string): Promise<number> {
    return this.client.incr(key);
  }

  /**
   * Atomically increments a key and ensures its TTL is set.
   * If the key is newly created (count === 1) or currently has no expiration (ttl === -1),
   * it sets the expiration to ttlSeconds.
   */
  async incrementWithTtl(key: string, ttlSeconds: number): Promise<number> {
    const luaScript = `
      local current = redis.call('INCR', KEYS[1])
      if current == 1 or redis.call('TTL', KEYS[1]) < 0 then
        redis.call('EXPIRE', KEYS[1], ARGV[1])
      end
      return current
    `;
    const result = await this.client.eval(luaScript, 1, key, ttlSeconds);
    return Number(result);
  }

  async ttl(key: string): Promise<number> {
    return this.client.ttl(key);
  }

  async expire(key: string, ttlSeconds: number): Promise<void> {
    await this.client.expire(key, ttlSeconds);
  }

  async ping(): Promise<void> {
    await this.connectIfNeeded();
    await this.client.ping();
  }

  async connectIfNeeded(): Promise<void> {
    if (this.connectionPromise !== undefined) {
      await this.connectionPromise;
      return;
    }

    if (this.client.status !== 'wait') return;

    const connection = this.client.connect();
    this.connectionPromise = connection;

    try {
      await connection;
    } finally {
      if (this.connectionPromise === connection) this.connectionPromise = undefined;
    }
  }
}
