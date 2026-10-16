import { ArrowRight, MapPin, Shield, Store } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';

import { useFeaturedProducts } from '@/features/home/api';
import { formatVnd } from '@/features/home/components/shared';

export function FeaturedProductsSection() {
  const { t } = useTranslation('home');
  const { data: products = [], isLoading } = useFeaturedProducts({
    ocopStarRating: 5,
    limit: 3,
  });

  if (isLoading) {
    return (
      <section className="max-w-storefront mx-auto px-4 py-4 sm:px-6 sm:py-6 lg:px-8">
        <div className="rounded-overlay bg-sunken/50 h-80 w-full animate-pulse" />
      </section>
    );
  }

  if (products.length === 0) return null;

  return (
    <section className="max-w-storefront mx-auto px-4 py-4 sm:px-6 sm:py-6 lg:px-8">
      {/* Header matching Figma featured.png */}
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
        <div>
          <div className="text-label text-ocop-star flex items-center gap-1.5 font-bold uppercase tracking-wider">
            <Shield className="fill-ocop-star/20 text-ocop-star size-4" />
            <span>{t('featuredProducts.badge')}</span>
          </div>
          <h2 className="text-foreground text-title sm:text-display mt-1 font-black tracking-tight">
            {t('featuredProducts.title')}
          </h2>
        </div>

        <Link
          to="/catalog?star=5"
          className="text-primary text-body inline-flex items-center gap-1 font-bold transition-all hover:underline"
        >
          <span>{t('featuredProducts.viewRankings')}</span>
          <ArrowRight className="size-4" />
        </Link>
      </div>

      {/* 3 Large Featured Cards matching Figma */}
      <div className="mt-6 grid grid-cols-1 gap-6 md:grid-cols-3">
        {products.map((item) => {
          const thumbObj =
            item.thumbnail && typeof item.thumbnail === 'object' && 'url' in item.thumbnail
              ? (item.thumbnail as { url: string; altText?: string })
              : null;
          const originObj =
            item.origin && typeof item.origin === 'object' && 'provinceName' in item.origin
              ? (item.origin as { provinceName: string; regionName?: string })
              : null;

          return (
            <div
              key={item.id}
              className="border-border/70 bg-background shadow-xs hover:border-primary/40 rounded-overlay hover:shadow-floating group flex flex-col overflow-hidden border transition-all duration-300 hover:-translate-y-1"
            >
              {/* 16:9 Image Container */}
              <Link
                to={`/products/${item.slug}`}
                className="bg-muted relative aspect-video w-full overflow-hidden"
              >
                {thumbObj?.url ? (
                  <img
                    src={thumbObj.url}
                    alt={thumbObj.altText ?? item.name}
                    loading="lazy"
                    className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
                  />
                ) : (
                  <div className="text-primary bg-muted flex h-full w-full items-center justify-center">
                    <Shield className="size-12 opacity-30" />
                  </div>
                )}

                {/* Badge OCOP 5 Sao Quốc Gia matching Figma */}
                <div className="absolute left-3 top-3">
                  <span className="bg-ocop-star-light text-ocop-star-foreground shadow-2xs rounded-pill text-label border-ocop-star/80 inline-flex items-center gap-1 border px-3 py-1 font-bold">
                    {t('featuredProducts.starBadge')}
                  </span>
                </div>
              </Link>

              {/* Card Body */}
              <div className="flex flex-1 flex-col p-5">
                {/* Title */}
                <h3 className="text-foreground group-hover:text-primary text-body sm:text-heading line-clamp-1 font-bold transition-colors">
                  <Link to={`/products/${item.slug}`}>{item.name}</Link>
                </h3>

                {/* Excerpt / Summary */}
                <p className="text-muted-foreground text-label mt-1.5 line-clamp-2 leading-relaxed">
                  {item.summary || t('featuredProducts.defaultSummary')}
                </p>

                {/* Tags row matching Figma */}
                <div className="mt-3.5 flex flex-wrap items-center gap-2">
                  {originObj?.provinceName && (
                    <span className="border-border text-caption rounded-control text-foreground-secondary inline-flex items-center gap-1 border bg-white px-2.5 py-1 font-medium">
                      <MapPin className="text-primary size-3" />
                      <span>{originObj.provinceName}</span>
                    </span>
                  )}
                  {item.vendor.displayName && (
                    <span className="border-border text-caption rounded-control text-foreground-secondary inline-flex items-center gap-1 border bg-white px-2.5 py-1 font-medium">
                      <Store className="text-primary size-3" />
                      <span>{item.vendor.displayName}</span>
                    </span>
                  )}
                </div>

                {/* Price & CTA row */}
                <div className="border-border/60 mt-5 flex items-center justify-between border-t pt-4">
                  <div className="flex flex-col">
                    <span className="text-caption text-muted-foreground">
                      {t('featuredProducts.listedPrice')}
                    </span>
                    <span className="text-primary text-heading font-black">
                      {formatVnd(item.priceMinor)}
                    </span>
                  </div>

                  <Link
                    to={`/products/${item.slug}`}
                    className="bg-primary shadow-2xs hover:bg-primary-hover rounded-surface text-label px-4 py-2 font-bold text-white transition-colors"
                  >
                    {t('featuredProducts.viewDetail')}
                  </Link>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}
