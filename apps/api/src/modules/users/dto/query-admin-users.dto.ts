import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';

import { USER_ROLES } from '@repo/shared-types';

const booleanQuery = z.enum(['true', 'false']).transform((val) => val === 'true');

/**
 * No `sortBy`: the list is always `created_at DESC`. A sort column from the
 * client would need an allow-list first (docs/rules/07-security.md C3).
 */
export const QueryAdminUsersSchema = z
  .object({
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(20),
    role: z.enum(USER_ROLES).optional(),
    isActive: booleanQuery.optional(),
    isEmailVerified: booleanQuery.optional(),
    vendorId: z.string().uuid().optional(),
    q: z.string().trim().max(100).optional(),
  })
  .strict();

export class QueryAdminUsersDto extends createZodDto(QueryAdminUsersSchema) {}
