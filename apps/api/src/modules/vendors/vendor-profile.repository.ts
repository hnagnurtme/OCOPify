import { Injectable } from '@nestjs/common';
import { and, eq, isNull, sql } from 'drizzle-orm';
import { alias } from 'drizzle-orm/pg-core';

import { type Tx } from '@/core/database/drizzle.module.js';
import { auditLogs } from '@/core/database/schema/audit-logs.js';
import { mediaAssets } from '@/core/database/schema/media-assets.js';
import { provinces } from '@/core/database/schema/provinces.js';
import { regions } from '@/core/database/schema/regions.js';
import { vendors } from '@/core/database/schema/vendors.js';

import { type UpdateVendorSelfProfileDto } from './dto/vendor-profile.dto.js';

export type VendorEntity = typeof vendors.$inferSelect;
export type MediaAssetEntity = typeof mediaAssets.$inferSelect;
export type ProvinceEntity = typeof provinces.$inferSelect;
export type RegionEntity = typeof regions.$inferSelect;

export interface VendorProfileRow {
  vendor: VendorEntity;
  logoAsset: MediaAssetEntity | null;
  coverAsset: MediaAssetEntity | null;
  province: ProvinceEntity | null;
  region: RegionEntity | null;
  /** DR-0024 Q25: derived, never a column. */
  ocopStarRating: number | null;
}

/**
 * Reads of the shop's own record for the self-serve profile screen.
 *
 * A second repository over the same table, on purpose: `vendors.repository.ts`
 * belongs to the `contract` lane, and two lanes writing one file is the cost
 * this duplication buys off (`docs/ai/00-orchestration.md` §2).
 */
@Injectable()
export class VendorProfileRepository {
  private readonly logoAlias = alias(mediaAssets, 'profile_logo_asset');
  private readonly coverAlias = alias(mediaAssets, 'profile_cover_asset');

  /**
   * One row plus the four things the screen shows beside it.
   *
   * The OCOP star is a subquery, not a column: it is `MAX(star_rating)` over
   * the shop's published products' verified, in-force certificates, and
   * storing it would mean a second source of truth that goes stale the day a
   * certificate expires (DR-0024 Q25).
   */
  async findOwnProfile(vendorId: string, tx: Tx): Promise<VendorProfileRow | null> {
    const [row] = await tx
      .select({
        vendor: vendors,
        logoAsset: this.logoAlias,
        coverAsset: this.coverAlias,
        province: provinces,
        region: regions,
        ocopStarRating: sql<number | null>`(
          SELECT max(pc.star_rating)
          FROM public.product_certifications pc
          JOIN public.products p ON p.id = pc.product_id
          WHERE p.vendor_id = ${vendors.id}
            AND p.status = 'PUBLISHED'
            AND p.deleted_at IS NULL
            AND pc.status = 'VERIFIED'
            AND pc.is_current
            AND pc.deleted_at IS NULL
            AND pc.expires_at > now()
        )`,
      })
      .from(vendors)
      .leftJoin(this.logoAlias, eq(vendors.logoAssetId, this.logoAlias.id))
      .leftJoin(this.coverAlias, eq(vendors.coverAssetId, this.coverAlias.id))
      .leftJoin(provinces, eq(provinces.id, vendors.provinceId))
      .leftJoin(regions, eq(regions.id, provinces.regionId))
      .where(and(eq(vendors.id, vendorId), isNull(vendors.deletedAt)))
      .limit(1);

    return row ?? null;
  }

  /** The asset a shop wants to link, read in the same vendor-mode transaction. */
  async findOwnAsset(assetId: string, tx: Tx): Promise<MediaAssetEntity | null> {
    const [row] = await tx
      .select()
      .from(mediaAssets)
      .where(and(eq(mediaAssets.id, assetId), isNull(mediaAssets.deletedAt)))
      .limit(1);

    return row ?? null;
  }

  async updateOwnProfile(
    vendorId: string,
    dto: UpdateVendorSelfProfileDto,
    tx: Tx,
  ): Promise<VendorEntity | null> {
    const [updated] = await tx
      .update(vendors)
      .set({
        ...(dto.displayName === undefined ? {} : { displayName: dto.displayName }),
        ...(dto.hotline === undefined ? {} : { hotline: dto.hotline }),
        ...(dto.description === undefined ? {} : { description: dto.description }),
        ...(dto.addressProvince === undefined ? {} : { addressProvince: dto.addressProvince }),
        ...(dto.addressDistrict === undefined ? {} : { addressDistrict: dto.addressDistrict }),
        ...(dto.addressWard === undefined ? {} : { addressWard: dto.addressWard }),
        ...(dto.addressDetail === undefined ? {} : { addressDetail: dto.addressDetail }),
        ...(dto.logoAssetId === undefined ? {} : { logoAssetId: dto.logoAssetId }),
        ...(dto.coverAssetId === undefined ? {} : { coverAssetId: dto.coverAssetId }),
        updatedAt: new Date(),
      })
      .where(and(eq(vendors.id, vendorId), isNull(vendors.deletedAt)))
      .returning();

    return updated ?? null;
  }

  async audit(actorId: string, vendorId: string, action: string, tx: Tx): Promise<void> {
    await tx
      .insert(auditLogs)
      .values({ actorId, vendorId, resourceType: 'Vendor', resourceId: vendorId, action });
  }
}
