import type { components, paths } from '@repo/api-contract';

export type CartDetailResponse = components['schemas']['CartDetailResponseDto'];
export type CartCountResponse = components['schemas']['CartCountResponseDto'];
export type CalculatedVendorGroup = CartDetailResponse['vendorGroups'][number];
export type CalculatedItemQuote = CalculatedVendorGroup['items'][number];
export type CalculatedSubOrderQuote = CalculatedVendorGroup['subOrderQuote'];
export type CalculatedCartSummary = CartDetailResponse['summary'];
export type UserAddressResponse = components['schemas']['UserAddressResponseDto'];
export type PlatformVoucherItem = components['schemas']['PlatformVoucherItemResponseDto'];
export type VendorVoucherItem = components['schemas']['VendorVoucherItemResponseDto'];

export interface AddToCartInput {
  variantId: string;
  quantity?: number;
  buyNow?: boolean;
}
export type UpdateCartItemInput = components['schemas']['UpdateCartItemDto'];
export type ToggleCartSelectionInput = components['schemas']['ToggleCartSelectionDto'];
export type ApplyVoucherInput = components['schemas']['ApplyVoucherDto'];
export type SetDeliveryAddressInput = components['schemas']['SetDeliveryAddressDto'];
export type CreateUserAddressInput = components['schemas']['CreateUserAddressDto'];
export type UpdateUserAddressInput = components['schemas']['UpdateUserAddressDto'];

export type CartApiPaths = paths;
