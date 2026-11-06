import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';

const NullableString = z.union([z.string(), z.null()]);

/** One legal scan with a short-lived read URL (`null` when signing failed). */
export const VendorLegalDocumentSchema = z.object({
  id: z.string(),
  documentType: z.enum(['BUSINESS_LICENSE', 'CCCD_FRONT', 'CCCD_BACK']),
  fileName: z.string(),
  mimeType: z.string(),
  signedUrl: NullableString,
});

/**
 * What a shop's owner sees on "Thông tin pháp lý": the legal half of the
 * application the platform accepted, read-only. The ID number is masked, as on
 * the applicant's own reads. `null` for a shop with no accepted application
 * (created by the platform directly), in which case the page falls back to the
 * legal fields of the shop record.
 */
export const VendorLegalProfileSchema = z.object({
  application: z.union([
    z.object({
      id: z.string(),
      entityType: z.string(),
      legalName: z.string(),
      taxId: z.string(),
      hotline: z.string(),
      legalRepName: z.string(),
      legalRepCccd: z.string(),
      addressProvince: z.string(),
      addressWard: z.string(),
      addressDetail: z.string(),
      reviewedAt: NullableString,
    }),
    z.null(),
  ]),
  documents: z.array(VendorLegalDocumentSchema),
});

export class VendorLegalProfileResponseDto extends createZodDto(
  z.object({ data: VendorLegalProfileSchema }),
) {}

export type VendorLegalProfile = z.infer<typeof VendorLegalProfileSchema>;
