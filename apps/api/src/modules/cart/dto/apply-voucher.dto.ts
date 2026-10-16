import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';

export const ApplyVoucherSchema = z.object({
  code: z
    .string()
    .nullable()
    .transform((val) => (val ? val.trim().toUpperCase() : null)),
});

export class ApplyVoucherDto extends createZodDto(ApplyVoucherSchema) {}
