import { getHealthPath } from '@repo/api-contract';
import type { ApiResponse, HealthStatus } from '@repo/shared-types';

const apiUrl = 'http://localhost:3000';

export async function fetchHealth(): Promise<HealthStatus | undefined> {
  try {
    const response = await fetch(`${apiUrl}${getHealthPath()}`);
    if (!response.ok) return undefined;
    const payload: unknown = await response.json();
    return (payload as ApiResponse<HealthStatus>).data;
  } catch {
    return undefined;
  }
}
