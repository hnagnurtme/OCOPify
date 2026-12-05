import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { useSearchParams } from 'react-router-dom';

import { useEscrowFlow, useFinanceSummary } from '@/features/finance/api/use-finance';
import { EscrowActivityCard } from '@/features/finance/components/escrow-activity-card';
import { EscrowFlowCard } from '@/features/finance/components/escrow-flow-card';
import { FinanceKpiGrid } from '@/features/finance/components/finance-kpi-grid';
import { FinanceQueueCard } from '@/features/finance/components/finance-queue-card';
import {
  DEFAULT_FINANCE_PERIOD,
  FINANCE_PERIODS,
  resolveFinancePeriod,
  toFinancePeriod,
} from '@/features/finance/period';
import { Alert, Button, PageHeader, PageShell, Select } from '@/shared/ui';

/**
 * "Tổng quan" of the finance desk — `/finance`, Figma `282:9562` (DR-0045).
 *
 * Top to bottom: four KPI tiles, the seven-day escrow chart, then the queue
 * and the latest escrow activity side by side. The period applies to the two
 * windowed tiles only; balances, queue and activity are "now". It lives in
 * the URL so a link reproduces the view (rule 04 §C3).
 *
 * No title: the shell prints the `h1` from the nav entry.
 */
export function FinanceOverviewPage() {
  const { t } = useTranslation('finance');
  const [params, setParams] = useSearchParams();
  const period = toFinancePeriod(params.get('period'));

  // Recomputed per period, not per render: `to` is tomorrow's midnight.
  const range = useMemo(() => resolveFinancePeriod(period, new Date()), [period]);
  const now = useMemo(() => new Date(), []);

  const summary = useFinanceSummary(range);
  const flow = useEscrowFlow();

  function changePeriod(next: string): void {
    const value = toFinancePeriod(next);
    const nextParams = new URLSearchParams(params);
    if (value === DEFAULT_FINANCE_PERIOD) nextParams.delete('period');
    else nextParams.set('period', value);
    setParams(nextParams, { replace: true });
  }

  return (
    <PageShell
      width="full"
      header={
        <PageHeader
          subtitle={t('overview.subtitle')}
          actions={
            <Select
              aria-label={t('overview.period.label')}
              size="sm"
              className="w-44"
              value={period}
              options={FINANCE_PERIODS.map((value) => ({
                value,
                label: t(`overview.period.options.${value}`),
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
        <Alert tone="danger">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span>{t('overview.kpi.loadFailed')}</span>
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                void summary.refetch();
              }}
            >
              {t('common.retry')}
            </Button>
          </div>
        </Alert>
      ) : null}

      <FinanceKpiGrid summary={summary.data} isLoading={summary.isPending} />

      <EscrowFlowCard
        flow={flow.data}
        isLoading={flow.isPending}
        isError={flow.isError}
        onRetry={() => {
          void flow.refetch();
        }}
      />

      <div className="grid gap-4 xl:grid-cols-2">
        <FinanceQueueCard queue={summary.data?.queue} isLoading={summary.isPending} />
        <EscrowActivityCard
          activity={summary.data?.recentActivity}
          isLoading={summary.isPending}
          now={now}
        />
      </div>
    </PageShell>
  );
}
