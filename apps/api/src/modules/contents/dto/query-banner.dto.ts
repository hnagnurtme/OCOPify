import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';

export const QueryBannerSchema = z.object({
  placement: z.literal('HOME_HERO').default('HOME_HERO'),
});

export class QueryBannerDto extends createZodDto(QueryBannerSchema) {}

export const QueryAdminBannersSchema = z.object({
  placement: z.literal('HOME_HERO').optional(),
  status: z.enum(['DRAFT', 'PUBLISHED', 'ARCHIVED']).optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

export class QueryAdminBannersDto extends createZodDto(QueryAdminBannersSchema) {}
