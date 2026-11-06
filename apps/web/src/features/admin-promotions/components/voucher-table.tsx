import type { UseQueryResult } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';

import {
  buildVoucherColumns,
  type VoucherRowHandlers,
} from '@/features/admin-promotions/components/voucher-table-columns';
import { formatCount } from '@/features/admin-promotions/format';
import {
  PLATFORM_VOUCHER_STATES,
  type PlatformVoucherList,
  type PlatformVoucherState,
} from '@/features/admin-promotions/types';
import type { ApiError } from '@/lib/http/client';
import {
  Button,
  DataTable,
  EmptyState,
  ErrorState,
  Pagination,
  Tabs,
  type DataTableState,
} from '@/shared/ui';

const PAGE_SIZE = 20;
const ALL = 'all';

interface VoucherTableProps extends VoucherRowHandlers {
  query: UseQueryResult<PlatformVoucherList, ApiError>;
  state: PlatformVoucherState | undefined;
  /** From the stats endpoint; the header line is left out until it arrives. */
  runningCount: number | undefined;
  resumingId: string | null;
  onStateChange: (state: PlatformVoucherState | undefined) => void;
  onPageChange: (page: number) => void;
}

/**
 * "Danh sách Voucher Toàn sàn". Figma draws no filter; the tabs are the
 * `?state=` the list endpoint already takes, so an admin looking for the paused
 * ones does not page through every voucher the platform ever ran.
 */
export function VoucherTable({
  query,
  state,
  runningCount,
  resumingId,
  onStateChange,
  onPageChange,
  ...handlers
}: VoucherTableProps) {
  const { t, i18n } = useTranslation('adminPromotions');
  const rows = query.data?.items ?? [];
  const meta = query.data?.meta;

  const tableState: DataTableState = query.isError
    ? 'error'
    : query.isPending
      ? 'loading'
      : query.isFetching
        ? 'reloading'
        : rows.length === 0
          ? state === undefined
            ? 'empty'
            : 'no-results'
          : 'ready';

  const columns = buildVoucherColumns({ t, language: i18n.language, resumingId, ...handlers });

  return (
    <section aria-labelledby="platform-voucher-table-heading" className="space-y-3">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 id="platform-voucher-table-heading" className="text-heading text-foreground">
          {t('table.title')}
        </h2>
        {runningCount === undefined ? null : (
          <p className="text-muted-foreground text-label">
            {t('table.runningSummary', {
              count: runningCount,
              formatted: formatCount(i18n.language, runningCount),
            })}
          </p>
        )}
      </div>

      <Tabs
        label={t('table.filterLabel')}
        value={state ?? ALL}
        options={[ALL, ...PLATFORM_VOUCHER_STATES].map((value) => ({
          value,
          label: t(`tabs.${value}`),
        }))}
        onValueChange={(value) => {
          onStateChange(PLATFORM_VOUCHER_STATES.find((candidate) => candidate === value));
        }}
      >
        <DataTable
          caption={t('table.caption')}
          columns={columns}
          rows={rows}
          rowKey={(row) => row.id}
          state={tableState}
          pageSize={PAGE_SIZE}
          emptyState={
            <EmptyState
              isInline
              title={t('table.empty.title')}
              description={t('table.empty.description')}
            />
          }
          noResultsState={<EmptyState isInline title={t('table.empty.noResults')} />}
          errorState={
            <ErrorState
              isInline
              title={t('table.loadFailed')}
              action={
                <Button
                  variant="outline"
                  onClick={() => {
                    void query.refetch();
                  }}
                >
                  {t('common.retry')}
                </Button>
              }
            />
          }
          footer={
            meta === undefined || meta.totalPages <= 1 ? null : (
              <Pagination
                page={meta.page}
                totalPages={meta.totalPages}
                summary={t('table.pageSummary', { total: meta.total })}
                previousLabel={t('common.previous')}
                nextLabel={t('common.next')}
                onPageChange={onPageChange}
              />
            )
          }
        />
      </Tabs>
    </section>
  );
}
