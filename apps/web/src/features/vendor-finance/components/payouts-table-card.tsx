import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';

import { vendorOrderPath } from '@/features/vendor-finance/endpoints';
import { formatDate, formatMoney } from '@/features/vendor-finance/format';
import type { VendorPayout, VendorPayoutMeta } from '@/features/vendor-finance/types';
import {
  Badge,
  DataTable,
  EmptyState,
  Pagination,
  TEXT_LINK,
  type DataTableColumn,
  type DataTableState,
} from '@/shared/ui';

export interface PayoutsTableCardProps {
  rows: readonly VendorPayout[];
  meta: VendorPayoutMeta | undefined;
  state: DataTableState;
  onPageChange: (page: number) => void;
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
export function PayoutsTableCard({ rows, meta, state, onPageChange }: PayoutsTableCardProps) {
  const { t, i18n } = useTranslation('vendorFinance');

  const columns: readonly DataTableColumn<VendorPayout>[] = [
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
      cell: (row) => formatDate(i18n.language, row.settledAt),
    },
    {
      id: 'amountMinor',
      header: t('payouts.columns.amount'),
      kind: 'number',
      width: 'sm',
      cell: (row) => formatMoney(i18n.language, row.amountMinor),
    },
    {
      id: 'balanceAfterMinor',
      header: t('payouts.columns.balanceAfter'),
      kind: 'number',
      width: 'sm',
      priority: 2,
      cell: (row) => formatMoney(i18n.language, row.balanceAfterMinor),
    },
    {
      id: 'bankTransferRef',
      header: t('payouts.columns.reference'),
      kind: 'code',
      width: 'md',
      priority: 3,
      cell: (row) => row.bankTransferRef ?? '',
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
      cell: () => <Badge tone="success">{t('payouts.settled')}</Badge>,
    },
  ];

  return (
    <DataTable
      caption={t('payouts.tableCaption')}
      columns={columns}
      rows={rows}
      rowKey={(row) => row.id}
      state={state}
      emptyState={
        <EmptyState title={t('payouts.empty.title')} description={t('payouts.empty.description')} />
      }
      footer={
        meta === undefined || meta.totalPages <= 1 ? (
          <p className="text-muted-foreground text-label">
            {t('payouts.total', {
              amount: formatMoney(i18n.language, meta?.totalAmountMinor ?? 0),
            })}
          </p>
        ) : (
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-muted-foreground text-label">
              {t('payouts.total', {
                amount: formatMoney(i18n.language, meta.totalAmountMinor),
              })}
            </p>
            <Pagination
              page={meta.page}
              totalPages={meta.totalPages}
              summary={t('payouts.pageSummary', { total: meta.total })}
              previousLabel={t('common.previous')}
              nextLabel={t('common.next')}
              onPageChange={onPageChange}
            />
          </div>
        )
      }
    />
  );
}
