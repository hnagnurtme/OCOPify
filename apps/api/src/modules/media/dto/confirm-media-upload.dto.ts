import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';

export const ConfirmMediaUploadSchema = z
  .object({
    width: z.number().int().positive().optional(),
    height: z.number().int().positive().optional(),
  })
  .strict();

export class ConfirmMediaUploadDto extends createZodDto(ConfirmMediaUploadSchema) {}
