import type { BannerCta } from '@/features/home/types';

export interface BannerLink {
  href: string;
  /** `true` for a destination outside the app, which needs a plain anchor. */
  isExternal: boolean;
}

/**
 * Turns the CTA the admin saved (a type plus a slug the API verified is public)
 * into the storefront URL. `null` when the banner has no button or the slug is
 * empty, so a half-filled CTA never renders a dead link.
 */
export function resolveBannerLink(cta: BannerCta | null): BannerLink | null {
  if (cta === null) return null;
  const internal = (href: string): BannerLink => ({ href, isExternal: false });

  switch (cta.type) {
    case 'PRODUCT':
      return cta.productSlug === ''
        ? null
        : internal(`/products/${encodeURIComponent(cta.productSlug)}`);
    case 'VENDOR':
      return cta.vendorSlug === ''
        ? null
        : internal(`/vendors/${encodeURIComponent(cta.vendorSlug)}`);
    case 'STORY':
      return cta.storySlug === ''
        ? null
        : internal(`/stories/${encodeURIComponent(cta.storySlug)}`);
    case 'CATEGORY':
      return cta.categorySlug === ''
        ? null
        : internal(`/catalog?category=${encodeURIComponent(cta.categorySlug)}`);
    case 'CATALOG': {
      const params = new URLSearchParams();
      if (cta.categorySlug) params.set('category', cta.categorySlug);
      if (cta.regionCode) params.set('region', cta.regionCode);
      if (cta.provinceCode) params.set('province', cta.provinceCode);
      if (cta.ocopStarRating) params.set('star', String(cta.ocopStarRating));
      const query = params.toString();
      return internal(query === '' ? '/catalog' : `/catalog?${query}`);
    }
    case 'EXTERNAL':
      return { href: cta.externalUrl, isExternal: true };
  }
}
