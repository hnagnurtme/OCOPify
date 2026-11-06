import { USER_ROLES, type UserRole } from '@repo/shared-types';

import type { AdminUserDetail, AdminUserMembership, AdminUserSummary } from './users.response.js';

/**
 * A `users` row joined to its shop name, selected column by column. It has no
 * `passwordHash` member, so nothing downstream can leak it by accident.
 */
export interface AdminUserRow {
  id: string;
  email: string;
  fullName: string;
  phoneNumber: string | null;
  role: AdminUserSummary['role'];
  platformDesk: AdminUserSummary['platformDesk'];
  vendorId: string | null;
  vendorName: string | null;
  isActive: boolean;
  isEmailVerified: boolean;
  createdAt: Date;
  updatedAt: Date;
  deletedAt: Date | null;
}

/** `users.role` is text plus a CHECK, so the driver types it `string`; narrow it without a cast. */
export function toUserRole(value: string): UserRole {
  const role = USER_ROLES.find((candidate) => candidate === value);
  if (role === undefined) throw new Error(`Unexpected users.role value "${value}"`);
  return role;
}

/**
 * Keeps the first three and last two digits: `0901234567` -> `090•••••67`.
 * Masked here, on the server: masking in the browser would mean the real value
 * already crossed the wire and sits in the response cache
 * (plan/04-admin-users.md §8.3). Mirrors `maskCccd`.
 */
export function maskPhone(phone: string | null): string | null {
  if (phone === null) return null;
  const digits = phone.trim();
  if (digits.length < 6) return '•••';
  return `${digits.slice(0, 3)}${'•'.repeat(digits.length - 5)}${digits.slice(-2)}`;
}

/** Field by field, never `{ ...row }`: a new column must be added here on purpose. */
export function toAdminUserSummary(row: AdminUserRow): AdminUserSummary {
  return {
    id: row.id,
    email: row.email,
    fullName: row.fullName,
    phoneMasked: maskPhone(row.phoneNumber),
    role: row.role,
    platformDesk: row.platformDesk,
    vendorId: row.vendorId,
    vendorName: row.vendorName,
    isActive: row.isActive,
    isEmailVerified: row.isEmailVerified,
    createdAt: row.createdAt.toISOString(),
    deletedAt: row.deletedAt === null ? null : row.deletedAt.toISOString(),
  };
}

export function toAdminUserDetail(
  row: AdminUserRow,
  memberships: AdminUserMembership[],
): AdminUserDetail {
  return {
    ...toAdminUserSummary(row),
    updatedAt: row.updatedAt.toISOString(),
    memberships,
  };
}
