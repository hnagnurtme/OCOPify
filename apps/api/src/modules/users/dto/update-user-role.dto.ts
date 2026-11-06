import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';

import {
  ASSIGNABLE_USER_ROLES,
  USER_ACTION_REASON_MIN_LENGTH,
} from '@/modules/users/user-rules.js';

/**
 * The target role is limited to the two that carry no `vendor_id`
 * (DR-0011 Q-U2). A vendor role is refused here, at the edge, rather than by
 * `ck_users_vendor_role` deep in Postgres.
 */
export const UpdateUserRoleSchema = z
  .object({
    role: z.enum(ASSIGNABLE_USER_ROLES),
    reason: z.string().trim().min(USER_ACTION_REASON_MIN_LENGTH).max(500),
  })
  .strict();

export class UpdateUserRoleDto extends createZodDto(UpdateUserRoleSchema) {}
