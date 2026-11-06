import { useTranslation } from 'react-i18next';

import { useComplianceSummary } from '@/features/compliance-review/api/use-compliance-summary';
import { OverviewKpiGrid } from '@/features/compliance-review/components/overview-kpi-grid';
import { RecentActivityCard } from '@/features/compliance-review/components/recent-activity-card';
import { UrgentApplicationsCard } from '@/features/compliance-review/components/urgent-applications-card';
import { Button, ErrorState, PageHeader, PageShell } from '@/shared/ui';

/**
 * "Tổng quan" of the compliance desk — `/compliance`, Figma `224:11157`
 * (plan/10 §2.1, DR-0044 §2).
 *
 * Top to bottom: four KPI tiles, then the activity feed beside the overdue
 * block. One endpoint feeds all of it, so the page has one loading and one
 * error state. No title: the shell prints the `h1` from the nav entry.
 */
export function ComplianceOverviewPage() {
  const { t } = useTranslation('compliance');
  const summary = useComplianceSummary();

  return (
    <PageShell width="full" header={<PageHeader subtitle={t('overview.subtitle')} />}>
      {summary.isError ? (
        <ErrorState
          title={t('overview.loadFailed')}
          action={
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                void summary.refetch();
              }}
            >
              {t('overview.retry')}
            </Button>
          }
        />
      ) : (
        <>
          <OverviewKpiGrid summary={summary.data} isLoading={summary.isPending} />
          <div className="grid gap-4 xl:grid-cols-3">
            <div className="xl:col-span-2">
              <RecentActivityCard
                items={summary.data?.recentActivity}
                isLoading={summary.isPending}
              />
            </div>
            <UrgentApplicationsCard
              items={summary.data?.urgentApplications}
              isLoading={summary.isPending}
            />
          </div>
        </>
      )}
    </PageShell>
  );
}
