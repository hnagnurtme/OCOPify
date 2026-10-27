import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';

export const VENDOR_CERTIFICATION_TYPES = [
  'FOOD_SAFETY',
  'ORGANIC',
  'VIETGAP',
  'HACCP',
  'ISO',
  'OTHER',
] as const;

export const VENDOR_CERTIFICATION_STATUSES = [
  'DRAFT',
  'PENDING',
  'VERIFIED',
  'REJECTED',
  'REVOKED',
] as const;

export const QueryVendorCertificationsSchema = z
  .object({
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(20),
    status: z.enum(VENDOR_CERTIFICATION_STATUSES).optional(),
    type: z.enum(VENDOR_CERTIFICATION_TYPES).optional(),
  })
  .strict();

export class QueryVendorCertificationsDto extends createZodDto(QueryVendorCertificationsSchema) {}

export const QueryAdminVendorCertificationsSchema = QueryVendorCertificationsSchema.extend({
  vendorId: z.string().uuid().optional(),
}).strict();

export class QueryAdminVendorCertificationsDto extends createZodDto(
  QueryAdminVendorCertificationsSchema,
) {}

/**
 * `status`, `isCurrent`, `verifiedByUserId` and `verifiedAt` are absent on
 * purpose: a new record always starts as a draft owned by the shop, and only
 * the platform may verify one. `.strict()` makes sending any of them a 400,
 * and `trg_vendor_certifications_vendor_insert_guard` is the database's own
 * copy of the same rule.
 */
export const CreateVendorCertificationSchema = z
  .object({
    certificationType: z.enum(VENDOR_CERTIFICATION_TYPES),
    certificateNumber: z.string().trim().min(1).max(100),
    issuingAuthority: z.string().trim().min(1).max(255),
    issuedAt: z.string().datetime({ offset: true }),
    expiresAt: z.string().datetime({ offset: true }),
    documentAssetId: z.string().uuid(),
  })
  .strict()
  .superRefine((value, ctx) => {
    if (Date.parse(value.expiresAt) <= Date.parse(value.issuedAt)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['expiresAt'],
        message: 'Hạn sử dụng phải sau ngày cấp',
      });
    }
  });

export class CreateVendorCertificationDto extends createZodDto(CreateVendorCertificationSchema) {}

export const UpdateVendorCertificationSchema = z
  .object({
    certificationType: z.enum(VENDOR_CERTIFICATION_TYPES).optional(),
    certificateNumber: z.string().trim().min(1).max(100).optional(),
    issuingAuthority: z.string().trim().min(1).max(255).optional(),
    issuedAt: z.string().datetime({ offset: true }).optional(),
    expiresAt: z.string().datetime({ offset: true }).optional(),
    documentAssetId: z.string().uuid().optional(),
  })
  .strict();

export class UpdateVendorCertificationDto extends createZodDto(UpdateVendorCertificationSchema) {}

export const RejectVendorCertificationSchema = z
  .object({
    rejectionReason: z.string().trim().min(1).max(1000),
  })
  .strict();

export class RejectVendorCertificationDto extends createZodDto(RejectVendorCertificationSchema) {}
