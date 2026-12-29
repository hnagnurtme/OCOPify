import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useSearchParams } from 'react-router-dom';

import { useFinanceRefunds } from '@/features/finance/api/use-finance';
import { RefundAllocationDialog } from '@/features/finance/components/refund-allocation-dialog';
import { buildRefundColumns } from '@/features/finance/components/refund-columns';
import { RtoChargesCard } from '@/features/finance/components/rto-charges-card';
import { useFilterParams } from '@/features/finance/hooks/use-filter-params';
import {
  REFUND_REASONS,
  REFUND_STATUSES,
  toRefundReason,
  toRefundStatus,
  type FinanceRefundRow,
  type RefundQuery,
} from '@/features/finance/types';
import {
  OpsDataTable,
  OpsPagination,
  OpsTableToolbar,
  resolveTableState,
} from '@/shared/components';
import { Button, EmptyState, ErrorState, PageHeader, PageShell, Select, Tabs } from '@/shared/ui';

const REFUND_TABS = ['refunds', 'rto'] as const;
type RefundTab = (typeof REFUND_TABS)[number];

/** The platform's refunds, newest first, filterable by reason and status. */
function RefundsPanel() {
  const { t, i18n } = useTranslation('finance');
  const { params, setParams, setFilter, page, pageSize } = useFilterParams();

  const reason = toRefundReason(params.get('reason'));
  const status = toRefundStatus(params.get('status'));
  const search = params.get('q') ?? '';

  const query: RefundQuery = {
    page,
    limit: pageSize,
    ...(reason === undefined ? {} : { reason }),
    ...(status === undefined ? {} : { status }),
    ...(search === '' ? {} : { q: search }),
  };

  const refunds = useFinanceRefunds(query);
  const rows = refunds.data?.items ?? [];
  const isFiltered = reason !== undefined || status !== undefined || search !== '';
  const [allocating, setAllocating] = useState<FinanceRefundRow | null>(null);

  return (
    <>
      <OpsDataTable
        tableId="finance-refunds"
        caption={t('refunds.caption')}
        columns={buildRefundColumns({
          t,
          language: i18n.language,
          onAllocate: setAllocating,
        })}
        rows={rows}
        rowKey={(row) => row.id}
        {...resolveTableState({
          query: refunds,
          hasData: refunds.data !== undefined,
          rowCount: rows.length,
          hasFilters: isFiltered,
        })}
        pageSize={pageSize}
        onRetry={() => {
          void refunds.refetch();
        }}
        emptyState={
          <EmptyState
            isInline
            title={t('refunds.empty.title')}
            description={t('refunds.empty.description')}
          />
        }
        noResultsState={
          <EmptyState
            isInline
            title={t('table.noResults')}
            action={
              <Button
                variant="outline"
                onClick={() => {
                  setParams(new URLSearchParams());
                }}
              >
                {t('table.clearFilters')}
              </Button>
            }
          />
        }
        errorState={
          <ErrorState
            isInline
            title={t('refunds.loadFailed')}
            action={
              <Button
                variant="outline"
                onClick={() => {
                  void refunds.refetch();
                }}
              >
                {t('common.retry')}
              </Button>
            }
          />
        }
        toolbar={(columnsControl) => (
          <OpsTableToolbar
            searchValue={search}
            searchLabel={t('refunds.search.label')}
            searchPlaceholder={t('refunds.search.placeholder')}
            clearSearchLabel={t('table.clearSearch')}
            onSearchChange={(value) => {
              setFilter('q', value);
            }}
            filters={
              <>
                <Select
                  size="sm"
                  aria-label={t('refunds.filter.reasonLabel')}
                  className="sm:w-56"
                  value={reason ?? ''}
                  options={[
                    { value: '', label: t('refunds.filter.allReasons') },
                    ...REFUND_REASONS.map((value) => ({
                      value,
                      label: t(`refunds.reason.${value}`),
                    })),
                  ]}
                  onChange={(event) => {
                    setFilter('reason', event.target.value);
                  }}
                />
                <Select
                  size="sm"
                  aria-label={t('refunds.filter.statusLabel')}
                  className="sm:w-44"
                  value={status ?? ''}
                  options={[
                    { value: '', label: t('refunds.filter.allStatuses') },
                    ...REFUND_STATUSES.map((value) => ({
                      value,
                      label: t(`refunds.status.${value}`),
                    })),
                  ]}
                  onChange={(event) => {
                    setFilter('status', event.target.value);
                  }}
                />
              </>
            }
            columnsControl={columnsControl}
            onReload={() => {
              void refunds.refetch();
            }}
            reloadLabel={t('table.reload')}
            isReloading={refunds.isFetching}
          />
        )}
        footer={
          refunds.data === undefined ? null : (
            <OpsPagination
              page={refunds.data.meta.page}
              totalPages={refunds.data.meta.totalPages}
              total={refunds.data.meta.total}
              pageSize={pageSize}
              summary={t('table.pageSummary', { total: refunds.data.meta.total })}
              previousLabel={t('table.previous')}
              nextLabel={t('table.next')}
              onPageChange={(next) => {
                setFilter('page', String(next));
              }}
              onPageSizeChange={(size) => {
                setFilter('pageSize', String(size));
              }}
            />
          )
        }
      />

      {allocating === null ? null : (
        <RefundAllocationDialog
          refund={allocating}
          onClose={() => {
            setAllocating(null);
          }}
        />
      )}
    </>
  );
}

/**
 * "Xử lý bồi hoàn" — `/finance/refunds`, Figma `287:11328` (DR-0045).
 *
 * Two tabs, one table each: the refunds with the full/partial scope and the
 * pro-rata split the desk records (step 4d), and the return-to-origin charges
 * with their debt entries (`?tab=rto`). Filters live in the URL (rule 04
 * §C3), which is how the overview's "Xử lý ngay" opens this page on pending
 * refunds; switching tab drops them, since the two tables share none.
 */
export function FinanceRefundsPage() {
  const { t } = useTranslation('finance');
  const [params, setParams] = useSearchParams();
  const activeTab: RefundTab =
    REFUND_TABS.find((candidate) => candidate === params.get('tab')) ?? 'refunds';

  return (
    <PageShell
      width="full"
      header={
        <PageHeader
          subtitle={t(activeTab === 'rto' ? 'refunds.rto.subtitle' : 'refunds.subtitle')}
        />
      }
    >
      <Tabs
        label={t('refunds.tabsLabel')}
        value={activeTab}
        options={[
          { value: 'refunds', label: t('refunds.tabs.refunds') },
          { value: 'rto', label: t('refunds.tabs.rto') },
        ]}
        onValueChange={(next) => {
          setParams(next === 'rto' ? { tab: 'rto' } : {}, { replace: true });
        }}
      >
        {activeTab === 'rto' ? <RtoChargesCard /> : <RefundsPanel />}
      </Tabs>
    </PageShell>
  );
}
