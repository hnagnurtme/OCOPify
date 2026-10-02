import { createZodDto } from 'nestjs-zod/dto';
import { z } from 'zod';

import { APPLICATION_STATUSES } from '@repo/shared-types';

export const queryVendorApplicationsSchema = z.object({
  page: z.coerce.number().int().positive().default(1),
  limit: z.coerce.number().int().positive().max(100).default(20),
  status: z.enum(APPLICATION_STATUSES).optional(),
  search: z.string().trim().optional(),
});

export class QueryVendorApplicationsDto extends createZodDto(queryVendorApplicationsSchema) {}
