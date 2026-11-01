import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';

export const VendorSuspensionSchema = z.object({
  id: z.string(),
  vendorId: z.string(),
  reason: z.string(),
  source: z.enum(['MANUAL']),
  startsAt: z.string(),
  /** The earliest moment the suspension may be lifted: `startsAt` + 7 days. */
  minLiftedAt: z.string(),
  liftedAt: z.union([z.string(), z.null()]),
  liftNote: z.union([z.string(), z.null()]),
  createdAt: z.string(),
});

export type VendorSuspensionView = z.infer<typeof VendorSuspensionSchema>;

/**
 * Lifting always succeeds once past the floor; reopening may not. The
 * conditions of `VendorsService.updateOperation` decide, and when one fails the
 * shop stays `OFFLINE`, no longer suspended, and `reopenBlockedReason` says why.
 */
export const VendorSuspensionLiftSchema = z.object({
  suspension: VendorSuspensionSchema,
  reopened: z.boolean(),
  operationalStatus: z.enum(['ONBOARDING', 'READY_FOR_SALE', 'OFFLINE']),
  reopenBlockedReason: z.union([z.string(), z.null()]),
});

export type VendorSuspensionLiftView = z.infer<typeof VendorSuspensionLiftSchema>;

export class VendorSuspensionResponseDto extends createZodDto(
  z.object({ data: VendorSuspensionSchema }),
) {}

export class VendorSuspensionLiftResponseDto extends createZodDto(
  z.object({ data: VendorSuspensionLiftSchema }),
) {}
