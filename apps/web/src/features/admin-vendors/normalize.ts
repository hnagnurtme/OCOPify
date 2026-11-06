import type {
  AdminVendor,
  RawAdminVendor,
  VendorImage,
  VendorLocation,
} from '@/features/admin-vendors/types';
import { toOperationalStatus } from '@/features/admin-vendors/types';

/*
 * The one place a response enters the feature. Nullable columns arrive typed
 * `unknown`, so they are narrowed with a runtime check rather than a cast.
 */

function text(value: unknown): string | null {
  return typeof value === 'string' ? value : null;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function image(value: unknown): VendorImage | null {
  if (!isRecord(value)) return null;
  const { url, altText } = value;
  return typeof url === 'string' && url !== '' ? { url, altText: text(altText) ?? '' } : null;
}

function location(value: unknown): VendorLocation | null {
  if (!isRecord(value)) return null;
  const { provinceCode, provinceName, regionCode, regionName } = value;
  return typeof provinceCode === 'string' &&
    typeof provinceName === 'string' &&
    typeof regionCode === 'string' &&
    typeof regionName === 'string'
    ? { provinceCode, provinceName, regionCode, regionName }
    : null;
}

export function toAdminVendor(raw: RawAdminVendor): AdminVendor {
  return {
    ...raw,
    displayName: text(raw.displayName),
    entityType: text(raw.entityType),
    taxId: text(raw.taxId),
    hotline: text(raw.hotline),
    legalRepresentativeName: text(raw.legalRepresentativeName),
    addressProvince: text(raw.addressProvince),
    addressDistrict: text(raw.addressDistrict),
    addressWard: text(raw.addressWard),
    addressDetail: text(raw.addressDetail),
    description: text(raw.description),
    operationalStatus: toOperationalStatus(raw.operationalStatus),
    logo: image(raw.logo),
    cover: image(raw.cover),
    location: location(raw.location),
  };
}
