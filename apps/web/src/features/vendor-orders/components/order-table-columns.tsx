import type { TFunction } from 'i18next';

import { formatDateTime, formatMoney, isOverdue } from '@/features/vendor-orders/format';
import {
  nextActionFor,
  type VendorOrderStatus,
  type VendorOrderSummary,
} from '@/features/vendor-orders/types';
import {
  ActionsCell,
  Badge,
  Button,
  CodeCell,
  DateTimeCell,
  EmptyCell,
  IdentityCell,
  TextCell,
  type BadgeTone,
  type DataTableColumn,
} from '@/shared/ui';

/**
 * One tone per status, decided once.
 *
 * `AWAITING_CONFIRMATION` is the only warning: it is the single state where
 * the clock is running against the shop. The three states in which a package
 * is already moving share `info`, because telling `CONFIRMED` from `PACKING`
 * by colour matters far less than telling either from "something went wrong".
 */
const STATUS_TONE: Record<VendorOrderStatus, BadgeTone> = {
  PENDING_PAYMENT: 'neutral',
  AWAITING_CONFIRMATION: 'warning',
  CONFIRMED: 'info',
  PACKING: 'info',
  SHIPPING: 'info',
  DELIVERED: 'success',
  COMPLETED: 'success',
  CANCELLED: 'neutral',
  DISPUTED: 'danger',
  RETURNED: 'danger',
};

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
        <IdentityCell
          to={`/vendor/orders/${row.subOrderCode}`}
          primary={row.subOrderCode}
          secondary={row.recipientName}
        />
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
      id: 'items',
      header: t('columns.items'),
      kind: 'number',
      width: 'xs',
      priority: 2,
      cell: (row) => <span className="tabular-nums">{row.totalQuantity}</span>,
    },
    {
      id: 'payableMinor',
      header: t('columns.payable'),
      kind: 'number',
      width: 'sm',
      cell: (row) => (
        <span className="tabular-nums">{formatMoney(language, row.payableMinor)}</span>
      ),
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
      /* The deadline, and the one place the row says it has been missed. The
         word is beside the colour, never instead of it: colour alone excludes
         roughly one reader in twelve (rule 11 §G2). */
      id: 'confirmByAt',
      header: t('columns.confirmBy'),
      width: 'sm',
      priority: 3,
      cell: (row) => {
        const deadline = formatDateTime(language, row.confirmByAt);
        if (deadline === null) return <EmptyCell />;
        return isOverdue(row.confirmByAt, row.confirmedAt) ? (
          <Badge tone="danger">{`${t('list.overdue')} · ${deadline}`}</Badge>
        ) : (
          <TextCell value={deadline} />
        );
      },
    },
    {
      id: 'actions',
      header: t('columns.actions'),
      kind: 'actions',
      width: 'sm',
      hideable: false,
      cell: (row) => {
        const action = nextActionFor(row.status);
        if (action === null) return <EmptyCell />;

        return (
          <ActionsCell>
            <Button
              size="sm"
              variant="outline"
              isLoading={pendingCode === row.subOrderCode}
              onClick={() => {
                onAdvance(row);
              }}
            >
              {t(`actions.${action}`)}
            </Button>
          </ActionsCell>
        );
      },
    },
  ];
}
