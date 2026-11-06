import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';

import { USER_ACTION_REASON_MIN_LENGTH } from '@/modules/users/user-rules.js';

export const UpdateUserStatusSchema = z
  .object({
    isActive: z.boolean(),
    reason: z.string().trim().min(USER_ACTION_REASON_MIN_LENGTH).max(500),
  })
  .strict();

export class UpdateUserStatusDto extends createZodDto(UpdateUserStatusSchema) {}
