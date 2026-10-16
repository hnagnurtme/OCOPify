import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';

/**
 * The province is required, not optional.
 *
 * There are roughly 3,300 wards nationwide; an unfiltered list would be a
 * payload nobody has a use for, and the address step always knows the province
 * before it asks for the ward.
 */
export const QueryWardsSchema = z
  .object({
    provinceCode: z.string().trim().min(1, 'Thiếu mã tỉnh/thành'),
  })
  .strict();

export class QueryWardsDto extends createZodDto(QueryWardsSchema) {}
