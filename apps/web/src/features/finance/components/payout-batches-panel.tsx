import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';

import { usePayoutBatches } from '@/features/finance/api/use-payouts';
import {
  CreatePayoutBatchDialog,
  formatPeriodDay,
} from '@/features/finance/components/payout-dialogs';
import { formatAmount, formatCount } from '@/features/finance/format';
import { tableStateOf, type FilterParams } from '@/features/finance/hooks/use-filter-params';
import {
  PAYOUT_BATCH_STATUSES,
  type PayoutBatch,
  type PayoutBatchStatus,
} from '@/features/finance/model';
import {
  Button,
  DataTable,
  EmptyState,
  ErrorState,
  Pagination,
  Select,
  StatusChip,
  TEXT_LINK,
  TableToolbar,
  TextCell,
  type BadgeTone,
  type DataTableColumn,
} from '@/shared/ui';

const PAGE_SIZE = 20;

export const BATCH_TONE: Record<PayoutBatchStatus, BadgeTone> = {
  DRAFT: 'neutral',
  PENDING_APPROVAL: 'warning',
  APPROVED: 'info',
  PAID: 'success',
  CANCELLED: 'neutral',
};

function toBatchStatus(value: string | null): PayoutBatchStatus | undefined {
  return PAYOUT_BATCH_STATUSES.find((status) => status === value);
}

/**
 * "Đối soát & Chi trả" (Figma `287:10966`): the payout periods, newest first.
 * A row opens its detail in place (`?batch=`), so the sidebar keeps one entry.
 */
export function PayoutBatchesPanel({ filters }: { filters: FilterParams }) {
  const { t, i18n } = useTranslation('finance');
  const { params, setFilter, linkTo, page } = filters;
  const status = toBatchStatus(params.get('status'));
  const batches = usePayoutBatches({
    page,
    limit: PAGE_SIZE,
    ...(status === undefined ? {} : { status }),
  });
  const [isCreating, setIsCreating] = useState(false);
  const rows = batches.data?.items ?? [];
  const amount = (value: number) => formatAmount(i18n.language, value);

  const columns: readonly DataTableColumn<PayoutBatch>[] = [
    {
      id: 'code',
      header: t('payouts.columns.code'),
      kind: 'code',
      hideable: false,
      cell: (row) => (
        <Link
          className={TEXT_LINK}
          to={linkTo({ batch: row.id, page: undefined, status: undefined })}
        >
          {row.batchCode}
        </Link>
      ),
    },
    {
      id: 'period',
      header: t('payouts.columns.period'),
      width: 'md',
      cell: (row) => (
        <TextCell
          value={`${formatPeriodDay(i18n.language, row.periodStart)} – ${formatPeriodDay(
            i18n.language,
            row.periodEnd,
          )}`}
        />
      ),
    },
    {
      id: 'partners',
      header: t('payouts.columns.partners'),
      kind: 'number',
      priority: 2,
      cell: (row) => (
        <span className="tabular-nums">{formatCount(i18n.language, row.itemCount)}</span>
      ),
    },
    {
      id: 'total',
      header: t('payouts.columns.total'),
      kind: 'number',
      cell: (row) => (
        <TextCell
          value={amount(row.totalNetMinor)}
          secondary={
            row.paidNetMinor > 0
              ? t('payouts.columns.paidPart', { amount: amount(row.paidNetMinor) })
              : null
          }
        />
      ),
    },
    {
      id: 'status',
      header: t('payouts.columns.status'),
      kind: 'status',
      hideable: false,
      cell: (row) => (
        <StatusChip tone={BATCH_TONE[row.status]} label={t(`payouts.status.${row.status}`)} />
      ),
    },
  ];

  return (
    <>
      <DataTable
        caption={t('payouts.caption')}
        columns={columns}
        rows={rows}
        rowKey={(row) => row.id}
        state={tableStateOf(batches, rows.length, status !== undefined)}
        pageSize={PAGE_SIZE}
        emptyState={
          <EmptyState
            isInline
            title={t('payouts.empty.title')}
            description={t('payouts.empty.description')}
            action={
              <Button
                onClick={() => {
                  setIsCreating(true);
                }}
              >
                {t('payouts.create.open')}
              </Button>
            }
          />
        }
        noResultsState={<EmptyState isInline title={t('table.noResults')} />}
        errorState={
          <ErrorState
            isInline
            title={t('payouts.loadFailed')}
            action={
              <Button
                variant="outline"
                onClick={() => {
                  void batches.refetch();
                }}
              >
                {t('common.retry')}
              </Button>
            }
          />
        }
        toolbar={
          <TableToolbar
            filters={
              <Select
                size="sm"
                aria-label={t('payouts.filter.label')}
                className="sm:w-56"
                value={status ?? ''}
                options={[
                  { value: '', label: t('payouts.filter.all') },
                  ...PAYOUT_BATCH_STATUSES.map((value) => ({
                    value,
                    label: t(`payouts.status.${value}`),
                  })),
                ]}
                onChange={(event) => {
                  setFilter('status', event.target.value);
                }}
              />
            }
            actions={
              <Button
                size="sm"
                onClick={() => {
                  setIsCreating(true);
                }}
              >
                {t('payouts.create.open')}
              </Button>
            }
            onReload={() => {
              void batches.refetch();
            }}
            reloadLabel={t('table.reload')}
            isReloading={batches.isFetching}
          />
        }
        footer={
          batches.data === undefined ? null : (
            <Pagination
              page={batches.data.meta.page}
              totalPages={batches.data.meta.totalPages}
              summary={t('table.pageSummary', { total: batches.data.meta.total })}
              previousLabel={t('table.previous')}
              nextLabel={t('table.next')}
              onPageChange={(next) => {
                setFilter('page', String(next));
              }}
            />
          )
        }
      />

      {isCreating ? (
        <CreatePayoutBatchDialog
          onClose={() => {
            setIsCreating(false);
          }}
          onCreated={(batchId) => {
            setIsCreating(false);
            setFilter('batch', batchId);
          }}
        />
      ) : null}
    </>
  );
}
