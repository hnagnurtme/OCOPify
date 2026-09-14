import { Injectable } from '@nestjs/common';

import type { HealthStatus } from '@repo/shared-types';

@Injectable()
export class HealthService {
  getStatus(): HealthStatus {
    return { service: 'api', status: 'ok' };
  }
}
