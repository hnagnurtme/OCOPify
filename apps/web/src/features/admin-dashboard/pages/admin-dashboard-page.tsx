import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { useSearchParams } from 'react-router-dom';

import {
  useDashboardAnalytics,
  useDashboardSeries,
  useDashboardSummary,
} from '@/features/admin-dashboard/api/use-dashboard';
import { useProductCount, useQueueCounts } from '@/features/admin-dashboard/api/use-queue-counts';
import { ActionQueueCard } from '@/features/admin-dashboard/components/action-queue-card';
import { AdminCategoryPaymentRow } from '@/features/admin-dashboard/components/admin-category-payment-row';
import { AdminFunnelReviewsRow } from '@/features/admin-dashboard/components/admin-funnel-reviews-row';
import { AdminLeaderboardsRow } from '@/features/admin-dashboard/components/admin-leaderboards-row';
import { DashboardKpiGrid } from '@/features/admin-dashboard/components/dashboard-kpi-grid';
import { OrderTrendCard } from '@/features/admin-dashboard/components/order-trend-card';
import {
  DASHBOARD_PERIODS,
  DEFAULT_DASHBOARD_PERIOD,
  resolveDashboardPeriod,
  toDashboardPeriod,
} from '@/features/admin-dashboard/period';
import { Alert, Button, PageHeader, PageShell, Select } from '@/shared/ui';

export function AdminDashboardPage() {
  const { t } = useTranslation('adminDashboard');
  const [params, setParams] = useSearchParams();
  const period = toDashboardPeriod(params.get('period'));

  const range = useMemo(() => resolveDashboardPeriod(period, new Date()), [period]);

  const summary = useDashboardSummary(range);
  const series = useDashboardSeries(range);
  const analytics = useDashboardAnalytics(range);
  const published = useProductCount('PUBLISHED');
  const pending = useProductCount('PENDING_REVIEW');
  const queues = useQueueCounts();

  function changePeriod(next: string): void {
    const value = toDashboardPeriod(next);
    const nextParams = new URLSearchParams(params);
    if (value === DEFAULT_DASHBOARD_PERIOD) nextParams.delete('period');
    else nextParams.set('period', value);
    setParams(nextParams, { replace: true });
  }

  return (
    <PageShell
      width="full"
      header={
        <PageHeader
          subtitle={t('subtitle')}
          actions={
            <Select
              aria-label={t('period.label')}
              size="sm"
              className="w-44"
              value={period}
              options={DASHBOARD_PERIODS.map((value) => ({
                value,
                label: t(`period.options.${value}`),
              }))}
              onChange={(event) => {
                changePeriod(event.target.value);
              }}
            />
          }
        />
      }
    >
      {summary.isError ? (
        <Alert
          tone="danger"
          action={
            <Button
              size="sm"
              variant="outline"
              onClick={() => {
                void summary.refetch();
              }}
            >
              {t('common.retry')}
            </Button>
          }
        >
          {t('kpi.loadFailed')}
        </Alert>
      ) : null}

      <DashboardKpiGrid
        summary={summary.data}
        isSummaryLoading={summary.isPending}
        analytics={analytics.data}
        isAnalyticsLoading={analytics.isPending}
        series={series.data}
        publishedProducts={published.data}
        pendingProducts={pending.data}
        isProductsLoading={published.isPending}
      />

      <div className="grid gap-4 xl:grid-cols-3">
        <div className="xl:col-span-2">
          <OrderTrendCard
            range={range}
            series={series.data}
            isLoading={series.isPending}
            isError={series.isError}
            onRetry={() => {
              void series.refetch();
            }}
          />
        </div>
        <ActionQueueCard
          counts={queues.counts}
          isLoading={queues.isPending}
          isError={queues.isError}
          onRetry={queues.refetch}
        />
      </div>

      <AdminCategoryPaymentRow analytics={analytics.data} isLoading={analytics.isPending} />

      <AdminLeaderboardsRow analytics={analytics.data} isLoading={analytics.isPending} />

      <AdminFunnelReviewsRow analytics={analytics.data} isLoading={analytics.isPending} />
    </PageShell>
  );
}
