import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';

export const VendorProfileImageSchema = z.object({
  assetId: z.string(),
  url: z.string(),
  altText: z.string(),
  width: z.union([z.number(), z.null()]),
  height: z.union([z.number(), z.null()]),
});

/**
 * What a cooperative sees on "Thông tin cửa hàng".
 *
 * Split into what it may edit and what it may only read: the legal fields and
 * the platform's switches are shown because a chairperson needs to see them,
 * and refused by `UpdateVendorSelfProfileSchema` because changing them is not
 * this screen's business (plan/06 §4.3).
 */
export const VendorSelfProfileSchema = z.object({
  id: z.string(),
  slug: z.string(),
  name: z.string(),
  displayName: z.union([z.string(), z.null()]),
  hotline: z.union([z.string(), z.null()]),
  description: z.union([z.string(), z.null()]),
  addressProvince: z.union([z.string(), z.null()]),
  addressDistrict: z.union([z.string(), z.null()]),
  addressWard: z.union([z.string(), z.null()]),
  addressDetail: z.union([z.string(), z.null()]),
  logo: z.union([VendorProfileImageSchema, z.null()]),
  cover: z.union([VendorProfileImageSchema, z.null()]),

  /* Read-only below this line. */
  entityType: z.union([z.string(), z.null()]),
  taxId: z.union([z.string(), z.null()]),
  legalRepresentativeName: z.union([z.string(), z.null()]),
  operationalStatus: z.enum(['ONBOARDING', 'READY_FOR_SALE', 'OFFLINE']),
  isActive: z.boolean(),
  /**
   * The "Đang hoạt động" badge: `is_active AND operational_status =
   * 'READY_FOR_SALE'`, decided here so web and mobile cannot disagree
   * (DR-0024 Q23).
   */
  isOperating: z.boolean(),
  /**
   * `MAX(star_rating)` over the shop's published products' in-force OCOP
   * certificates, or `null` when none qualifies — in which case no badge is
   * drawn at all, never "0 sao" (DR-0024 Q25).
   */
  ocopStarRating: z.union([z.number(), z.null()]),
  updatedAt: z.string(),
});

export class VendorSelfProfileResponseDto extends createZodDto(
  z.object({ data: VendorSelfProfileSchema }),
) {}
