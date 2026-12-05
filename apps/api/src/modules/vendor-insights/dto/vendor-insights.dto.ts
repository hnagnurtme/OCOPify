import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';

/**
 * Optional half-open reporting window `[from, to)` in ISO-8601 with timezone
 * offset. Shop identity comes strictly from the authenticated JWT session.
 */
export const QueryVendorInsightsOverviewSchema = z
  .object({
    from: z.string().datetime({ offset: true }).optional(),
    to: z.string().datetime({ offset: true }).optional(),
  })
  .strict();

export class QueryVendorInsightsOverviewDto extends createZodDto(
  QueryVendorInsightsOverviewSchema,
) {}
