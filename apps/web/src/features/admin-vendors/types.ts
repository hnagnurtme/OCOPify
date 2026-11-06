import type { components, operations } from '@repo/api-contract';
import { VENDOR_OPERATIONAL_STATUSES, type VendorOperationalStatus } from '@repo/shared-types';

/*
 * Every shape starts at the generated contract. `openapi-typescript` renders a
 * nullable column as `T | unknown`, which collapses to `unknown`, so those
 * fields are restated as `T | null` and narrowed once in `normalize.ts`.
 * `operationalStatus` is a plain `string` in the contract (plan/03 §6.4); it is
 * narrowed with `.find()` over the constant list, never cast.
 */

export type RawAdminVendor = components['schemas']['AdminVendorDetailResponseDto']['data'];
type RawListMeta = components['schemas']['AdminVendorDetailPageResponseDto']['meta'];
export type ProvinceSummary =
  components['schemas']['ProvinceSummaryListResponseDto']['data'][number];

export type AdminVendorListParams = NonNullable<
  operations['AdminVendorsController_listVendors_v1']['parameters']['query']
>;

export { VENDOR_OPERATIONAL_STATUSES };
export type { VendorOperationalStatus };

export function toOperationalStatus(value: unknown): VendorOperationalStatus | undefined {
  return VENDOR_OPERATIONAL_STATUSES.find((status) => status === value);
}

/** Filters as they sit on the URL, already narrowed. `undefined` means "not filtered". */
export interface AdminVendorFilter {
  q: string | undefined;
  status: VendorOperationalStatus | undefined;
  active: boolean | undefined;
  featured: boolean | undefined;
}

export interface AdminVendorQuery extends AdminVendorFilter {
  page: number;
  limit: number;
}

export interface VendorImage {
  url: string;
  altText: string;
}

export interface VendorLocation {
  provinceCode: string;
  provinceName: string;
  regionCode: string;
  regionName: string;
}

type NullableField =
  | 'displayName'
  | 'entityType'
  | 'taxId'
  | 'hotline'
  | 'legalRepresentativeName'
  | 'addressProvince'
  | 'addressDistrict'
  | 'addressWard'
  | 'addressDetail'
  | 'description'
  | 'logo'
  | 'cover'
  | 'location';

export interface AdminVendor extends Omit<RawAdminVendor, NullableField | 'operationalStatus'> {
  displayName: string | null;
  entityType: string | null;
  taxId: string | null;
  hotline: string | null;
  legalRepresentativeName: string | null;
  addressProvince: string | null;
  addressDistrict: string | null;
  addressWard: string | null;
  addressDetail: string | null;
  description: string | null;
  /** `undefined` when the server sent a value outside the enum. */
  operationalStatus: VendorOperationalStatus | undefined;
  logo: VendorImage | null;
  cover: VendorImage | null;
  location: VendorLocation | null;
}

export interface AdminVendorList {
  items: AdminVendor[];
  meta: RawListMeta;
}
