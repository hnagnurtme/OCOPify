import { ChevronDown, Loader2 } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { useInfiniteRecommendations } from '@/features/home/api';
import { ProductCard } from '@/features/home/components/shared';
import { cn } from '@/lib/utils';

export function RecommendationsSection() {
  const { t } = useTranslation('home');
  const [activeTab, setActiveTab] = useState<
    'all' | 'best_seller' | 'rated_5' | 'fast_delivery' | 'ocop_5'
  >('all');

  const { data, isLoading, isFetchingNextPage, hasNextPage, fetchNextPage } =
    useInfiniteRecommendations(10);

  const allProducts = data?.pages.flatMap((page) => page.data) ?? [];

  const tabs = [
    { id: 'all', label: t('recommendations.tabAll') },
    { id: 'best_seller', label: t('recommendations.tabBestSeller') },
    { id: 'rated_5', label: t('recommendations.tabRated5') },
    { id: 'fast_delivery', label: t('recommendations.tabFastDelivery') },
    { id: 'ocop_5', label: t('recommendations.tabOcop5') },
  ] as const;

  // Filter products locally if user clicks Quick Filter Tabs
  const filteredProducts = allProducts.filter((prod) => {
    if (activeTab === 'ocop_5') return prod.ocopStarRating === 5;
    return true;
  });

  if (isLoading) {
    return (
      <section className="max-w-storefront mx-auto px-4 py-4 sm:px-6 sm:py-6 lg:px-8">
        <div className="rounded-overlay bg-sunken/50 h-72 w-full animate-pulse" />
      </section>
    );
  }

  if (allProducts.length === 0) return null;

  return (
    <section className="max-w-storefront mx-auto px-4 py-4 sm:px-6 sm:py-6 lg:px-8">
      {/* Header with Title & Quick Filter Tabs matching Figma recommendations.png */}
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <h2 className="text-foreground text-title sm:text-display font-black tracking-tight">
            {t('recommendations.title')}
          </h2>
          <p className="text-muted-foreground text-label sm:text-body mt-1">
            {t('recommendations.subtitle')}
          </p>
        </div>

        {/* Quick Filter Tabs matching Figma */}
        <div className="flex flex-wrap items-center gap-2">
          {tabs.map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => {
                setActiveTab(tab.id);
              }}
              className={cn(
                'rounded-pill text-label cursor-pointer px-4 py-1.5 font-semibold transition-all',
                activeTab === tab.id
                  ? 'bg-primary shadow-2xs text-white'
                  : 'border-border text-muted-foreground hover:text-foreground hover:border-border-strong border bg-white',
              )}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* 5-Column Grid matching Figma */}
      <div className="mt-6 grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5">
        {filteredProducts.map((prod) => (
          <ProductCard key={prod.id} product={prod} trackingSource="HOME_RECOMMENDATIONS" />
        ))}
      </div>

      {/* Bottom Center Load More Button */}
      {hasNextPage && (
        <div className="mt-8 flex justify-center">
          <button
            type="button"
            onClick={() => {
              void fetchNextPage();
            }}
            disabled={isFetchingNextPage}
            className="border-border text-foreground shadow-2xs hover:border-primary/40 rounded-overlay text-label sm:text-body hover:bg-background inline-flex cursor-pointer items-center gap-2 border bg-white px-8 py-3 font-semibold transition-all disabled:opacity-50"
          >
            {isFetchingNextPage ? (
              <>
                <Loader2 className="text-primary size-4 animate-spin" />
                <span>{t('recommendations.loadingMore')}</span>
              </>
            ) : (
              <>
                <span>{t('recommendations.loadMore')}</span>
                <ChevronDown className="size-4" />
              </>
            )}
          </button>
        </div>
      )}
    </section>
  );
}
