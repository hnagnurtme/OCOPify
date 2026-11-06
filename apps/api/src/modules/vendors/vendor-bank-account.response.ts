import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';

/** The account as shown: the number is always masked to its last four digits. */
export const BankAccountViewSchema = z.object({
  bankCode: z.string(),
  bankName: z.string(),
  bankShortName: z.string(),
  accountNumberMasked: z.string(),
  accountHolder: z.string(),
  activatedAt: z.string(),
});

/**
 * A change waiting for its OTP. `otpExpiresAt` is `null` once the code has
 * lapsed while the request is still open (the owner may ask for a new one);
 * `resendAvailableAt` is `null` when a resend is allowed now.
 */
export const PendingChangeViewSchema = z.object({
  bankCode: z.string(),
  bankName: z.string(),
  bankShortName: z.string(),
  accountNumberMasked: z.string(),
  accountHolder: z.string(),
  expiresAt: z.string(),
  otpExpiresAt: z.union([z.string(), z.null()]),
  resendAvailableAt: z.union([z.string(), z.null()]),
  /** Where the code went, e.g. `tr*****@gmail.com`. */
  deliveryHint: z.string(),
});

export const VendorBankAccountStateSchema = z.object({
  active: z.union([BankAccountViewSchema, z.null()]),
  pending: z.union([PendingChangeViewSchema, z.null()]),
});

export const VendorBankAccountActiveSchema = z.object({ active: BankAccountViewSchema });

export class VendorBankAccountStateResponseDto extends createZodDto(
  z.object({ data: VendorBankAccountStateSchema }),
) {}

export class PendingChangeViewResponseDto extends createZodDto(
  z.object({ data: PendingChangeViewSchema }),
) {}

export class VendorBankAccountActiveResponseDto extends createZodDto(
  z.object({ data: VendorBankAccountActiveSchema }),
) {}
