import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { useSearchParams } from 'react-router-dom';

import {
  useDashboardSeries,
  useDashboardSummary,
} from '@/features/admin-dashboard/api/use-dashboard';
import { useProductCount, useQueueCounts } from '@/features/admin-dashboard/api/use-queue-counts';
import { ActionQueueCard } from '@/features/admin-dashboard/components/action-queue-card';
import { DashboardKpiGrid } from '@/features/admin-dashboard/components/dashboard-kpi-grid';
import { OrderTrendCard } from '@/features/admin-dashboard/components/order-trend-card';
import {
  DASHBOARD_PERIODS,
  DEFAULT_DASHBOARD_PERIOD,
  resolveDashboardPeriod,
  toDashboardPeriod,
} from '@/features/admin-dashboard/period';
import { Alert, PageHeader, PageShell, Select } from '@/shared/ui';

/**
 * "Tổng quan" of the platform admin — `/admin`, Figma `396:17240` / `407:20362`
 * (DR-0042 §1, plan §3.1).
 *
 * Top to bottom: four KPI tiles, the order chart, the "cần xử lý" card. The
 * period control is this page's `PageHeader` action, not part of the shared
 * header (DR-0041; DR-0042 chốt 2026-11-01). Its value lives in the URL so a
 * link reproduces the view (rule 04 §C3); the queue counts ignore it, a queue
 * is "now", not "in the period".
 *
 * No title: the shell prints the `h1` from the nav entry.
 */
export function AdminDashboardPage() {
  const { t } = useTranslation('adminDashboard');
  const [params, setParams] = useSearchParams();
  const period = toDashboardPeriod(params.get('period'));

  // Recomputed per period, not per render: `to` is tomorrow's midnight, so the
  // key is stable for the day (see `period.ts`).
  const range = useMemo(() => resolveDashboardPeriod(period, new Date()), [period]);

  const summary = useDashboardSummary(range);
  const series = useDashboardSeries(range);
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
      {summary.isError ? <Alert tone="danger">{t('kpi.loadFailed')}</Alert> : null}

      <DashboardKpiGrid
        summary={summary.data}
        isSummaryLoading={summary.isPending}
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
    </PageShell>
  );
}
