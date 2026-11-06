export * from './auth/ability.js';
export * from './auth/session-context.js';
export * from './domain/enums.js';
export * from './domain/platform-knowledge.js';
export * from './domain/vendor-application.schema.js';

export { PROBLEM_CONTENT_TYPE } from './http/api-response.js';
export type {
  ApiResponse,
  InvalidParam,
  PaginationMeta,
  ProblemDetails,
} from './http/api-response.js';

export interface HealthStatus {
  service: string;
  status: 'ok';
}

export function createHealthStatus(service: string): HealthStatus {
  return { service, status: 'ok' };
}
