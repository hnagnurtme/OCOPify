import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { useFinanceRefunds } from '@/features/finance/api/use-finance';
import { RefundAllocationDialog } from '@/features/finance/components/refund-allocation-dialog';
import { buildRefundColumns } from '@/features/finance/components/refund-columns';
import { RtoChargesCard } from '@/features/finance/components/rto-charges-card';
import { tableStateOf, useFilterParams } from '@/features/finance/hooks/use-filter-params';
import {
  REFUND_REASONS,
  REFUND_STATUSES,
  toRefundReason,
  toRefundStatus,
  type FinanceRefundRow,
  type RefundQuery,
} from '@/features/finance/types';
import {
  Button,
  DataTable,
  EmptyState,
  ErrorState,
  PageHeader,
  PageShell,
  Pagination,
  Select,
  Stack,
  TableToolbar,
} from '@/shared/ui';

const PAGE_SIZE = 20;

/**
 * "Xử lý bồi hoàn" — `/finance/refunds`, Figma `287:11328` (DR-0045).
 *
 * The platform's refunds, newest first, filterable by reason and status, with
 * the full/partial scope and the pro-rata split the desk records (step 4d).
 * Below, the return-to-origin charges and their debt entries. Filters live in
 * the URL (rule 04 §C3), which is how the overview's "Xử lý ngay" opens this
 * page on pending refunds.
 */
export function FinanceRefundsPage() {
  const { t, i18n } = useTranslation('finance');
  const { params, setParams, setFilter, page } = useFilterParams();

  const reason = toRefundReason(params.get('reason'));
  const status = toRefundStatus(params.get('status'));
  const search = params.get('q') ?? '';

  const query: RefundQuery = {
    page,
    limit: PAGE_SIZE,
    ...(reason === undefined ? {} : { reason }),
    ...(status === undefined ? {} : { status }),
    ...(search === '' ? {} : { q: search }),
  };

  const refunds = useFinanceRefunds(query);
  const rows = refunds.data?.items ?? [];
  const isFiltered = reason !== undefined || status !== undefined || search !== '';
  const [allocating, setAllocating] = useState<FinanceRefundRow | null>(null);

  return (
    <PageShell width="full" header={<PageHeader subtitle={t('refunds.subtitle')} />}>
      <Stack gap="loose">
        <DataTable
          caption={t('refunds.caption')}
          columns={buildRefundColumns({
            t,
            language: i18n.language,
            onAllocate: setAllocating,
          })}
          rows={rows}
          rowKey={(row) => row.id}
          state={tableStateOf(refunds, rows.length, isFiltered)}
          pageSize={PAGE_SIZE}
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
          toolbar={
            <TableToolbar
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
              onReload={() => {
                void refunds.refetch();
              }}
              reloadLabel={t('table.reload')}
              isReloading={refunds.isFetching}
            />
          }
          footer={
            refunds.data === undefined ? null : (
              <Pagination
                page={refunds.data.meta.page}
                totalPages={refunds.data.meta.totalPages}
                summary={t('table.pageSummary', { total: refunds.data.meta.total })}
                previousLabel={t('table.previous')}
                nextLabel={t('table.next')}
                onPageChange={(next) => {
                  setFilter('page', String(next));
                }}
              />
            )
          }
        />

        <RtoChargesCard />
      </Stack>

      {allocating === null ? null : (
        <RefundAllocationDialog
          refund={allocating}
          onClose={() => {
            setAllocating(null);
          }}
        />
      )}
    </PageShell>
  );
}
