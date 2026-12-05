import { Eye } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';

import { vendorOrderPath } from '@/features/vendor-finance/endpoints';
import { formatDate, formatMoney } from '@/features/vendor-finance/format';
import type { VendorPayout, VendorPayoutMeta } from '@/features/vendor-finance/types';
import {
  OpsDataTable,
  OpsPagination,
  OpsStatusBadge,
  OpsTableToolbar,
  RowActions,
  type OpsTableColumn,
} from '@/shared/components';
import {
  Button,
  CodeCell,
  DateTimeCell,
  EmptyState,
  ErrorState,
  TEXT_LINK,
  type DataTableState,
} from '@/shared/ui';

export interface PayoutsTableCardProps {
  rows: readonly VendorPayout[];
  meta: VendorPayoutMeta | undefined;
  state: DataTableState;
  isRefetchError?: boolean | undefined;
  isReloading?: boolean | undefined;
  pageSize?: number | undefined;
  onRetry?: (() => void) | undefined;
  onPageChange: (page: number) => void;
  onPageSizeChange?: ((size: number) => void) | undefined;
}

/**
 * `Payouts-Table-Card` of Figma `200:14226`: "Lịch sử chi trả & Sao kê chi
 * tiết".
 *
 * One row is one settled sub-order, not one period: `recordVendorPayout`
 * writes a ledger entry per sub-order and there is no batch to group them by
 * (plan/08 §3.2). The table is longer than the drawing, and that length is the
 * truthful shape of the data.
 *
 * "Sao kê chi tiết" is therefore a link to the order itself, built from a
 * string: this feature must not import from `features/vendor-orders`
 * (plan/08 §5).
 */
export function PayoutsTableCard({
  rows,
  meta,
  state,
  isRefetchError = false,
  isReloading = false,
  pageSize = 20,
  onRetry,
  onPageChange,
  onPageSizeChange,
}: PayoutsTableCardProps) {
  const { t, i18n } = useTranslation(['vendorFinance', 'common']);

  const columns: readonly OpsTableColumn<VendorPayout>[] = [
    {
      id: 'subOrderCode',
      header: t('payouts.columns.subOrder'),
      kind: 'identity',
      hideable: false,
      cell: (row) =>
        row.subOrderCode === null ? (
          <span className="text-muted-foreground">{t('payouts.unknownOrder')}</span>
        ) : (
          <Link className={TEXT_LINK} to={vendorOrderPath(row.subOrderCode)}>
            {row.subOrderCode}
          </Link>
        ),
    },
    {
      id: 'settledAt',
      header: t('payouts.columns.settledAt'),
      kind: 'datetime',
      width: 'sm',
      cell: (row) => <DateTimeCell value={formatDate(i18n.language, row.settledAt)} />,
    },
    {
      id: 'amountMinor',
      header: t('payouts.columns.amount'),
      kind: 'number',
      width: 'sm',
      cell: (row) => (
        <span className="font-semibold tabular-nums">
          {formatMoney(i18n.language, row.amountMinor)}
        </span>
      ),
    },
    {
      id: 'balanceAfterMinor',
      header: t('payouts.columns.balanceAfter'),
      kind: 'number',
      width: 'sm',
      priority: 2,
      cell: (row) => (
        <span className="tabular-nums">{formatMoney(i18n.language, row.balanceAfterMinor)}</span>
      ),
    },
    {
      id: 'bankTransferRef',
      header: t('payouts.columns.reference'),
      kind: 'code',
      width: 'md',
      priority: 3,
      cell: (row) => <CodeCell value={row.bankTransferRef} />,
    },
    /*
     * Figma `200:14226` ends the row with a status chip. Every row here is a
     * `PAYOUT` ledger entry, which is written only once the money has left —
     * so the chip is a constant, and a column that could read anything else
     * would be inventing a state the ledger does not record.
     */
    {
      id: 'status',
      header: t('payouts.columns.status'),
      kind: 'status',
      width: 'sm',
      cell: () => <OpsStatusBadge tone="success" label={t('payouts.settled')} />,
    },
    {
      id: 'actions',
      header: t('table.actions', { ns: 'common' }),
      kind: 'actions',
      width: 'xs',
      sticky: 'right',
      hideable: false,
      cell: (row) => (
        <RowActions
          actions={
            row.subOrderCode === null
              ? []
              : [
                  {
                    key: 'order-detail',
                    label: `${t('table.viewDetails', { ns: 'common' })} ${row.subOrderCode}`,
                    icon: Eye,
                    to: vendorOrderPath(row.subOrderCode),
                  },
                ]
          }
        />
      ),
    },
  ];

  return (
    <OpsDataTable
      tableId="vendor-payouts"
      caption={t('payouts.tableCaption')}
      cardHeader={{ title: t('payouts.tableCaption') }}
      columns={columns}
      rows={rows}
      rowKey={(row) => row.id}
      state={state}
      isRefetchError={isRefetchError}
      pageSize={pageSize}
      {...(onRetry === undefined ? {} : { onRetry })}
      toolbar={(columnsControl) => (
        <OpsTableToolbar
          columnsControl={columnsControl}
          {...(onRetry === undefined ? {} : { onReload: onRetry })}
          reloadLabel={t('table.reload', { ns: 'common' })}
          isReloading={isReloading}
        />
      )}
      emptyState={
        <EmptyState
          isInline
          title={t('payouts.empty.title')}
          description={t('payouts.empty.description')}
        />
      }
      errorState={
        <ErrorState
          isInline
          title={t('common.loadFailed')}
          {...(onRetry === undefined
            ? {}
            : {
                action: (
                  <Button variant="outline" onClick={onRetry}>
                    {t('table.retry', { ns: 'common' })}
                  </Button>
                ),
              })}
        />
      }
      footer={
        meta === undefined || meta.totalPages <= 1 ? (
          <p className="text-muted-foreground text-label">
            {t('payouts.total', {
              amount: formatMoney(i18n.language, meta?.totalAmountMinor ?? 0),
            })}
          </p>
        ) : (
          <div className="flex flex-col gap-2">
            <p className="text-muted-foreground text-label">
              {t('payouts.total', {
                amount: formatMoney(i18n.language, meta.totalAmountMinor),
              })}
            </p>
            <OpsPagination
              page={meta.page}
              totalPages={meta.totalPages}
              total={meta.total}
              pageSize={pageSize}
              summary={t('payouts.pageSummary', { total: meta.total })}
              previousLabel={t('common.previous')}
              nextLabel={t('common.next')}
              onPageChange={onPageChange}
              {...(onPageSizeChange === undefined ? {} : { onPageSizeChange })}
            />
          </div>
        )
      }
    />
  );
}
