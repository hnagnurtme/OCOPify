import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';

export const QueryVendorCollectionsSchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(6),
});

export class QueryVendorCollectionsDto extends createZodDto(QueryVendorCollectionsSchema) {}

export const QueryVendorCollectionDetailSchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(8),
});

export class QueryVendorCollectionDetailDto extends createZodDto(
  QueryVendorCollectionDetailSchema,
) {}
