import { BadgeCheck, Clock3, CircleX, EyeOff } from 'lucide-react';
import { useTranslation } from 'react-i18next';

import { formatCount } from '@/features/vendor-ops/format';
import type { OcopCertificationStats } from '@/features/vendor-ops/types';
import { StatTile } from '@/shared/ui';

export interface OcopMetricsProps {
  stats: OcopCertificationStats;
}

/**
 * Figma `497:42567`: the four counters above the certificate table.
 *
 * Every number is the server's, over the whole shop, so none of them depends on
 * which rows the table happens to hold (DR-0054).
 */
export function OcopMetrics({ stats }: OcopMetricsProps) {
  const { t, i18n } = useTranslation('vendorOps');

  return (
    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
      <StatTile
        icon={BadgeCheck}
        iconTone="primary"
        label={t('ocop.metrics.valid')}
        value={formatCount(i18n.language, stats.validCount)}
      />
      <StatTile
        icon={Clock3}
        iconTone="warning"
        label={t('ocop.metrics.expiringSoon')}
        value={formatCount(i18n.language, stats.expiringSoonCount)}
      />
      <StatTile
        icon={CircleX}
        iconTone="danger"
        label={t('ocop.metrics.expired')}
        value={formatCount(i18n.language, stats.expiredCount)}
      />
      <StatTile
        icon={EyeOff}
        iconTone="danger"
        label={t('ocop.metrics.hiddenProducts')}
        value={formatCount(i18n.language, stats.hiddenProductCount)}
      />
    </div>
  );
}
