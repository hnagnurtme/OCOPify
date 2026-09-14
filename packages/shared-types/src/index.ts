export { defineAbilityFor, defineAnonymousAbility, USER_ROLES } from './auth/ability.js';
export type {
  Action,
  AppAbility,
  Subject,
  SubjectShapes,
  UserContext,
  UserRole,
} from './auth/ability.js';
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
