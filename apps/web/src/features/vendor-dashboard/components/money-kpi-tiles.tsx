import { useTranslation } from 'react-i18next';

import { KpiTile, type KpiTileDelta } from '@/features/vendor-dashboard/components/kpi-tile';
import { formatMoney, formatRelativeChange } from '@/features/vendor-dashboard/format';
import { DASHBOARD_PERIOD, type VendorPeriodRange } from '@/features/vendor-dashboard/period';
import type { VendorRevenueComparison } from '@/features/vendor-dashboard/types';
import { useFinanceSummary } from '@/features/vendor-finance';
import { Alert } from '@/shared/ui';

export interface MoneyKpiTilesProps {
  period?: Partial<VendorPeriodRange> | undefined;
  vendorId?: string | undefined;
  comparison?: VendorRevenueComparison | null | undefined;
}

function toDelta(language: string, current: number, previous: number): KpiTileDelta | undefined {
  const label = formatRelativeChange(language, current, previous);
  if (label === null) return undefined;
  if (current === previous) return { label, tone: 'neutral' };
  const isUp = current > previous;
  return {
    label,
    tone: isUp ? 'success' : 'danger',
    direction: isUp ? 'up' : 'down',
  };
}

export function MoneyKpiTiles({
  period = DASHBOARD_PERIOD,
  vendorId,
  comparison,
}: MoneyKpiTilesProps = {}) {
  const { t, i18n } = useTranslation('vendorDashboard');
  const summary = useFinanceSummary(period, vendorId);

  if (summary.isError) {
    return (
      <Alert tone="danger" className="sm:col-span-2">
        {t('common.loadFailed')}
      </Alert>
    );
  }

  const data = summary.data;
  const revenueDelta =
    comparison !== null && comparison !== undefined
      ? toDelta(i18n.language, comparison.currentRevenueMinor, comparison.previousRevenueMinor)
      : undefined;

  const revenueHint =
    comparison !== null && comparison !== undefined && comparison.currentAovMinor > 0
      ? t('kpi.revenue.aovHint', { aov: formatMoney(i18n.language, comparison.currentAovMinor) })
      : t('kpi.revenue.hint');

  return (
    <>
      <KpiTile
        label={t('kpi.revenue.label')}
        value={formatMoney(i18n.language, data?.periodRevenueMinor ?? 0)}
        hint={revenueHint}
        delta={revenueDelta}
        isLoading={data === undefined}
      />
      <KpiTile
        label={t('kpi.available.label')}
        value={formatMoney(i18n.language, data?.availableBalanceMinor ?? 0)}
        hint={
          data !== undefined && data.heldEarningsMinor > 0
            ? t('kpi.available.escrowHint', {
                held: formatMoney(i18n.language, data.heldEarningsMinor),
              })
            : t('kpi.available.hint')
        }
        isLoading={data === undefined}
      />
    </>
  );
}
