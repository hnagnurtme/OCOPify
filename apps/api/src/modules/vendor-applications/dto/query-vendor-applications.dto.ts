import { createZodDto } from 'nestjs-zod/dto';
import { z } from 'zod';

import { APPLICATION_STATUSES } from '@repo/shared-types';

/** `YYYY-MM-DD`, the same wire format the application schema uses for dates. */
const isoDay = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Ngày phải có dạng YYYY-MM-DD')
  .optional();

export const queryVendorApplicationsSchema = z.object({
  page: z.coerce.number().int().positive().default(1),
  limit: z.coerce.number().int().positive().max(100).default(20),
  status: z.enum(APPLICATION_STATUSES).optional(),
  search: z.string().trim().optional(),

  /*
   * A submission window, inclusive at both ends. A reviewer asked "what came in
   * last week" needs the range on the server: filtering a page of twenty rows
   * in the browser answers a different question.
   */
  submittedFrom: isoDay,
  submittedTo: isoDay,

  /**
   * Only the hồ sơ whose review clock has run out and that still await a
   * decision. It is a server-side filter because `reviewDueAt` is compared
   * against the server's clock — a browser with a wrong date must not be able
   * to hide a breach or invent one.
   */
  overdueOnly: z
    .union([z.boolean(), z.enum(['true', 'false'])])
    .transform((value) => value === true || value === 'true')
    .optional(),
});

export class QueryVendorApplicationsDto extends createZodDto(queryVendorApplicationsSchema) {}
