import type { HealthStatus } from '@repo/shared-types';

export type HealthState = { kind: 'healthy' } | { kind: 'unavailable' };

export function resolveHealthState(health: HealthStatus | undefined): HealthState {
  return health?.status === 'ok' ? { kind: 'healthy' } : { kind: 'unavailable' };
}
