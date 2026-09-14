export type HealthState = { kind: 'healthy' } | { kind: 'unavailable' };

import type { HealthStatus } from '@repo/shared-types';

export function resolveHealthState(health: HealthStatus | undefined): HealthState {
  return health?.status === 'ok' ? { kind: 'healthy' } : { kind: 'unavailable' };
}
