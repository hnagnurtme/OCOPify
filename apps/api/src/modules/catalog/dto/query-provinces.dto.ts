import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';

export const QueryProvincesSchema = z
  .object({
    regionCode: z.string().trim().optional(),
  })
  .strict();

export class QueryProvincesDto extends createZodDto(QueryProvincesSchema) {}
