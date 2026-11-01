import { BadgePercent, TicketCheck, Wallet } from 'lucide-react';
import { useTranslation } from 'react-i18next';

import { formatCompactPrice, formatCount } from '@/features/admin-promotions/format';
import { monthParts } from '@/features/admin-promotions/period';
import type { PlatformVoucherStats } from '@/features/admin-promotions/types';
import { Alert, Button, ProgressBar, StatTile, type StatTileDelta } from '@/shared/ui';

const FULL_PERCENT = 100;

interface VoucherStatsProps {
  month: string;
  isCurrentMonth: boolean;
  stats: PlatformVoucherStats | undefined;
  /** The month before `month`; only the baseline of the usage comparison. */
  previous: PlatformVoucherStats | undefined;
  isLoading: boolean;
  isError: boolean;
  onRetry: () => void;
}

/**
 * The three tiles of "Quản lý ưu đãi" (DR-0042 §4).
 *
 * The budget tile has nothing to divide by until Q35 gives the platform a
 * budget: `allocatedMinor` is `null`, so the tile prints what was spent and
 * says no budget is set, and the progress bar is not drawn at all rather than
 * drawn against an invented total (DR-0042 Lệch #26).
 */
export function VoucherStats({
  month,
  isCurrentMonth,
  stats,
  previous,
  isLoading,
  isError,
  onRetry,
}: VoucherStatsProps) {
  const { t, i18n } = useTranslation('adminPromotions');
  const language = i18n.language;

  if (isError) {
    return (
      <Alert
        tone="danger"
        title={t('stats.loadFailed')}
        action={
          <Button size="sm" variant="outline" onClick={onRetry}>
            {t('common.retry')}
          </Button>
        }
      >
        {t('stats.loadFailedHint')}
      </Alert>
    );
  }

  const usageLabel = isCurrentMonth
    ? t('stats.usageThisMonth')
    : t('stats.usageInMonth', monthParts(month));

  const allocated = stats?.budget.allocatedMinor ?? null;
  const spent = stats?.budget.spentMinor ?? 0;

  return (
    <div className="grid gap-4 md:grid-cols-3">
      <StatTile
        label={t('stats.running')}
        value={stats === undefined ? '' : formatCount(language, stats.runningCount)}
        icon={TicketCheck}
        iconTone="success"
        isLoading={isLoading}
      />

      <StatTile
        label={usageLabel}
        value={stats === undefined ? '' : formatCount(language, stats.monthlyUsageCount)}
        delta={usageDelta(stats, previous, t)}
        icon={BadgePercent}
        isLoading={isLoading}
      />

      <StatTile
        label={t('stats.budget')}
        value={
          stats === undefined
            ? ''
            : allocated === null
              ? formatCompactPrice(language, spent)
              : t('stats.budgetValue', {
                  spent: formatCompactPrice(language, spent),
                  allocated: formatCompactPrice(language, allocated),
                })
        }
        hint={
          allocated === null
            ? t('stats.budgetUnset')
            : t('stats.budgetUsed', { percent: budgetPercent(spent, allocated) })
        }
        icon={Wallet}
        iconTone="warning"
        isLoading={isLoading}
      >
        {allocated === null || isLoading ? null : (
          <ProgressBar value={spent} total={allocated} label={t('stats.budgetBar')} size="sm" />
        )}
      </StatTile>
    </div>
  );
}

function budgetPercent(spent: number, allocated: number): number {
  return allocated <= 0 ? 0 : Math.round((spent / allocated) * FULL_PERCENT);
}

/**
 * "Tăng 18% so với tháng trước". Nothing is printed when last month had no
 * redemptions: a percentage of zero is not a number anyone can read.
 */
function usageDelta(
  stats: PlatformVoucherStats | undefined,
  previous: PlatformVoucherStats | undefined,
  t: ReturnType<typeof useTranslation<'adminPromotions'>>['t'],
): StatTileDelta | undefined {
  if (stats === undefined || previous === undefined || previous.monthlyUsageCount === 0) {
    return undefined;
  }

  const change = Math.round(
    ((stats.monthlyUsageCount - previous.monthlyUsageCount) / previous.monthlyUsageCount) *
      FULL_PERCENT,
  );

  if (change === 0) return { label: t('stats.deltaFlat'), tone: 'neutral' };
  if (change > 0) {
    return { label: t('stats.deltaUp', { percent: change }), tone: 'success', direction: 'up' };
  }
  return {
    label: t('stats.deltaDown', { percent: Math.abs(change) }),
    tone: 'warning',
    direction: 'down',
  };
}
