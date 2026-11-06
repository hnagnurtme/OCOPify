import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';

import { PLATFORM_DESKS, USER_ROLES } from '@repo/shared-types';

/**
 * Whitelist shapes: a column added to `users` next year does not reach the
 * client until someone adds it here. `passwordHash` has no field on purpose.
 */
export const AdminUserSummarySchema = z.object({
  id: z.string().uuid(),
  email: z.string(),
  fullName: z.string(),
  /** Always masked; the full number is one audited call away (`reveal-phone`). */
  phoneMasked: z.string().nullable(),
  role: z.enum(USER_ROLES),
  /** `null` on a `PLATFORM_ADMIN` is the full admin (DR-0043). */
  platformDesk: z.enum(PLATFORM_DESKS).nullable(),
  vendorId: z.string().uuid().nullable(),
  vendorName: z.string().nullable(),
  isActive: z.boolean(),
  isEmailVerified: z.boolean(),
  createdAt: z.string(),
  deletedAt: z.string().nullable(),
});

export const AdminUserMembershipSchema = z.object({
  vendorId: z.string().uuid(),
  vendorName: z.string(),
  role: z.enum(['OWNER', 'ADMIN', 'STAFF']),
  status: z.enum(['ACTIVE', 'SUSPENDED', 'REVOKED']),
});

export const AdminUserDetailSchema = AdminUserSummarySchema.extend({
  updatedAt: z.string(),
  memberships: z.array(AdminUserMembershipSchema),
});

export const RevealedPhoneSchema = z.object({
  phoneNumber: z.string().nullable(),
});

export type AdminUserSummary = z.infer<typeof AdminUserSummarySchema>;
export type AdminUserMembership = z.infer<typeof AdminUserMembershipSchema>;
export type AdminUserDetail = z.infer<typeof AdminUserDetailSchema>;
export type RevealedPhone = z.infer<typeof RevealedPhoneSchema>;

export class AdminUserPageResponseDto extends createZodDto(
  z.object({
    data: z.array(AdminUserSummarySchema),
    meta: z.object({
      page: z.number().int(),
      limit: z.number().int(),
      total: z.number().int(),
      totalPages: z.number().int(),
    }),
  }),
) {}

export class AdminUserDetailResponseDto extends createZodDto(
  z.object({ data: AdminUserDetailSchema }),
) {}

export class RevealedPhoneResponseDto extends createZodDto(
  z.object({ data: RevealedPhoneSchema }),
) {}
