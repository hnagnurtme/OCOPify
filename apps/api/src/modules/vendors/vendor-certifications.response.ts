import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';

import {
  VENDOR_CERTIFICATION_STATUSES,
  VENDOR_CERTIFICATION_TYPES,
} from './dto/vendor-certification.dto.js';

export const CERTIFICATION_VALIDITY_STATES = ['VALID', 'EXPIRING_SOON', 'EXPIRED'] as const;

export const VendorCertificationSchema = z.object({
  id: z.string(),
  vendorId: z.string(),
  vendorName: z.union([z.string(), z.null()]),
  certificationType: z.enum(VENDOR_CERTIFICATION_TYPES),
  certificateNumber: z.string(),
  issuingAuthority: z.string(),
  issuedAt: z.string(),
  expiresAt: z.string(),
  documentAssetId: z.string(),
  /** Signed, short-lived; the scan itself is never public (DR-0023). */
  documentUrl: z.union([z.string(), z.null()]),
  documentMimeType: z.union([z.string(), z.null()]),
  status: z.enum(VENDOR_CERTIFICATION_STATUSES),
  isCurrent: z.boolean(),
  /**
   * The three labels Figma draws — `Còn hiệu lực`, `Sắp hết hạn`,
   * `Hết hiệu lực` — derived here rather than in each client, so web and
   * mobile cannot disagree about the 30-day threshold (DR-0025 Q28).
   */
  validityState: z.enum(CERTIFICATION_VALIDITY_STATES),
  verifiedAt: z.union([z.string(), z.null()]),
  rejectionReason: z.union([z.string(), z.null()]),
  createdAt: z.string(),
  updatedAt: z.string(),
});

const PageMetaSchema = z.object({
  page: z.number().int(),
  limit: z.number().int(),
  total: z.number().int(),
  totalPages: z.number().int(),
});

export class VendorCertificationResponseDto extends createZodDto(
  z.object({ data: VendorCertificationSchema }),
) {}

export class VendorCertificationPageResponseDto extends createZodDto(
  z.object({
    data: z.array(VendorCertificationSchema),
    meta: PageMetaSchema.extend({
      /** Shown as a band at the top of the shop's screen. */
      expiringSoonCount: z.number().int().optional(),
    }),
  }),
) {}
