import { useTranslation } from 'react-i18next';
import { useSearchParams } from 'react-router-dom';

import { selectHasActiveVendor, useAuthStore } from '@/entities/session';
import { ShopStatusChip } from '@/entities/vendor';
import {
  useFinanceSummary,
  useRevenueSeries,
  useVendorBankAccount,
  useVendorPayouts,
} from '@/features/vendor-finance/api/use-finance';
import { BankWidget } from '@/features/vendor-finance/components/bank-widget';
import { FinanceKpiGrid } from '@/features/vendor-finance/components/finance-kpi-grid';
import { PayoutNotice } from '@/features/vendor-finance/components/payout-notice';
import { PayoutsTableCard } from '@/features/vendor-finance/components/payouts-table-card';
import { RevenueChartCard } from '@/features/vendor-finance/components/revenue-chart-card';
import { REVENUE_GRANULARITIES, type RevenueGranularity } from '@/features/vendor-finance/types';
import { resolveTableState } from '@/shared/components';
import { Alert, Button, PageHeader, PageShell } from '@/shared/ui';

const DEFAULT_PAGE_SIZE = 20;

function isGranularity(value: string | null): value is RevenueGranularity {
  return value !== null && REVENUE_GRANULARITIES.some((entry) => entry === value);
}

/**
 * "Quản lý Doanh số & Đối soát" — Figma `200:14226`.
 *
 * Five blocks in the order the drawing stacks them: the payout notice, the
 * four KPI tiles, the chart beside the bank widget, then the payout history.
 * Everything on the page is a read; the one action a cooperative might look
 * for, a withdrawal request, has no data model behind it and is out of scope
 * (plan/08 §7).
 *
 * The whole route is OWNER-only through `can('manage', 'Payout')`, so there is
 * no per-tile permission to hide here: a STAFF session never reaches the page.
 */
export function VendorFinancePage() {
  const { t } = useTranslation('vendorFinance');
  const [params, setParams] = useSearchParams();
  const hasActiveVendor = useAuthStore(selectHasActiveVendor);

  const page = Math.max(1, Number(params.get('page') ?? '1'));
  const rawPageSize = Number(params.get('pageSize') ?? String(DEFAULT_PAGE_SIZE));
  const pageSize =
    Number.isInteger(rawPageSize) && rawPageSize > 0 ? rawPageSize : DEFAULT_PAGE_SIZE;
  const granularityParam = params.get('granularity');
  const granularity: RevenueGranularity = isGranularity(granularityParam)
    ? granularityParam
    : 'day';

  /*
   * The period is left to the server, which defaults it to the last thirty
   * days. A date filter is a block Figma does not draw, and inventing one here
   * would put a second definition of "kỳ" on the screen.
   */
  const period = {};

  const summary = useFinanceSummary(period);
  const revenue = useRevenueSeries(period, granularity);
  const payouts = useVendorPayouts({ page, limit: pageSize });
  const bankAccount = useVendorBankAccount();

  function setParam(key: string, value: string | undefined): void {
    const next = new URLSearchParams(params);
    const isDefaultPageSize = key === 'pageSize' && value === String(DEFAULT_PAGE_SIZE);
    if (value === undefined || isDefaultPageSize) next.delete(key);
    else next.set(key, value);
    if (key !== 'page') next.delete('page');
    setParams(next, { replace: true });
  }

  const rows = payouts.data?.items ?? [];
  const { state: payoutState, isRefetchError } = resolveTableState({
    query: payouts,
    hasData: payouts.data !== undefined,
    rowCount: rows.length,
    hasFilters: false,
  });

  return (
    <PageShell
      width="full"
      header={
        /* `Header-Right` of Figma `200:14226` carries the shop status chip on
           this screen too, not only on the overview. */
        <PageHeader
          title={t('title')}
          subtitle={t('subtitle')}
          titleAdornment={<ShopStatusChip isActive={hasActiveVendor} />}
        />
      }
    >
      {summary.isError ? (
        <Alert tone="danger">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span>{t('common.loadFailed')}</span>
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                void summary.refetch();
              }}
            >
              {t('table.retry', { ns: 'common' })}
            </Button>
          </div>
        </Alert>
      ) : null}

      <PayoutNotice policy={summary.data?.payoutPolicy} />

      <FinanceKpiGrid summary={summary.data} isLoading={summary.isPending} />

      {/* The chart takes two thirds and the bank card one, so the bars stay
          readable; below `xl` they stack rather than shrink. */}
      <div className="grid gap-4 xl:grid-cols-3">
        <div className="xl:col-span-2">
          <RevenueChartCard
            series={revenue.data}
            isLoading={revenue.isPending}
            granularity={granularity}
            onGranularityChange={(next) => {
              setParam('granularity', next);
            }}
          />
        </div>
        <BankWidget account={bankAccount.data} isLoading={bankAccount.isPending} />
      </div>

      <PayoutsTableCard
        rows={rows}
        meta={payouts.data?.meta}
        state={payoutState}
        isRefetchError={isRefetchError}
        isReloading={payouts.isFetching}
        pageSize={pageSize}
        onRetry={() => {
          void payouts.refetch();
        }}
        onPageChange={(next) => {
          setParam('page', String(next));
        }}
        onPageSizeChange={(size) => {
          setParam('pageSize', String(size));
        }}
      />
    </PageShell>
  );
}
