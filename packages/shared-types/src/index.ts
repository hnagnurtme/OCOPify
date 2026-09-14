export interface ApiResponse<T> {
  data: T;
  meta?: Record<string, unknown>;
}

export interface ProblemDetails {
  type: string;
  title: string;
  status: number;
  detail?: string;
  instance?: string;
  code?: string;
  invalidParams?: { name: string; reason: string }[];
}

export interface HealthStatus {
  service: string;
  status: 'ok';
}

export function createHealthStatus(service: string): HealthStatus {
  return { service, status: 'ok' };
}
