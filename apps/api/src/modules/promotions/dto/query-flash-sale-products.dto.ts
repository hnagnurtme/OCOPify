import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';

/** Query lấy danh sách sản phẩm trong Flash Sale cho Storefront (GET /flash-sales/:id/products) */
export const QueryFlashSaleProductsSchema = z
  .object({
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(20),
  })
  .strict();

export class QueryFlashSaleProductsDto extends createZodDto(QueryFlashSaleProductsSchema) {}

/** Query quản trị danh sách Flash Sales cho Admin (GET /admin/flash-sales) */
export const QueryAdminFlashSalesSchema = z
  .object({
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(20),
    search: z.string().trim().max(100).optional(),
    status: z.enum(['DRAFT', 'PUBLISHED', 'ARCHIVED']).optional(),
  })
  .strict();

export class QueryAdminFlashSalesDto extends createZodDto(QueryAdminFlashSalesSchema) {}
