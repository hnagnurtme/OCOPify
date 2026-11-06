import type { UserRole } from '@repo/shared-types';

/** Same floor as the reject / revise modals elsewhere on the admin surface. */
export const USER_ACTION_REASON_MIN_LENGTH = 5;

/**
 * Roles this screen may assign (DR-0011 Q-U2). Both require `vendor_id IS NULL`
 * (`ck_users_vendor_role`), so a move between them is a one-column change and
 * needs no `vendor_memberships` row. The vendor roles are managed from a
 * membership screen, not here.
 */
export const ASSIGNABLE_USER_ROLES = ['CUSTOMER', 'PLATFORM_ADMIN'] as const;
export type AssignableUserRole = (typeof ASSIGNABLE_USER_ROLES)[number];

/** True when `from -> to` is a move this screen is allowed to make. */
export function isAllowedRoleTransition(from: UserRole, to: UserRole): boolean {
  const assignable: readonly UserRole[] = ASSIGNABLE_USER_ROLES;
  return from !== to && assignable.includes(from) && assignable.includes(to);
}
