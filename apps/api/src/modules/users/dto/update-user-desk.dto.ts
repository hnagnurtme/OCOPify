import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';

import { PLATFORM_DESKS } from '@repo/shared-types';

import { USER_ACTION_REASON_MIN_LENGTH } from '@/modules/users/user-rules.js';

/** `platformDesk: null` is the full admin (DR-0043); it is required, never omitted. */
export const UpdateUserDeskSchema = z
  .object({
    platformDesk: z.enum(PLATFORM_DESKS).nullable(),
    reason: z.string().trim().min(USER_ACTION_REASON_MIN_LENGTH).max(500),
  })
  .strict();

export class UpdateUserDeskDto extends createZodDto(UpdateUserDeskSchema) {}
