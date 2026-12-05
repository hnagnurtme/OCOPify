import { AlertTriangle, Star } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';

import { formatCompactMoney, formatCount, formatRateBps } from '@/features/vendor-dashboard/format';
import type { VendorInsightsOverview } from '@/features/vendor-dashboard/types';
import { Badge, Card, HorizontalRankChart, SegmentedControl, TEXT_LINK } from '@/shared/ui';

type ProductMetric = 'revenue' | 'quantity';

export interface VendorTopProductsCardProps {
  overview: VendorInsightsOverview | undefined;
  isLoading: boolean;
  isReadOnly?: boolean | undefined;
}

export function VendorTopProductsCard({
  overview,
  isLoading,
  isReadOnly = false,
}: VendorTopProductsCardProps) {
  const { t, i18n } = useTranslation('vendorDashboard');
  const language = i18n.language;
  const [metric, setMetric] = useState<ProductMetric>('revenue');

  const canViewRevenue = overview?.canViewRevenue === true;
  const effectiveMetric: ProductMetric = canViewRevenue ? metric : 'quantity';

  const sorted = [...(overview?.topProducts ?? [])].sort((left, right) => {
    if (effectiveMetric === 'revenue') {
      return (right.revenueMinor ?? 0) - (left.revenueMinor ?? 0);
    }
    return right.quantitySold - left.quantitySold;
  });

  return (
    <Card className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-heading text-foreground font-semibold">{t('topProducts.title')}</h2>
          <p className="text-muted-foreground text-label">{t('topProducts.subtitle')}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {canViewRevenue ? (
            <SegmentedControl
              aria-label={t('topProducts.title')}
              size="sm"
              value={effectiveMetric}
              onValueChange={setMetric}
              options={[
                { value: 'revenue', label: t('topProducts.metrics.revenue') },
                { value: 'quantity', label: t('topProducts.metrics.quantity') },
              ]}
            />
          ) : null}

          {!isReadOnly ? (
            <Link to="/vendor/products" className={TEXT_LINK}>
              {t('topProducts.manageInventory')}
            </Link>
          ) : null}
        </div>
      </div>

      {!isLoading && sorted.length === 0 ? (
        <p className="text-muted-foreground text-body py-8 text-center">{t('topProducts.empty')}</p>
      ) : (
        <HorizontalRankChart
          ariaLabel={t('topProducts.ariaLabel')}
          isLoading={isLoading && overview === undefined}
          items={sorted.map((item) => {
            const useMoney = effectiveMetric === 'revenue' && item.revenueMinor !== null;
            const shareBps =
              useMoney && item.revenueShareBps !== null
                ? item.revenueShareBps
                : item.quantityShareBps;

            return {
              id: `${item.productId}-${item.variantId}`,
              label: item.productName,
              ...(isReadOnly ? {} : { href: `/vendor/products/${item.productId}/edit` }),
              subtitle: `${item.variantName} · SKU ${item.sku} · ${t('topProducts.stockLabel', { stock: formatCount(language, item.stockQuantity) })}`,
              value: useMoney ? (item.revenueMinor ?? 0) : item.quantitySold,
              formattedValue: useMoney
                ? formatCompactMoney(language, item.revenueMinor ?? 0)
                : t('mix.unitsSold', { count: item.quantitySold }),
              secondaryText: `${formatRateBps(language, shareBps)} · ${t('topProducts.ordersCount', { count: item.orderCount })}`,
              trailingBadge: (
                <span className="inline-flex items-center gap-1">
                  {item.ocopStarRating !== null && item.ocopStarRating > 0 ? (
                    <Badge tone="neutral" size="sm" className="gap-0.5">
                      <Star className="text-ocop-star size-3 fill-current" aria-hidden="true" />
                      {t('mix.ocopTier', { stars: item.ocopStarRating })}
                    </Badge>
                  ) : null}
                  {item.isLowStock ? (
                    <Badge tone="warning" size="sm" className="gap-0.5">
                      <AlertTriangle className="size-3" aria-hidden="true" />
                      {item.daysOfCover !== null
                        ? t('topProducts.lowStockDays', { days: item.daysOfCover })
                        : t('topProducts.lowStockBadge')}
                    </Badge>
                  ) : null}
                </span>
              ),
            };
          })}
        />
      )}
    </Card>
  );
}
