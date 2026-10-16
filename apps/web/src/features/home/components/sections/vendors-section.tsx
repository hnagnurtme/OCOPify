import { ArrowRight, MapPin, Star, Store } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';

import { useFeaturedVendors } from '@/features/home/api';

export function VendorsSection() {
  const { t } = useTranslation('home');
  const { data: vendors = [], isLoading } = useFeaturedVendors(3);

  if (isLoading) {
    return (
      <section className="max-w-storefront mx-auto px-4 py-4 sm:px-6 sm:py-6 lg:px-8">
        <div className="rounded-overlay bg-sunken/50 h-72 w-full animate-pulse" />
      </section>
    );
  }

  if (vendors.length === 0) return null;

  return (
    <section className="max-w-storefront mx-auto px-4 py-4 sm:px-6 sm:py-6 lg:px-8">
      {/* Header matching Figma vendors.png */}
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
        <div>
          <h2 className="text-foreground text-title sm:text-display font-black tracking-tight">
            {t('vendors.title')}
          </h2>
          <p className="text-muted-foreground text-label sm:text-body mt-1">
            {t('vendors.subtitle')}
          </p>
        </div>

        <Link
          to="/vendors"
          className="text-primary text-body inline-flex items-center gap-1 font-bold transition-all hover:underline"
        >
          <span>{t('vendors.viewAll')}</span>
          <ArrowRight className="size-4" />
        </Link>
      </div>

      {/* 3 Vendor Cards matching Figma */}
      <div className="mt-6 grid grid-cols-1 gap-6 md:grid-cols-3">
        {vendors.map((v) => {
          const logoUrl =
            v.logo &&
            typeof v.logo === 'object' &&
            'url' in v.logo &&
            typeof v.logo.url === 'string'
              ? v.logo.url
              : undefined;
          const coverUrl =
            v.cover &&
            typeof v.cover === 'object' &&
            'url' in v.cover &&
            typeof v.cover.url === 'string'
              ? v.cover.url
              : undefined;
          const provinceName =
            v.location &&
            typeof v.location === 'object' &&
            'provinceName' in v.location &&
            typeof v.location.provinceName === 'string'
              ? v.location.provinceName
              : null;

          const ratingAvg =
            typeof v.ratingAverage === 'number' ? v.ratingAverage : Number(v.ratingAverage);
          const hasRating = !Number.isNaN(ratingAvg) && ratingAvg > 0;

          return (
            <div
              key={v.id}
              className="border-border/80 shadow-xs hover:border-primary/40 rounded-overlay hover:shadow-floating group flex flex-col border bg-white p-5 transition-all duration-300 hover:-translate-y-1"
            >
              {/* Header with Circular Logo matching Figma */}
              <div className="flex items-center gap-3.5">
                <div className="border-border rounded-pill bg-background flex size-12 shrink-0 items-center justify-center overflow-hidden border">
                  {logoUrl ? (
                    <img src={logoUrl} alt={v.displayName} className="h-full w-full object-cover" />
                  ) : (
                    <Store className="text-primary size-6" />
                  )}
                </div>

                <div className="flex min-w-0 flex-col">
                  <h3 className="text-foreground group-hover:text-primary text-body truncate font-bold transition-colors">
                    <Link to={`/vendors/${v.slug}`}>{v.displayName}</Link>
                  </h3>
                  <div className="text-muted-foreground text-label mt-0.5 flex items-center gap-1.5">
                    <span className="flex items-center gap-1 truncate">
                      <MapPin className="text-primary size-3 shrink-0" />
                      <span className="truncate">{provinceName ?? 'Việt Nam'}</span>
                    </span>
                    {hasRating && (
                      <>
                        <span>•</span>
                        <span className="text-ocop-star flex shrink-0 items-center gap-0.5 font-semibold">
                          <Star className="size-3 fill-current" />
                          <span>
                            {ratingAvg.toFixed(1)} (
                            {t('vendors.ratingCount', { count: v.ratingCount })})
                          </span>
                        </span>
                      </>
                    )}
                  </div>
                </div>
              </div>

              {/* Dynamic Badges directly from backend DTO */}
              <div className="mt-4 flex flex-wrap items-center gap-2">
                <span className="bg-primary-light text-primary rounded-control text-label px-2.5 py-1 font-semibold">
                  {t('vendors.productsCount', { count: v.publishedProductCount })}
                </span>
                {v.fiveStarProductCount > 0 && (
                  <span className="bg-ocop-star-light text-ocop-star-foreground rounded-control text-label px-2.5 py-1 font-semibold">
                    {t('vendors.fiveStarCount', { count: v.fiveStarProductCount })}
                  </span>
                )}
              </div>

              {/* 3 Thumbnail Previews matching Figma */}
              <div className="mt-4 grid grid-cols-3 gap-2">
                {['preview-1', 'preview-2', 'preview-3'].map((slotId) => (
                  <div
                    key={slotId}
                    className="border-border/50 rounded-overlay bg-muted aspect-square overflow-hidden border"
                  >
                    {coverUrl ? (
                      <img
                        src={coverUrl}
                        alt="Preview"
                        className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
                      />
                    ) : (
                      <div className="text-muted-foreground flex h-full w-full items-center justify-center">
                        <Store className="size-5" />
                      </div>
                    )}
                  </div>
                ))}
              </div>

              {/* Bottom Action matching Figma */}
              <Link
                to={`/vendors/${v.slug}`}
                className="bg-background text-foreground hover:bg-primary-light hover:text-primary rounded-overlay text-label mt-4 flex w-full items-center justify-center gap-2 py-2.5 font-bold transition-colors"
              >
                <span>{t('vendors.viewStore')}</span>
                <Store className="size-4" />
              </Link>
            </div>
          );
        })}
      </div>
    </section>
  );
}
