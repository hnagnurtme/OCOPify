import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';

import { PLATFORM_DESKS } from '@repo/shared-types';

import {
  ASSIGNABLE_USER_ROLES,
  USER_ACTION_REASON_MIN_LENGTH,
} from '@/modules/users/user-rules.js';

/**
 * The target role is limited to the two that carry no `vendor_id`
 * (DR-0011 Q-U2). A vendor role is refused here, at the edge, rather than by
 * `ck_users_vendor_role` deep in Postgres.
 *
 * `platformDesk` (DR-0049): promotion must say which desk, `null` meaning the
 * full admin, so nobody becomes a full admin by omission. Demotion clears the
 * desk, so a desk on a `CUSTOMER` target is refused. `.nullable()` and not a
 * union with `z.null()`: the contract generator turns that into `unknown`.
 */
export const UpdateUserRoleSchema = z
  .object({
    role: z.enum(ASSIGNABLE_USER_ROLES),
    platformDesk: z.enum(PLATFORM_DESKS).nullable().optional(),
    reason: z.string().trim().min(USER_ACTION_REASON_MIN_LENGTH).max(500),
  })
  .strict()
  .superRefine((val, ctx) => {
    if (val.role === 'PLATFORM_ADMIN' && val.platformDesk === undefined) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['platformDesk'],
        message: 'Phải chọn bàn khi bổ nhiệm quản trị sàn (null là quản trị tổng)',
      });
    }
    if (val.role === 'CUSTOMER' && val.platformDesk != null) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['platformDesk'],
        message: 'Hạ về khách hàng luôn xoá bàn, không nhận platformDesk',
      });
    }
  });

export class UpdateUserRoleDto extends createZodDto(UpdateUserRoleSchema) {}
