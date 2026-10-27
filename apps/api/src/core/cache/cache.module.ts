import { Global, Module } from '@nestjs/common';

import { RedisModule } from '@/core/redis/index.js';

import { CacheService } from './cache.service.js';

/**
 * The read-through cache in front of the public catalog.
 *
 * Global for the same reason as `RedisModule`: a feature module should be able
 * to inject `CacheService` without re-importing plumbing, which is also what
 * stops it reaching for `RedisService` and inventing its own key scheme.
 */
@Global()
@Module({
  imports: [RedisModule],
  providers: [CacheService],
  exports: [CacheService],
})
export class CacheModule {}
