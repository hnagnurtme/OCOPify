import { Ban, Coins, Landmark, Package, Store, Wallet } from 'lucide-react';
import { useTranslation } from 'react-i18next';

import {
  formatCompactMoney,
  formatCount,
  formatRateBps,
  formatRateChange,
  formatRelativeChange,
} from '@/features/admin-dashboard/format';
import type {
  DashboardAnalytics,
  DashboardRevenueSeries,
  DashboardSummary,
} from '@/features/admin-dashboard/types';
import { SparklineChart, StatTile, type StatTileDelta } from '@/shared/ui';

export interface DashboardKpiGridProps {
  summary: DashboardSummary | undefined;
  isSummaryLoading: boolean;
  analytics: DashboardAnalytics | undefined;
  isAnalyticsLoading: boolean;
  series: DashboardRevenueSeries | undefined;
  publishedProducts: number | undefined;
  pendingProducts: number | undefined;
  isProductsLoading: boolean;
}

function changeDelta(
  label: string | null,
  current: number,
  previous: number,
  betterWhen: 'higher' | 'lower',
): StatTileDelta | undefined {
  if (label === null) return undefined;
  if (current === previous) return { label, tone: 'neutral' };
  const isUp = current > previous;
  const isGood = betterWhen === 'higher' ? isUp : !isUp;
  return { label, tone: isGood ? 'success' : 'danger', direction: isUp ? 'up' : 'down' };
}

export function DashboardKpiGrid({
  summary,
  isSummaryLoading,
  analytics,
  isAnalyticsLoading,
  series,
  publishedProducts,
  pendingProducts,
  isProductsLoading,
}: DashboardKpiGridProps) {
  const { t, i18n } = useTranslation('adminDashboard');
  const language = i18n.language;
  const current = summary?.current;
  const previous = summary?.previous;
  const fin = analytics?.financials;
  const comparedHint = t('kpi.comparedToPrevious');
  const gmvSpark = (series?.points ?? []).map((point) => point.gmvMinor);

  return (
    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-6">
      <StatTile
        density="compact"
        label={t('kpi.gmv.label')}
        icon={Wallet}
        value={formatCompactMoney(language, current?.gmvMinor ?? 0)}
        isLoading={isSummaryLoading}
        trailing={
          gmvSpark.length >= 2 ? (
            <SparklineChart values={gmvSpark} tone="chart-1" className="h-7 w-20 shrink-0" />
          ) : null
        }
        delta={
          current && previous
            ? changeDelta(
                formatRelativeChange(language, current.gmvMinor, previous.gmvMinor),
                current.gmvMinor,
                previous.gmvMinor,
                'higher',
              )
            : undefined
        }
        hint={comparedHint}
      />

      <StatTile
        density="compact"
        label={t('kpi.commission.label')}
        icon={Coins}
        iconTone="success"
        value={formatCompactMoney(language, fin?.commissionMinor ?? 0)}
        isLoading={isAnalyticsLoading && analytics === undefined}
        delta={
          fin
            ? changeDelta(
                formatRelativeChange(language, fin.commissionMinor, fin.previousCommissionMinor),
                fin.commissionMinor,
                fin.previousCommissionMinor,
                'higher',
              )
            : undefined
        }
        hint={
          fin && fin.currentAovMinor > 0
            ? t('kpi.commission.aovHint', {
                aov: formatCompactMoney(language, fin.currentAovMinor),
              })
            : comparedHint
        }
      />

      <StatTile
        density="compact"
        label={t('kpi.activeVendors.label')}
        icon={Store}
        value={formatCount(language, current?.activeVendorCount ?? 0)}
        isLoading={isSummaryLoading}
        delta={
          current && previous
            ? changeDelta(
                formatRelativeChange(
                  language,
                  current.activeVendorCount,
                  previous.activeVendorCount,
                ),
                current.activeVendorCount,
                previous.activeVendorCount,
                'higher',
              )
            : undefined
        }
        hint={comparedHint}
      />

      <StatTile
        density="compact"
        label={t('kpi.products.label')}
        icon={Package}
        value={formatCount(language, publishedProducts ?? 0)}
        isLoading={isProductsLoading}
        delta={
          pendingProducts === undefined
            ? undefined
            : { label: formatCount(language, pendingProducts), tone: 'neutral' }
        }
        hint={t('kpi.products.pendingHint')}
      />

      <StatTile
        density="compact"
        label={t('kpi.cancellationRate.label')}
        icon={Ban}
        iconTone="warning"
        value={formatRateBps(language, current?.cancellationRateBps ?? 0)}
        isLoading={isSummaryLoading}
        delta={
          current && previous
            ? changeDelta(
                formatRateChange(
                  language,
                  current.cancellationRateBps,
                  previous.cancellationRateBps,
                ),
                current.cancellationRateBps,
                previous.cancellationRateBps,
                'lower',
              )
            : undefined
        }
        hint={comparedHint}
      />

      <StatTile
        density="compact"
        label={t('kpi.escrow.label')}
        icon={Landmark}
        iconTone="info"
        value={formatCompactMoney(
          language,
          (fin?.escrowHoldingMinor ?? 0) + (fin?.escrowFrozenMinor ?? 0),
        )}
        isLoading={isAnalyticsLoading && analytics === undefined}
        delta={
          fin && fin.escrowFrozenMinor > 0
            ? {
                label: t('kpi.escrow.frozenBadge', {
                  amount: formatCompactMoney(language, fin.escrowFrozenMinor),
                }),
                tone: 'warning',
              }
            : undefined
        }
        hint={t('kpi.escrow.hint')}
      />
    </div>
  );
}
