import type { z } from 'zod';

import type { MediaAssetEntity, VendorProfileRow } from './vendor-profile.repository.js';
import type {
  VendorProfileImageSchema,
  VendorSelfProfileSchema,
} from './vendor-profile.response.js';

export type VendorProfileImage = z.infer<typeof VendorProfileImageSchema>;
export type VendorSelfProfile = z.infer<typeof VendorSelfProfileSchema>;

function toImage(
  asset: MediaAssetEntity | null,
  url: string | undefined,
  altText: string,
): VendorProfileImage | null {
  if (asset === null || url === undefined) return null;
  return { assetId: asset.id, url, altText, width: asset.width, height: asset.height };
}

export function toVendorSelfProfile(
  row: VendorProfileRow,
  logoUrl?: string,
  coverUrl?: string,
): VendorSelfProfile {
  const displayName = row.vendor.displayName ?? row.vendor.name;

  return {
    id: row.vendor.id,
    slug: row.vendor.slug,
    name: row.vendor.name,
    displayName: row.vendor.displayName,
    hotline: row.vendor.hotline,
    description: row.vendor.description,
    addressProvince: row.vendor.addressProvince,
    addressDistrict: row.vendor.addressDistrict,
    addressWard: row.vendor.addressWard,
    addressDetail: row.vendor.addressDetail,
    logo: toImage(row.logoAsset, logoUrl, displayName),
    cover: toImage(row.coverAsset, coverUrl, displayName),
    entityType: row.vendor.entityType,
    taxId: row.vendor.taxId,
    legalRepresentativeName: row.vendor.legalRepresentativeName,
    operationalStatus: row.vendor.operationalStatus,
    isActive: row.vendor.isActive,
    isOperating: row.vendor.isActive && row.vendor.operationalStatus === 'READY_FOR_SALE',
    ocopStarRating: row.ocopStarRating,
    updatedAt: row.vendor.updatedAt.toISOString(),
  };
}
