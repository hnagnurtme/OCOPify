import { Landmark, Receipt, TrendingUp, Wallet } from 'lucide-react';
import { useTranslation } from 'react-i18next';

import { formatCompactMoney, formatCount, formatRelativeChange } from '@/features/finance/format';
import type { FinanceSummary } from '@/features/finance/types';
import { StatTile, type StatTileDelta } from '@/shared/ui';

export interface FinanceKpiGridProps {
  summary: FinanceSummary | undefined;
  isLoading: boolean;
}

/** A change chip: up is good for both figures that have one. */
function changeDelta(language: string, current: number, previous: number) {
  const label = formatRelativeChange(language, current, previous);
  if (label === null) return undefined;
  if (current === previous) return { label, tone: 'neutral' } satisfies StatTileDelta;
  const isUp = current > previous;
  return {
    label,
    tone: isUp ? 'success' : 'danger',
    direction: isUp ? 'up' : 'down',
  } satisfies StatTileDelta;
}

/**
 * The four tiles of Figma `282:9562`, left to right (DR-0045 §3):
 *
 * 1. Money that reached escrow in the period, against the previous period.
 * 2. Escrow held now; the chip is the number of sub-orders, the hint the
 *    frozen part.
 * 3. Payouts ready to run; the chip is the number of shops.
 * 4. Service revenue in the period, against the previous period.
 */
export function FinanceKpiGrid({ summary, isLoading }: FinanceKpiGridProps) {
  const { t, i18n } = useTranslation('finance');
  const language = i18n.language;
  const current = summary?.current;
  const previous = summary?.previous;
  const escrow = summary?.escrow;
  const forecast = summary?.payoutForecast;
  const compared = t('overview.kpi.comparedToPrevious');

  return (
    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
      <StatTile
        label={t('overview.kpi.transactionVolume')}
        icon={TrendingUp}
        value={formatCompactMoney(language, current?.transactionVolumeMinor ?? 0)}
        isLoading={isLoading}
        delta={
          current && previous
            ? changeDelta(language, current.transactionVolumeMinor, previous.transactionVolumeMinor)
            : undefined
        }
        hint={compared}
      />
      <StatTile
        label={t('overview.kpi.escrowBalance')}
        icon={Landmark}
        iconTone="info"
        value={formatCompactMoney(language, escrow?.heldMinor ?? 0)}
        isLoading={isLoading}
        delta={
          escrow === undefined
            ? undefined
            : { label: formatCount(language, escrow.heldCount), tone: 'neutral' }
        }
        hint={
          escrow !== undefined && escrow.frozenCount > 0
            ? t('overview.kpi.heldWithFrozen', {
                frozen: formatCompactMoney(language, escrow.frozenMinor),
              })
            : t('overview.kpi.heldDocuments')
        }
      />
      <StatTile
        label={t('overview.kpi.payoutForecast')}
        icon={Wallet}
        iconTone="success"
        value={formatCompactMoney(language, forecast?.amountMinor ?? 0)}
        isLoading={isLoading}
        delta={
          forecast === undefined
            ? undefined
            : { label: formatCount(language, forecast.vendorCount), tone: 'info' }
        }
        hint={t('overview.kpi.payees')}
      />
      <StatTile
        label={t('overview.kpi.serviceRevenue')}
        icon={Receipt}
        value={formatCompactMoney(language, current?.serviceRevenueMinor ?? 0)}
        isLoading={isLoading}
        delta={
          current && previous
            ? changeDelta(language, current.serviceRevenueMinor, previous.serviceRevenueMinor)
            : undefined
        }
        hint={compared}
      />
    </div>
  );
}
