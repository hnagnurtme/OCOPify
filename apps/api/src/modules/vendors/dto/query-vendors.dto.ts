import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';

export const QueryPublicVendorsSchema = z
  .object({
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(20),
    isFeatured: z
      .enum(['true', 'false'])
      .transform((val) => val === 'true')
      .optional(),
    provinceCode: z.string().trim().optional(),
    search: z.string().trim().max(100).optional(),
  })
  .strict();

export class QueryPublicVendorsDto extends createZodDto(QueryPublicVendorsSchema) {}

export const QueryAdminVendorsSchema = z
  .object({
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(20),
    operationalStatus: z.enum(['ONBOARDING', 'READY_FOR_SALE', 'OFFLINE']).optional(),
    isFeatured: z
      .enum(['true', 'false'])
      .transform((val) => val === 'true')
      .optional(),
    isActive: z
      .enum(['true', 'false'])
      .transform((val) => val === 'true')
      .optional(),
    search: z.string().trim().max(100).optional(),
  })
  .strict();

export class QueryAdminVendorsDto extends createZodDto(QueryAdminVendorsSchema) {}
