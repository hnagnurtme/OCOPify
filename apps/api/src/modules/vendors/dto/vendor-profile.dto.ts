import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';

/**
 * The shop's own edit of its storefront profile.
 *
 * This is an allow-list, not the complement of a deny-list: a column is
 * editable because it is written out below, and everything else is refused by
 * `.strict()` with a 400 rather than silently dropped (plan/06 §4.3).
 *
 * Deliberately absent, and why:
 *
 * - `slug` — already a public URL; changing it breaks every shared link.
 * - `name`, `taxId`, `legalRepresentativeName`, `entityType` — taken from the
 *   legal file the platform reviewed; changing them goes back through review.
 * - `operationalStatus`, `isActive` — the platform's switches
 *   (`PATCH admin/vendors/:id/operation`).
 * - `isFeatured`, `featuredSortOrder` — the platform's editorial choice.
 * - `followerCount`, `chatResponseRate`, `farmerCount`, `totalSoldCount` —
 *   derived counters.
 */
export const UpdateVendorSelfProfileSchema = z
  .object({
    displayName: z.string().trim().min(1).max(255).optional(),
    hotline: z.string().trim().max(20).nullable().optional(),
    description: z.string().trim().max(2000).nullable().optional(),
    addressProvince: z.string().trim().max(255).nullable().optional(),
    addressDistrict: z.string().trim().max(255).nullable().optional(),
    addressWard: z.string().trim().max(255).nullable().optional(),
    addressDetail: z.string().trim().max(500).nullable().optional(),
    /*
     * Branding images. The server checks that each asset belongs to this shop
     * and was uploaded for this purpose before it links it (plan/07 §5); the
     * client sends an id, never a visibility or a bucket.
     */
    logoAssetId: z.string().uuid().nullable().optional(),
    coverAssetId: z.string().uuid().nullable().optional(),
  })
  .strict();

export class UpdateVendorSelfProfileDto extends createZodDto(UpdateVendorSelfProfileSchema) {}
