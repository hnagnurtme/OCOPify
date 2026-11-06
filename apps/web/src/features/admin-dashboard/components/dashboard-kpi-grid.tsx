import { Ban, Package, Store, Wallet } from 'lucide-react';
import { useTranslation } from 'react-i18next';

import {
  formatCompactMoney,
  formatCount,
  formatRateBps,
  formatRateChange,
  formatRelativeChange,
} from '@/features/admin-dashboard/format';
import type { DashboardSummary } from '@/features/admin-dashboard/types';
import { StatTile, type StatTileDelta } from '@/shared/ui';

export interface DashboardKpiGridProps {
  summary: DashboardSummary | undefined;
  isSummaryLoading: boolean;
  publishedProducts: number | undefined;
  pendingProducts: number | undefined;
  isProductsLoading: boolean;
}

/**
 * A change chip. Direction follows the number, tone follows its meaning: more
 * shops is good, more cancellations is bad. `null` label means no base.
 */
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

/**
 * The four tiles of Figma `407:20362`, left to right (DR-0042 §1):
 *
 * 1. Active shops, against the previous period.
 * 2. OCOP products on sale; the chip is the review queue, not a growth figure.
 * 3. GMV — Figma's "Lượng truy cập" has no source, the user swapped it for GMV
 *    (DR-0042, chốt 2026-11-01). Definition still tentative (Q40).
 * 4. Cancellation rate. Tone follows meaning, not sign: a fall is good
 *    (DR-0042 Lệch #4).
 */
export function DashboardKpiGrid({
  summary,
  isSummaryLoading,
  publishedProducts,
  pendingProducts,
  isProductsLoading,
}: DashboardKpiGridProps) {
  const { t, i18n } = useTranslation('adminDashboard');
  const language = i18n.language;
  const current = summary?.current;
  const previous = summary?.previous;
  const comparedHint = t('kpi.comparedToPrevious');

  return (
    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
      <StatTile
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
        label={t('kpi.gmv.label')}
        icon={Wallet}
        value={formatCompactMoney(language, current?.gmvMinor ?? 0)}
        isLoading={isSummaryLoading}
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
    </div>
  );
}
