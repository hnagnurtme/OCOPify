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
  OpsDataTable,
  OpsPagination,
  OpsTableToolbar,
  resolveTableState,
} from '@/shared/components';
import { Button, EmptyState, ErrorState, Tabs } from '@/shared/ui';

const ALL = 'all';

interface VoucherTableProps extends VoucherRowHandlers {
  query: UseQueryResult<PlatformVoucherList, ApiError>;
  state: PlatformVoucherState | undefined;
  pageSize: number;
  /** From the stats endpoint; the header line is left out until it arrives. */
  runningCount: number | undefined;
  resumingId: string | null;
  onStateChange: (state: PlatformVoucherState | undefined) => void;
  onPageChange: (page: number) => void;
  onPageSizeChange: (pageSize: number) => void;
}

/**
 * "Danh sách Voucher Toàn sàn" built on `OpsDataTable` + `OpsTableToolbar` +
 * `RowActions` with column visibility and sticky right actions.
 */
export function VoucherTable({
  query,
  state,
  pageSize,
  runningCount,
  resumingId,
  onStateChange,
  onPageChange,
  onPageSizeChange,
  ...handlers
}: VoucherTableProps) {
  const { t, i18n } = useTranslation('adminPromotions');
  const rows = query.data?.items ?? [];
  const meta = query.data?.meta;

  const resolvedState = resolveTableState({
    query,
    hasData: query.data !== undefined,
    rowCount: rows.length,
    hasFilters: state !== undefined,
  });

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
        <OpsDataTable
          tableId="admin-vouchers"
          caption={t('table.caption')}
          columns={columns}
          rows={rows}
          rowKey={(row) => row.id}
          state={resolvedState.state}
          isRefetchError={resolvedState.isRefetchError}
          onRetry={() => {
            void query.refetch();
          }}
          pageSize={pageSize}
          toolbar={(columnsControl) => (
            <OpsTableToolbar
              columnsControl={columnsControl}
              onReload={() => {
                void query.refetch();
              }}
              isReloading={query.isFetching}
            />
          )}
          emptyState={
            <EmptyState
              isInline
              title={t('table.empty.title')}
              description={t('table.empty.description')}
            />
          }
          noResultsState={
            <EmptyState
              isInline
              title={t('table.empty.noResults')}
              action={
                <Button
                  variant="outline"
                  onClick={() => {
                    onStateChange(undefined);
                  }}
                >
                  {t('tabs.all')}
                </Button>
              }
            />
          }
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
            meta === undefined ? null : (
              <OpsPagination
                page={meta.page}
                pageSize={pageSize}
                total={meta.total}
                totalPages={meta.totalPages}
                summary={t('table.pageSummary', { total: meta.total })}
                hideWhenSinglePage
                onPageChange={onPageChange}
                onPageSizeChange={onPageSizeChange}
              />
            )
          }
        />
      </Tabs>
    </section>
  );
}
