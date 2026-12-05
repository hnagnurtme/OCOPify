import { MapPin, Star } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { formatCompactMoney, formatCount, formatRateBps } from '@/features/admin-dashboard/format';
import type { DashboardAnalytics } from '@/features/admin-dashboard/types';
import { Badge, Card, HorizontalRankChart, SegmentedControl } from '@/shared/ui';

type LeaderboardTab = 'products' | 'vendors';

export interface AdminLeaderboardsRowProps {
  analytics: DashboardAnalytics | undefined;
  isLoading: boolean;
}

export function AdminLeaderboardsRow({ analytics, isLoading }: AdminLeaderboardsRowProps) {
  const { t, i18n } = useTranslation('adminDashboard');
  const language = i18n.language;
  const [boardTab, setBoardTab] = useState<LeaderboardTab>('products');

  const leaderboardItems =
    boardTab === 'products'
      ? (analytics?.topProducts ?? []).map((item) => ({
          id: item.productId,
          label: item.productName,
          href: `/admin/products/${item.productId}`,
          subtitle: `${item.vendorName} · ${item.provinceName}`,
          value: item.gmvMinor,
          formattedValue: formatCompactMoney(language, item.gmvMinor),
          secondaryText: `${formatRateBps(language, item.gmvShareBps)} · ${t('analytics.unitsOnly', { units: formatCount(language, item.quantitySold) })}`,
          trailingBadge:
            item.ocopStarRating !== null && item.ocopStarRating > 0 ? (
              <Badge tone="neutral" size="sm" className="gap-0.5">
                <Star className="text-ocop-star size-3 fill-current" aria-hidden="true" />
                {t('analytics.ocopTier', { stars: item.ocopStarRating })}
              </Badge>
            ) : undefined,
        }))
      : (analytics?.topVendors ?? []).map((item) => ({
          id: item.vendorId,
          label: item.vendorName,
          href: `/admin/vendors/${item.vendorId}`,
          subtitle: `${item.provinceName} · ${t('analytics.commissionInline', { amount: formatCompactMoney(language, item.commissionMinor) })}`,
          value: item.gmvMinor,
          formattedValue: formatCompactMoney(language, item.gmvMinor),
          secondaryText: `${formatRateBps(language, item.gmvShareBps)} · ${t('analytics.ordersOnly', { count: item.completedOrderCount })}`,
        }));

  const regionalItems = (analytics?.regionalBreakdown ?? []).map((item) => ({
    id: item.provinceId,
    label: item.provinceName,
    href: `/admin/vendors?province=${encodeURIComponent(item.provinceCode)}`,
    subtitle: `${item.regionName} · ${t('analytics.vendorsAndUnits', {
      vendors: formatCount(language, item.vendorCount),
      units: formatCount(language, item.quantitySold),
    })}`,
    value: item.gmvMinor,
    formattedValue: formatCompactMoney(language, item.gmvMinor),
    secondaryText: formatRateBps(language, item.gmvShareBps),
    adornment: (
      <span className="bg-primary-light text-primary rounded-inner flex size-6 shrink-0 items-center justify-center">
        <MapPin className="size-3.5" aria-hidden="true" />
      </span>
    ),
  }));

  return (
    <div className="grid gap-4 xl:grid-cols-2">
      <Card className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-heading text-foreground font-semibold">
              {t('analytics.leaderboards.title')}
            </h2>
            <p className="text-muted-foreground text-label">
              {t('analytics.leaderboards.subtitle')}
            </p>
          </div>

          <SegmentedControl
            aria-label={t('analytics.leaderboards.title')}
            size="sm"
            value={boardTab}
            onValueChange={setBoardTab}
            options={[
              { value: 'products', label: t('analytics.leaderboards.tabs.products') },
              { value: 'vendors', label: t('analytics.leaderboards.tabs.vendors') },
            ]}
          />
        </div>

        {!isLoading && leaderboardItems.length === 0 ? (
          <p className="text-muted-foreground text-body py-8 text-center">
            {t('analytics.emptyPeriod')}
          </p>
        ) : (
          <HorizontalRankChart
            ariaLabel={t('analytics.leaderboards.ariaLabel')}
            isLoading={isLoading && analytics === undefined}
            items={leaderboardItems}
          />
        )}
      </Card>

      <Card className="flex flex-col gap-3">
        <div>
          <h2 className="text-heading text-foreground font-semibold">
            {t('analytics.regional.title')}
          </h2>
          <p className="text-muted-foreground text-label">{t('analytics.regional.subtitle')}</p>
        </div>

        {!isLoading && regionalItems.length === 0 ? (
          <p className="text-muted-foreground text-body py-8 text-center">
            {t('analytics.emptyPeriod')}
          </p>
        ) : (
          <HorizontalRankChart
            ariaLabel={t('analytics.regional.ariaLabel')}
            isLoading={isLoading && analytics === undefined}
            showRankIndex={false}
            items={regionalItems}
          />
        )}
      </Card>
    </div>
  );
}
