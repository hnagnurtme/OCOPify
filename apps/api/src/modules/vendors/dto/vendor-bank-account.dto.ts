import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';

/**
 * Bounds from DR-0053 §2. Whitespace between digits is allowed so
 * "0123 4567 89" is accepted the way a bank statement prints it; the service
 * strips it before storing.
 */
export const RequestBankChangeSchema = z
  .object({
    bankCode: z.string().trim().min(1).max(20),
    accountNumber: z.string().regex(/^(?:\s*\d){6,19}\s*$/, 'Số tài khoản gồm 6 đến 19 chữ số'),
    accountHolder: z.string().trim().min(2).max(100),
  })
  .strict();

export class RequestBankChangeDto extends createZodDto(RequestBankChangeSchema) {}

export const VerifyBankChangeSchema = z
  .object({
    otp: z.string().regex(/^\d{6}$/, 'Mã OTP gồm 6 chữ số'),
  })
  .strict();

export class VerifyBankChangeDto extends createZodDto(VerifyBankChangeSchema) {}
