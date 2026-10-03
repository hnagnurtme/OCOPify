import { createZodDto } from 'nestjs-zod';
import z from 'zod';

export const needInfoVendorApplicationSchema = z
  .object({
    message: z
      .string()
      .trim()
      .min(5, 'Nội dung yêu cầu bổ sung phải có ít nhất 5 ký tự')
      .max(1000, 'Nội dung không được vượt quá 1000 ký tự'),
    requestedChanges: z
      .object({
        fields: z.array(z.string()).optional(),
        documents: z.array(z.string()).optional(),
      })
      .optional(),
  })
  .strict();

export class NeedInfoVendorApplicationDto extends createZodDto(needInfoVendorApplicationSchema) {}
export const rejectVendorApplicationSchema = z
  .object({
    reason: z
      .string()
      .trim()
      .min(5, 'Lý do từ chối phải có ít nhất 5 ký tự')
      .max(1000, 'Lý do không được vượt quá 1000 ký tự'),
  })
  .strict();
export class RejectVendorApplicationDto extends createZodDto(rejectVendorApplicationSchema) {}
