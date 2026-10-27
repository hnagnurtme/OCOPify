import type { TFunction } from 'i18next';
import { Link } from 'react-router-dom';

import { STATUS_TONE } from '@/features/vendor-orders/components/order-status';
import {
  formatDateTime,
  formatMoney,
  isOverdue,
  remainingUntil,
} from '@/features/vendor-orders/format';
import { nextActionFor, type VendorOrderSummary } from '@/features/vendor-orders/types';
import {
  ActionsCell,
  Badge,
  Button,
  CodeCell,
  DateTimeCell,
  EmptyCell,
  IdentityCell,
  TextCell,
  buttonVariants,
  type DataTableColumn,
} from '@/shared/ui';

export interface OrderColumnsOptions {
  t: TFunction<'vendorOrders'>;
  language: string;
  /** The sub-order code a step is running on, so only that row's button waits. */
  pendingCode: string | null;
  onAdvance: (row: VendorOrderSummary) => void;
}

/**
 * The column set, built as a function so the page owns the state the action
 * cell reads. Column definitions stay with the page by design — `DataTable`
 * owns the markup and the six states, nothing else (rule 11 §D8).
 *
 * The order and the headings follow Figma `214:6465`: `Mã đơn`, `Khách hàng`,
 * `SL`, `Tổng tiền`, `Trạng thái`, `Thời hạn SLA`, `Thao tác`. The customer is
 * a column of its own rather than a second line under the code, which is where
 * it used to live: a desk scanning for one buyer's order had to read two lines
 * per row to do it. Figma's `Sản phẩm` column has no column here because the
 * list endpoint returns `itemCount` and `totalQuantity` and no product names —
 * see the DR-0037 deviation table.
 *
 * Three columns Figma does not draw — net earning, tracking code, created at —
 * are kept at `priority` 2–3, so they fold away first on a narrow screen and
 * stay reachable from the column menu.
 *
 * No column is `sortable`: `QueryVendorOrdersSchema` allow-lists a direction
 * (`sortOrder`) and no field, so every sort is by `created_at`. Marking a
 * header sortable would be a 422 the first time somebody clicks it, not a
 * type error.
 */
export function buildOrderColumns({
  t,
  language,
  pendingCode,
  onAdvance,
}: OrderColumnsOptions): readonly DataTableColumn<VendorOrderSummary>[] {
  return [
    {
      id: 'subOrderCode',
      header: t('columns.code'),
      width: 'fill',
      hideable: false,
      /* `max-w-0` is what lets a table cell truncate; without it the column
         takes the width of the longest code. */
      className: 'max-w-0 min-w-44',
      cell: (row) => (
        <IdentityCell to={`/vendor/orders/${row.subOrderCode}`} primary={row.subOrderCode} />
      ),
    },
    {
      id: 'customer',
      header: t('columns.customer'),
      width: 'sm',
      className: 'max-w-0 min-w-36',
      cell: (row) => <TextCell value={row.recipientName} />,
    },
    {
      id: 'items',
      header: t('columns.quantity'),
      kind: 'number',
      width: 'xs',
      cell: (row) => <span className="tabular-nums">{row.totalQuantity}</span>,
    },
    {
      id: 'payableMinor',
      header: t('columns.total'),
      kind: 'number',
      width: 'sm',
      cell: (row) => (
        <span className="tabular-nums">{formatMoney(language, row.payableMinor)}</span>
      ),
    },
    {
      id: 'status',
      header: t('columns.status'),
      kind: 'status',
      width: 'sm',
      cell: (row) => <Badge tone={STATUS_TONE[row.status]}>{t(`status.${row.status}`)}</Badge>,
    },
    {
      /*
       * Figma writes a duration here ("Còn 18h"), not an instant, and writes
       * "Đã xác nhận" in the muted tone once the clock has stopped. Overdue is
       * the one case that keeps the badge: the word is beside the colour, never
       * instead of it, because colour alone excludes roughly one reader in
       * twelve (rule 11 §G2).
       */
      id: 'confirmByAt',
      header: t('columns.sla'),
      width: 'sm',
      cell: (row) => <SlaCell row={row} t={t} language={language} />,
    },
    {
      id: 'vendorNetEarningMinor',
      header: t('columns.netEarning'),
      kind: 'number',
      width: 'sm',
      priority: 3,
      cell: (row) => (
        <span className="tabular-nums">{formatMoney(language, row.vendorNetEarningMinor)}</span>
      ),
    },
    {
      id: 'trackingCode',
      header: t('columns.tracking'),
      kind: 'code',
      width: 'sm',
      priority: 3,
      className: 'max-w-32',
      cell: (row) => <CodeCell value={row.trackingCode} />,
    },
    {
      id: 'createdAt',
      header: t('columns.createdAt'),
      kind: 'datetime',
      width: 'sm',
      priority: 2,
      cell: (row) => <DateTimeCell value={formatDateTime(language, row.createdAt)} />,
    },
    {
      id: 'actions',
      header: t('columns.actions'),
      kind: 'actions',
      width: 'md',
      hideable: false,
      cell: (row) => {
        const action = nextActionFor(row.status);

        return (
          <ActionsCell>
            {action === null ? null : (
              <Button
                size="sm"
                isLoading={pendingCode === row.subOrderCode}
                onClick={() => {
                  onAdvance(row);
                }}
              >
                {t(`actions.${action}`)}
              </Button>
            )}
            {/*
              Figma gives every row a `Chi tiết` button beside the step button.
              It is an anchor and not a `<Button>` with an `onClick`, so the
              keyboard reaches it, the screen reader calls it a link and
              "open in new tab" works — the identity cell links to the same
              place, but a reader who has already crossed to the right-hand
              side of a nine-column row should not have to travel back.
            */}
            <Link
              to={`/vendor/orders/${row.subOrderCode}`}
              className={buttonVariants({ variant: 'outline', size: 'sm' })}
            >
              {t('actions.detail')}
            </Link>
          </ActionsCell>
        );
      },
    },
  ];
}

function SlaCell({
  row,
  t,
  language,
}: {
  row: VendorOrderSummary;
  t: TFunction<'vendorOrders'>;
  language: string;
}) {
  if (isOverdue(row.confirmByAt, row.confirmedAt)) {
    return <Badge tone="danger">{t('list.overdue')}</Badge>;
  }

  if (row.confirmedAt !== null) {
    return <span className="text-muted-foreground text-label">{t('list.sla.confirmed')}</span>;
  }

  const left = remainingUntil(row.confirmByAt);
  if (left === null) {
    const deadline = formatDateTime(language, row.confirmByAt);
    return deadline === null ? <EmptyCell /> : <TextCell value={deadline} />;
  }

  return (
    <span className="text-warning text-label font-semibold">
      {t('list.sla.remaining', {
        left: t(`list.sla.duration.${left.unit}`, { count: left.value }),
      })}
    </span>
  );
}
