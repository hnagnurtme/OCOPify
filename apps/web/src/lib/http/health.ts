import { getHealthPath } from '@repo/api-contract';
import type { ApiResponse, HealthStatus } from '@repo/shared-types';

const apiUrl = 'http://localhost:3000';

export async function getApiHealth(): Promise<HealthStatus> {
  const response = await fetch(new URL(getHealthPath(), apiUrl));

  if (!response.ok) {
    throw new Error('Health request failed.');
  }

  const payload: unknown = await response.json();
  return (payload as ApiResponse<HealthStatus>).data;
}
