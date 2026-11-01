/**
 * Query keys as a factory (rule 04 §D3).
 *
 * Banners, vendors and sections are separate roots on purpose: a banner write must not
 * refetch the brand grid, and featuring a vendor must not refetch banners
 * (rule 04 §D4).
 */
export const adminStorefrontKeys = {
  banners: ['admin-storefront', 'banners'] as const,
  bannerDetail: (id: string) => [...adminStorefrontKeys.banners, 'detail', id] as const,
  vendors: ['admin-storefront', 'vendors'] as const,
  featuredVendors: () => [...adminStorefrontKeys.vendors, 'featured'] as const,
  vendorSearch: (search: string) => [...adminStorefrontKeys.vendors, 'search', search] as const,
  sections: ['admin-storefront', 'home-sections'] as const,
  productSearch: (search: string) => ['admin-storefront', 'products', 'search', search] as const,
} as const;
