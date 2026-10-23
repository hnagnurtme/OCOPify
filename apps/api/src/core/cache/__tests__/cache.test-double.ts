import { vi } from 'vitest';

import type { CacheService } from '@/core/cache/index.js';

/**
 * A `CacheService` that always misses and records nothing.
 *
 * Service tests assert what a method reads out of the database, so the loader
 * has to run on every call; `cache.service.spec.ts` covers the hit path, the
 * generation bump and the Redis-is-down fallback on their own.
 */
export function passThroughCache(): CacheService {
  return {
    getOrSet: vi.fn(
      async (_namespace: unknown, _keyParts: unknown, loader: () => Promise<unknown>) => loader(),
    ),
    invalidateCatalog: vi.fn().mockResolvedValue(undefined),
  } as unknown as CacheService;
}
