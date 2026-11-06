import { MessageSquareWarning, PackageX, Snowflake } from 'lucide-react';
import { useTranslation } from 'react-i18next';

import { formatCompactMoney, formatCount, formatSignedCount } from '@/features/disputes/format';
import type { DisputeSummary } from '@/features/disputes/types';
import { StatTile, type StatTileDelta } from '@/shared/ui';

export interface DisputeKpiGridProps {
  summary: DisputeSummary | undefined;
  isLoading: boolean;
}

/**
 * "so với hôm qua". More open cases or more returns waiting is bad, so the
 * chip turns red going up and green going down (Figma `397:18928`, `397:18968`).
 */
function dayDelta(
  language: string,
  label: (formatted: string) => string,
  current: number,
  yesterday: number,
): StatTileDelta {
  const difference = current - yesterday;
  const text = label(formatSignedCount(language, difference));
  if (difference === 0) return { label: text, tone: 'neutral' };
  return {
    label: text,
    tone: difference > 0 ? 'danger' : 'success',
    direction: difference > 0 ? 'up' : 'down',
  };
}

/**
 * The three tiles of Figma `397:18978`, left to right (DR-0046):
 *
 * 1. "Khiếu nại chờ xử lý": open dispute refunds.
 * 2. "Ký quỹ đang Đóng băng": the frozen escrow total; the hint counts frozen
 *    sub-orders, not cases (Lệch: a voucher refund never freezes escrow).
 * 3. "Đơn RTO chờ thẩm định": return shipments, all unassessed until
 *    `rto_assessments` exists (TODO(plan10-3f)).
 *
 * "Yesterday" is the count at Vietnam midnight, rebuilt approximately.
 */
export function DisputeKpiGrid({ summary, isLoading }: DisputeKpiGridProps) {
  const { t, i18n } = useTranslation('disputes');
  const language = i18n.language;
  const casesLabel = (formatted: string) => t('overview.kpi.casesDelta', { formatted });
  const comparedHint = t('overview.kpi.comparedToYesterday');

  return (
    <div className="grid gap-4 md:grid-cols-3">
      <StatTile
        label={t('overview.kpi.openCases')}
        icon={MessageSquareWarning}
        iconTone="info"
        value={formatCount(language, summary?.openCases.current ?? 0)}
        isLoading={isLoading}
        delta={
          summary === undefined
            ? undefined
            : dayDelta(language, casesLabel, summary.openCases.current, summary.openCases.yesterday)
        }
        hint={comparedHint}
      />
      <StatTile
        label={t('overview.kpi.frozenEscrow')}
        icon={Snowflake}
        iconTone="danger"
        value={formatCompactMoney(language, summary?.frozenEscrow.amountMinor ?? 0)}
        isLoading={isLoading}
        hint={
          summary === undefined
            ? undefined
            : t('overview.kpi.frozenHint', {
                count: summary.frozenEscrow.subOrderCount,
                formatted: formatCount(language, summary.frozenEscrow.subOrderCount),
              })
        }
      />
      <StatTile
        label={t('overview.kpi.pendingRto')}
        icon={PackageX}
        iconTone="warning"
        value={formatCount(language, summary?.pendingRto.current ?? 0)}
        isLoading={isLoading}
        delta={
          summary === undefined
            ? undefined
            : dayDelta(
                language,
                casesLabel,
                summary.pendingRto.current,
                summary.pendingRto.yesterday,
              )
        }
        hint={comparedHint}
      />
    </div>
  );
}
