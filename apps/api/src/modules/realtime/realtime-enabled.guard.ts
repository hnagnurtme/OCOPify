import { Inject, Injectable, type CanActivate } from '@nestjs/common';

import { AppConfig } from '@/config/index.js';
import { ServiceUnavailableError } from '@/core/errors/index.js';

/**
 * A guard rather than a check in the handler: an `@Sse()` handler runs after
 * the response is already piped to the event stream, too late for a clean 503.
 */
@Injectable()
export class RealtimeEnabledGuard implements CanActivate {
  constructor(@Inject(AppConfig) private readonly config: AppConfig) {}

  canActivate(): boolean {
    if (!this.config.realtimeEnabled) throw new ServiceUnavailableError('realtime');
    return true;
  }
}
