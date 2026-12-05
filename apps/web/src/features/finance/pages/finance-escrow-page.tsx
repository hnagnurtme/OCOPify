import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { useEscrowList } from '@/features/finance/api/use-finance';
import { useEscrowHold } from '@/features/finance/api/use-finance-ops';
import { messageOf } from '@/features/finance/components/error-message';
import { buildEscrowColumns } from '@/features/finance/components/escrow-columns';
import { NoteDialog } from '@/features/finance/components/note-dialog';
import { useFilterParams } from '@/features/finance/hooks/use-filter-params';
import {
  ESCROW_STATUSES,
  toEscrowStatus,
  type EscrowQuery,
  type EscrowRow,
} from '@/features/finance/types';
import {
  OpsDataTable,
  OpsPagination,
  OpsTableToolbar,
  resolveTableState,
} from '@/shared/components';
import {
  Button,
  EmptyState,
  ErrorState,
  PageHeader,
  PageShell,
  Select,
  useToast,
} from '@/shared/ui';

/**
 * "Quản lý Ký quỹ" — `/finance/escrow`, Figma `287:10604` (DR-0045).
 *
 * Every sub-order whose money passed through escrow, newest first, with when
 * the hold ends and where the money is now. "Phong tỏa" (Q50) freezes a held
 * escrow with a reason in the audit log; the desk lifts only its own freezes.
 * Early release stays out of this wave (Q50). Search, status and page live in
 * the URL (rule 04 §C3).
 */
export function FinanceEscrowPage() {
  const { t, i18n } = useTranslation('finance');
  const { params, setParams, setFilter, page, pageSize } = useFilterParams();

  const escrowStatus = toEscrowStatus(params.get('escrowStatus'));
  const search = params.get('q') ?? '';

  const query: EscrowQuery = {
    page,
    limit: pageSize,
    ...(escrowStatus === undefined ? {} : { escrowStatus }),
    ...(search === '' ? {} : { q: search }),
  };

  const escrow = useEscrowList(query);
  const now = useMemo(() => new Date(), []);
  const rows = escrow.data?.items ?? [];
  const isFiltered = escrowStatus !== undefined || search !== '';

  const { showToast } = useToast();
  const hold = useEscrowHold();
  const [target, setTarget] = useState<{ row: EscrowRow; action: 'freeze' | 'unfreeze' } | null>(
    null,
  );

  return (
    <PageShell width="full" header={<PageHeader subtitle={t('escrow.subtitle')} />}>
      <OpsDataTable
        tableId="finance-escrow"
        caption={t('escrow.caption')}
        columns={buildEscrowColumns({
          t,
          language: i18n.language,
          now,
          onHold: (row, action) => {
            hold.reset();
            setTarget({ row, action });
          },
        })}
        rows={rows}
        rowKey={(row) => row.subOrderId}
        {...resolveTableState({
          query: escrow,
          hasData: escrow.data !== undefined,
          rowCount: rows.length,
          hasFilters: isFiltered,
        })}
        pageSize={pageSize}
        onRetry={() => {
          void escrow.refetch();
        }}
        rowClassName={(row) => (row.escrowStatus === 'FROZEN' ? 'bg-destructive-light' : undefined)}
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
        toolbar={(columnsControl) => (
          <OpsTableToolbar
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
            columnsControl={columnsControl}
            onReload={() => {
              void escrow.refetch();
            }}
            reloadLabel={t('table.reload')}
            isReloading={escrow.isFetching}
          />
        )}
        footer={
          escrow.data === undefined ? null : (
            <OpsPagination
              page={escrow.data.meta.page}
              totalPages={escrow.data.meta.totalPages}
              total={escrow.data.meta.total}
              pageSize={pageSize}
              summary={t('table.pageSummary', { total: escrow.data.meta.total })}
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

      {target === null ? null : (
        <NoteDialog
          title={t(`escrow.holdDialog.${target.action}.title`, { code: target.row.subOrderCode })}
          description={
            <>
              <p>{t(`escrow.holdDialog.${target.action}.description`)}</p>
              {hold.isError ? (
                <p className="text-destructive text-label mt-2">
                  {messageOf(hold.error, t('escrow.holdDialog.failed'))}
                </p>
              ) : null}
            </>
          }
          label={t('escrow.holdDialog.reasonLabel')}
          confirmLabel={t(`escrow.holdDialog.${target.action}.confirm`)}
          tone={target.action === 'freeze' ? 'destructive' : 'primary'}
          isPending={hold.isPending}
          onClose={() => {
            setTarget(null);
          }}
          onConfirm={(reason) => {
            hold.mutate(
              { subOrderId: target.row.subOrderId, action: target.action, reason },
              {
                onSuccess: () => {
                  showToast({
                    type: 'success',
                    message: t(`escrow.holdDialog.${target.action}.done`, {
                      code: target.row.subOrderCode,
                    }),
                  });
                  setTarget(null);
                },
              },
            );
          }}
        />
      )}
    </PageShell>
  );
}
