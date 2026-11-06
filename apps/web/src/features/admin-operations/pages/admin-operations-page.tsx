import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import {
  useVendorOperations,
  useVendorOperationsStats,
} from '@/features/admin-operations/api/use-vendor-operations';
import {
  useLiftVendorSuspension,
  useSuspendVendor,
} from '@/features/admin-operations/api/use-vendor-suspension';
import { LiftSuspensionDialog } from '@/features/admin-operations/components/lift-suspension-dialog';
import { OperationsTabs } from '@/features/admin-operations/components/operations-tabs';
import { SuspendVendorDialog } from '@/features/admin-operations/components/suspend-vendor-dialog';
import { buildVendorOperationsColumns } from '@/features/admin-operations/components/vendor-operations-columns';
import { VendorOperationsHeader } from '@/features/admin-operations/components/vendor-operations-header';
import { tableStateOf, useFilterParams } from '@/features/admin-operations/hooks/use-filter-params';
import {
  DISCIPLINE_LEVELS,
  toDisciplineLevel,
  type VendorOperationRow,
  type VendorOperationsQuery,
} from '@/features/admin-operations/types';
import {
  Button,
  DataTable,
  EmptyState,
  ErrorState,
  Pagination,
  Select,
  Stack,
  TableToolbar,
  useToast,
} from '@/shared/ui';

const PAGE_SIZE = 20;

/**
 * "Kiểm soát vận hành" (Figma `396:18097`, DR-0042 §3): each shop's paid
 * sub-orders, cancellations and cancellation rate over the last 30 days, with
 * the discipline level the API derives.
 *
 * Level, search and page live in the URL (rule 04 §C3). The cycle and the two
 * thresholds in the subtitle are read from the API, never restated (plan/09
 * §3.3). A violating shop can be locked (Q32: at least seven days, owner
 * told per Q34); a locked one can be unlocked once the floor has passed.
 */
export function AdminOperationsPage() {
  const { t, i18n } = useTranslation('adminOperations');
  const { params, setParams, setFilter, page } = useFilterParams();

  const level = toDisciplineLevel(params.get('level'));
  const search = params.get('q') ?? '';

  const query: VendorOperationsQuery = {
    page,
    limit: PAGE_SIZE,
    ...(level === undefined ? {} : { level }),
    ...(search === '' ? {} : { q: search }),
  };

  const operations = useVendorOperations(query);
  const stats = useVendorOperationsStats();
  const suspend = useSuspendVendor();
  const lift = useLiftVendorSuspension();
  const { showToast } = useToast();

  const [suspending, setSuspending] = useState<VendorOperationRow | null>(null);
  const [lifting, setLifting] = useState<VendorOperationRow | null>(null);
  const settings = stats.data ?? operations.data?.meta;

  function closeSuspend() {
    setSuspending(null);
    suspend.reset();
  }

  function closeLift() {
    setLifting(null);
    lift.reset();
  }

  const rows = operations.data?.items ?? [];
  const isFiltered = level !== undefined || search !== '';

  const state = tableStateOf(operations, rows.length, isFiltered);

  const levelOptions = [
    { value: '', label: t('operations.filter.all') },
    ...DISCIPLINE_LEVELS.map((candidate) => {
      const label = t(`operations.status.${candidate}`);
      const count = stats.data?.counts[candidate];
      return {
        value: candidate,
        label: count === undefined ? label : t('operations.filter.withCount', { label, count }),
      };
    }),
  ];

  return (
    <div className="p-4 sm:p-6">
      <OperationsTabs value="cancellation">
        <Stack gap="loose">
          <VendorOperationsHeader settings={settings} />

          <DataTable
            caption={t('operations.tableCaption')}
            columns={buildVendorOperationsColumns({
              t,
              language: i18n.language,
              now: new Date(),
              onSuspend: setSuspending,
              onLift: setLifting,
            })}
            rows={rows}
            rowKey={(row) => row.vendorId}
            state={state}
            pageSize={PAGE_SIZE}
            emptyState={
              <EmptyState
                isInline
                title={t('operations.empty.title')}
                description={t('operations.empty.description')}
              />
            }
            noResultsState={
              <EmptyState
                isInline
                title={t('operations.noResults.title')}
                description={t('operations.noResults.description')}
                action={
                  <Button
                    variant="outline"
                    onClick={() => {
                      setParams(new URLSearchParams());
                    }}
                  >
                    {t('actions.clearFilters')}
                  </Button>
                }
              />
            }
            errorState={
              <ErrorState
                isInline
                title={t('operations.error.title')}
                description={t('operations.error.description')}
                action={
                  <Button
                    variant="outline"
                    onClick={() => {
                      void operations.refetch();
                    }}
                  >
                    {t('actions.retry')}
                  </Button>
                }
              />
            }
            toolbar={
              <TableToolbar
                searchValue={search}
                searchLabel={t('operations.search.label')}
                searchPlaceholder={t('operations.search.placeholder')}
                clearSearchLabel={t('actions.clearSearch')}
                onSearchChange={(value) => {
                  setFilter('q', value);
                }}
                filters={
                  <Select
                    size="sm"
                    aria-label={t('operations.filter.label')}
                    className="sm:w-56"
                    options={levelOptions}
                    value={level ?? ''}
                    onChange={(event) => {
                      setFilter('level', event.target.value);
                    }}
                  />
                }
                onReload={() => {
                  void operations.refetch();
                  void stats.refetch();
                }}
                reloadLabel={t('actions.reload')}
                isReloading={operations.isFetching}
              />
            }
            footer={
              operations.data === undefined ? null : (
                <Pagination
                  page={operations.data.meta.page}
                  totalPages={operations.data.meta.totalPages}
                  summary={t('table.pageSummary', { total: operations.data.meta.total })}
                  previousLabel={t('table.previous')}
                  nextLabel={t('table.next')}
                  onPageChange={(next) => {
                    setFilter('page', String(next));
                  }}
                />
              )
            }
          />
        </Stack>
      </OperationsTabs>

      {suspending === null ? null : (
        <SuspendVendorDialog
          row={suspending}
          thresholds={settings?.thresholds}
          windowDays={settings?.windowDays}
          isPending={suspend.isPending}
          errorMessage={suspend.error?.message}
          onCancel={closeSuspend}
          onConfirm={(reason) => {
            const name = suspending.vendorName;
            suspend.mutate(
              { vendorId: suspending.vendorId, body: { reason } },
              {
                onSuccess: () => {
                  closeSuspend();
                  showToast({ type: 'success', message: t('suspend.done', { name }) });
                },
              },
            );
          }}
        />
      )}

      {lifting?.activeSuspension ? (
        <LiftSuspensionDialog
          vendorName={lifting.vendorName}
          suspension={lifting.activeSuspension}
          isPending={lift.isPending}
          errorMessage={lift.error?.message}
          onCancel={closeLift}
          onConfirm={(note) => {
            const name = lifting.vendorName;
            lift.mutate(
              { vendorId: lifting.vendorId, body: note === '' ? {} : { note } },
              {
                onSuccess: (result) => {
                  closeLift();
                  showToast(
                    result.reopened
                      ? { type: 'success', message: t('lift.reopened', { name }) }
                      : {
                          type: 'info',
                          title: t('lift.notReopenedTitle', { name }),
                          message: result.reopenBlockedReason ?? t('lift.notReopenedFallback'),
                        },
                  );
                },
              },
            );
          }}
        />
      ) : null}
    </div>
  );
}
