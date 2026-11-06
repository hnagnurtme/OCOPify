import type { components, operations } from '@repo/api-contract';

export type AdminUserSummary = components['schemas']['AdminUserPageResponseDto']['data'][number];
export type AdminUserDetail = components['schemas']['AdminUserDetailResponseDto']['data'];
export type AdminUserMembership = AdminUserDetail['memberships'][number];
type AdminUserListMeta = components['schemas']['AdminUserPageResponseDto']['meta'];

export type AdminUserRole = AdminUserSummary['role'];
export type PlatformDesk = NonNullable<AdminUserSummary['platformDesk']>;

export interface AdminUserList {
  items: AdminUserSummary[];
  meta: AdminUserListMeta;
}

export type AdminUserListParams = NonNullable<
  operations['AdminUsersController_list_v1']['parameters']['query']
>;
export type UpdateUserStatusBody = components['schemas']['UpdateUserStatusDto'];
export type UpdateUserRoleBody = components['schemas']['UpdateUserRoleDto'];
export type UpdateUserDeskBody = components['schemas']['UpdateUserDeskDto'];

/**
 * What the desk `<select>` offers. `FULL` is the full admin, which the wire
 * carries as `platformDesk: null` (DR-0043); it is its own option so the choice
 * is explicit and never an omitted field (DR-0049).
 */
export const DESK_CHOICES = [
  'COMPLIANCE',
  'FINANCE',
  'DISPUTE',
  'FULL',
] as const satisfies readonly (PlatformDesk | 'FULL')[];
export type DeskChoice = (typeof DESK_CHOICES)[number];

export function toWireDesk(choice: DeskChoice): PlatformDesk | null {
  return choice === 'FULL' ? null : choice;
}

/** The four roles the list can be filtered by. */
export const USER_ROLES = [
  'PLATFORM_ADMIN',
  'VENDOR_ADMIN',
  'VENDOR_STAFF',
  'CUSTOMER',
] as const satisfies readonly AdminUserRole[];

/** Roles this screen may assign (DR-0011 Q-U2), straight from the request body type. */
export const ASSIGNABLE_ROLES = [
  'CUSTOMER',
  'PLATFORM_ADMIN',
] as const satisfies readonly UpdateUserRoleBody['role'][];

export type AssignableRole = (typeof ASSIGNABLE_ROLES)[number];

/** Same floor as the server (`USER_ACTION_REASON_MIN_LENGTH`) and the other admin modals. */
export const REASON_MIN_LENGTH = 5;
export const REASON_MAX_LENGTH = 500;

export function toUserRole(value: string | null): AdminUserRole | undefined {
  return USER_ROLES.find((role) => role === value);
}

export function isAssignableRole(role: AdminUserRole): role is AssignableRole {
  return ASSIGNABLE_ROLES.some((candidate) => candidate === role);
}

/** `true` / `false` in the URL; anything else is no filter. */
export function toBooleanParam(value: string | null): boolean | undefined {
  if (value === 'true') return true;
  if (value === 'false') return false;
  return undefined;
}

export interface AdminUserFilter {
  role?: AdminUserRole | undefined;
  isActive?: boolean | undefined;
  isEmailVerified?: boolean | undefined;
  vendorId?: string | undefined;
  q?: string | undefined;
}

export interface AdminUserQuery extends AdminUserFilter {
  page: number;
  limit: number;
}
