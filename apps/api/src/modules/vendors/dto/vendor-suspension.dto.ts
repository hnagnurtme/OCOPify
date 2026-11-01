import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';

/** Same ceiling as the refusal note of the onboarding review. */
export const VENDOR_SUSPENSION_TEXT_MAX = 1000;

/**
 * `POST admin/vendors/:id/suspension`. The reason is required: it is what the
 * audit trail and the owner's notice say (DR-0042 Lệch #13). There is no
 * `notifyOwner` switch — Q34 settled that the owner is always told.
 */
export const CreateVendorSuspensionSchema = z
  .object({
    reason: z.string().trim().min(1).max(VENDOR_SUSPENSION_TEXT_MAX),
  })
  .strict();

export class CreateVendorSuspensionDto extends createZodDto(CreateVendorSuspensionSchema) {}

/**
 * `DELETE admin/vendors/:id/suspension`. The note is optional: lifting is
 * already gated by the seven-day floor, and an empty body must still parse.
 */
export const LiftVendorSuspensionSchema = z
  .object({
    note: z.string().trim().max(VENDOR_SUSPENSION_TEXT_MAX).optional(),
  })
  .strict();

export class LiftVendorSuspensionDto extends createZodDto(LiftVendorSuspensionSchema) {}
