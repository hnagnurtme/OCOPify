import type { Redis } from 'ioredis';
import { describe, expect, it, vi } from 'vitest';

import { RedisService } from '@/core/redis/redis.service.js';

interface RedisClientFixture {
  status: string;
  connect: ReturnType<typeof vi.fn>;
  ping: ReturnType<typeof vi.fn>;
  eval: ReturnType<typeof vi.fn>;
  ttl: ReturnType<typeof vi.fn>;
}

function makeClient(status: string): RedisClientFixture {
  return {
    status,
    connect: vi.fn().mockResolvedValue(undefined),
    ping: vi.fn().mockResolvedValue('PONG'),
    eval: vi.fn().mockResolvedValue(1),
    ttl: vi.fn().mockResolvedValue(60),
  };
}

describe('RedisService', () => {
  it('waits for a lazy Redis connection before the first health ping', async () => {
    const client = makeClient('wait');
    const service = new RedisService(client as unknown as Redis);

    await service.ping();

    expect(client.connect).toHaveBeenCalledOnce();
    expect(client.ping).toHaveBeenCalledOnce();
    expect(client.connect.mock.invocationCallOrder[0]).toBeLessThan(
      client.ping.mock.invocationCallOrder[0] ?? Number.POSITIVE_INFINITY,
    );
  });

  it('shares the initial connection while concurrent health probes wait', async () => {
    let resolveConnection: (() => void) | undefined;
    const connection = new Promise<void>((resolve) => {
      resolveConnection = resolve;
    });
    const client = makeClient('wait');
    client.connect.mockReturnValue(connection);
    const service = new RedisService(client as unknown as Redis);

    const firstPing = service.ping();
    const secondPing = service.ping();
    resolveConnection?.();
    await Promise.all([firstPing, secondPing]);

    expect(client.connect).toHaveBeenCalledOnce();
    expect(client.ping).toHaveBeenCalledTimes(2);
  });

  it('executes Lua script atomically in incrementWithTtl and returns numeric count', async () => {
    const client = makeClient('ready');
    client.eval.mockResolvedValue(5);
    const service = new RedisService(client as unknown as Redis);

    const count = await service.incrementWithTtl('ratelimit:key', 60);

    expect(count).toBe(5);
    expect(client.eval).toHaveBeenCalledWith(
      expect.stringContaining("redis.call('INCR', KEYS[1])"),
      1,
      'ratelimit:key',
      60,
    );
  });

  it('queries ttl via client.ttl', async () => {
    const client = makeClient('ready');
    client.ttl.mockResolvedValue(42);
    const service = new RedisService(client as unknown as Redis);

    const remaining = await service.ttl('some:key');

    expect(remaining).toBe(42);
    expect(client.ttl).toHaveBeenCalledWith('some:key');
  });
});
