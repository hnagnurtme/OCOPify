import { BadgeCheck, CalendarClock, FileClock, Store } from 'lucide-react';
import { useTranslation } from 'react-i18next';

import type { ComplianceSummary } from '@/features/compliance-review/api/use-compliance-summary';
import { formatCount } from '@/features/compliance-review/format';
import { StatTile } from '@/shared/ui';

export interface OverviewKpiGridProps {
  summary: ComplianceSummary | undefined;
  isLoading: boolean;
}

/**
 * The four tiles of Figma `224:11157`, left to right (DR-0044 §2). Figma's
 * "+3 so với hôm qua" became "+N hồ sơ mới hôm nay": no table keeps
 * yesterday's queue length (DR-0044 Vì sao 3).
 */
export function OverviewKpiGrid({ summary, isLoading }: OverviewKpiGridProps) {
  const { t, i18n } = useTranslation('compliance');
  const language = i18n.language;
  const format = (value: number | undefined) =>
    value === undefined ? '—' : formatCount(language, value);

  const submittedToday = summary?.pendingApplications.submittedToday ?? 0;
  const newThisMonth = summary?.activeVendors.newThisMonth ?? 0;

  return (
    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
      <StatTile
        label={t('overview.kpi.pending')}
        value={format(summary?.pendingApplications.total)}
        icon={FileClock}
        iconTone="warning"
        isLoading={isLoading}
        {...(submittedToday > 0
          ? {
              delta: {
                label: t('overview.kpi.pendingToday', { count: submittedToday }),
                tone: 'warning' as const,
                direction: 'up' as const,
              },
            }
          : { hint: t('overview.kpi.pendingNoneToday') })}
      />
      <StatTile
        label={t('overview.kpi.activeVendors')}
        value={format(summary?.activeVendors.total)}
        icon={Store}
        iconTone="success"
        isLoading={isLoading}
        {...(newThisMonth > 0
          ? {
              delta: {
                label: t('overview.kpi.newThisMonth', { count: newThisMonth }),
                tone: 'success' as const,
                direction: 'up' as const,
              },
            }
          : {})}
      />
      <StatTile
        label={t('overview.kpi.expiring')}
        value={format(summary?.ocopCertifications.expiringWithin30Days)}
        icon={CalendarClock}
        iconTone="danger"
        hint={t('overview.kpi.expiringHint')}
        isLoading={isLoading}
      />
      <StatTile
        label={t('overview.kpi.certifications')}
        value={format(summary?.ocopCertifications.active)}
        icon={BadgeCheck}
        iconTone="info"
        hint={t('overview.kpi.certificationsHint')}
        isLoading={isLoading}
      />
    </div>
  );
}
