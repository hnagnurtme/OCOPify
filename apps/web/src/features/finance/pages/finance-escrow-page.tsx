import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';

import { useEscrowList } from '@/features/finance/api/use-finance';
import { buildEscrowColumns } from '@/features/finance/components/escrow-columns';
import { tableStateOf, useFilterParams } from '@/features/finance/hooks/use-filter-params';
import { ESCROW_STATUSES, toEscrowStatus, type EscrowQuery } from '@/features/finance/types';
import {
  Button,
  DataTable,
  EmptyState,
  ErrorState,
  PageHeader,
  PageShell,
  Pagination,
  Select,
  TableToolbar,
} from '@/shared/ui';

const PAGE_SIZE = 20;

/**
 * "Quản lý Ký quỹ" — `/finance/escrow`, Figma `287:10604` (DR-0045).
 *
 * Every sub-order whose money passed through escrow, newest first, with when
 * the hold ends and where the money is now. Read-only: freezing (Q50) needs a
 * reason column and an audit trail that Pha 3 adds, and early release is out
 * of this wave. Search, status and page live in the URL (rule 04 §C3).
 */
export function FinanceEscrowPage() {
  const { t, i18n } = useTranslation('finance');
  const { params, setParams, setFilter, page } = useFilterParams();

  const escrowStatus = toEscrowStatus(params.get('escrowStatus'));
  const search = params.get('q') ?? '';

  const query: EscrowQuery = {
    page,
    limit: PAGE_SIZE,
    ...(escrowStatus === undefined ? {} : { escrowStatus }),
    ...(search === '' ? {} : { q: search }),
  };

  const escrow = useEscrowList(query);
  const now = useMemo(() => new Date(), []);
  const rows = escrow.data?.items ?? [];
  const isFiltered = escrowStatus !== undefined || search !== '';

  return (
    <PageShell width="full" header={<PageHeader subtitle={t('escrow.subtitle')} />}>
      <DataTable
        caption={t('escrow.caption')}
        columns={buildEscrowColumns({ t, language: i18n.language, now })}
        rows={rows}
        rowKey={(row) => row.subOrderId}
        state={tableStateOf(escrow, rows.length, isFiltered)}
        pageSize={PAGE_SIZE}
        rowClassName={(row) =>
          row.escrowStatus === 'FROZEN' ? 'bg-destructive-light/30' : undefined
        }
        emptyState={
          <EmptyState
            isInline
            title={t('escrow.empty.title')}
            description={t('escrow.empty.description')}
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
            title={t('escrow.loadFailed')}
            action={
              <Button
                variant="outline"
                onClick={() => {
                  void escrow.refetch();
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
            searchLabel={t('escrow.search.label')}
            searchPlaceholder={t('escrow.search.placeholder')}
            clearSearchLabel={t('table.clearSearch')}
            onSearchChange={(value) => {
              setFilter('q', value);
            }}
            filters={
              <Select
                size="sm"
                aria-label={t('escrow.filter.label')}
                className="sm:w-56"
                value={escrowStatus ?? ''}
                options={[
                  { value: '', label: t('escrow.filter.all') },
                  ...ESCROW_STATUSES.map((value) => ({
                    value,
                    label: t(`escrow.filter.options.${value}`),
                  })),
                ]}
                onChange={(event) => {
                  setFilter('escrowStatus', event.target.value);
                }}
              />
            }
            onReload={() => {
              void escrow.refetch();
            }}
            reloadLabel={t('table.reload')}
            isReloading={escrow.isFetching}
          />
        }
        footer={
          escrow.data === undefined ? null : (
            <Pagination
              page={escrow.data.meta.page}
              totalPages={escrow.data.meta.totalPages}
              summary={t('table.pageSummary', { total: escrow.data.meta.total })}
              previousLabel={t('table.previous')}
              nextLabel={t('table.next')}
              onPageChange={(next) => {
                setFilter('page', String(next));
              }}
            />
          )
        }
      />
    </PageShell>
  );
}
