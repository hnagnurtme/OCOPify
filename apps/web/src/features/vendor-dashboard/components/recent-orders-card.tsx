import { Eye } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';

import { formatDateTime, formatMoney } from '@/features/vendor-dashboard/format';
import {
  useVendorOrders,
  type VendorOrderQuery,
  type VendorOrderStatus,
  type VendorOrderSummary,
} from '@/features/vendor-orders';
import {
  OpsDataTable,
  OpsStatusBadge,
  RowActions,
  resolveTableState,
  type OpsTableColumn,
} from '@/shared/components';
import { Button, EmptyState, ErrorState, TEXT_LINK, type BadgeTone } from '@/shared/ui';

/**
 * Five rows, newest first — `limit=5` is the whole of what `plan/08` §4.3 asks
 * this block to read. A module constant so the query key stays referentially
 * stable between renders.
 */
const RECENT_QUERY: VendorOrderQuery = { page: 1, limit: 5, sortOrder: 'desc' };

/**
 * The tone of each status, repeated from the order desk on purpose: the two
 * screens must agree, and the column definitions of `/vendor/orders` are not
 * exported across the feature boundary (rule 04 §A2). The labels themselves
 * are not repeated — they come from the `vendorOrders` namespace, so there is
 * exactly one Vietnamese wording of "Chờ xác nhận" in the app.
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

/** `Recent-Orders` of Figma `200:13299`. */
export function RecentOrdersCard({ vendorId }: { vendorId?: string | undefined } = {}) {
  const { t, i18n } = useTranslation(['vendorDashboard', 'vendorOrders', 'common']);
  const orders = useVendorOrders(RECENT_QUERY, vendorId);

  const rows = orders.data?.items ?? [];

  const actionsColumn: OpsTableColumn<VendorOrderSummary>[] =
    vendorId === undefined
      ? [
          {
            id: 'actions',
            header: t('table.actions', { ns: 'common' }),
            kind: 'actions',
            width: 'xs',
            sticky: 'right',
            hideable: false,
            cell: (row) => (
              <RowActions
                actions={[
                  {
                    key: 'view',
                    label: `${t('table.viewDetails', { ns: 'common' })} ${row.subOrderCode}`,
                    icon: Eye,
                    to: `/vendor/orders/${row.subOrderCode}`,
                  },
                ]}
              />
            ),
          },
        ]
      : [];

  const columns: readonly OpsTableColumn<VendorOrderSummary>[] = [
    {
      id: 'subOrderCode',
      header: t('recent.columns.code'),
      hideable: false,
      cell: (row) => (
        <div>
          {vendorId === undefined ? (
            <Link className={TEXT_LINK} to={`/vendor/orders/${row.subOrderCode}`}>
              {row.subOrderCode}
            </Link>
          ) : (
            <span className="font-semibold">{row.subOrderCode}</span>
          )}
          <span className="text-muted-foreground text-caption block normal-case tabular-nums">
            {formatDateTime(i18n.language, row.createdAt)}
          </span>
        </div>
      ),
    },
    {
      id: 'customer',
      header: t('recent.columns.customer'),
      width: 'fill',
      cell: (row) =>
        row.recipientName ?? (
          <span className="text-muted-foreground">{t('recent.unknownCustomer')}</span>
        ),
    },
    {
      id: 'items',
      header: t('recent.columns.items'),
      priority: 2,
      cell: (row) => (
        <span className="text-muted-foreground">
          {t('recent.itemCount', { count: row.itemCount })}
        </span>
      ),
    },
    {
      id: 'payableMinor',
      header: t('recent.columns.payable'),
      kind: 'number',
      cell: (row) => (
        <span className="font-semibold tabular-nums">
          {formatMoney(i18n.language, row.payableMinor)}
        </span>
      ),
    },
    {
      id: 'status',
      header: t('recent.columns.status'),
      kind: 'status',
      hideable: false,
      cell: (row) => (
        <OpsStatusBadge
          variant={row.status === 'DISPUTED' ? 'solid' : 'status'}
          tone={STATUS_TONE[row.status]}
          label={t(`status.${row.status}`, { ns: 'vendorOrders' })}
        />
      ),
    },
    ...actionsColumn,
  ];

  return (
    <OpsDataTable
      caption={`${t('recent.title')} — ${t('recent.columns.code')}`}
      density="compact"
      cardHeader={{
        title: t('recent.title'),
        actions:
          vendorId === undefined ? (
            <Link className={TEXT_LINK} to="/vendor/orders">
              {t('recent.viewAll')}
            </Link>
          ) : undefined,
      }}
      columns={columns}
      rows={rows}
      rowKey={(row) => row.id}
      {...resolveTableState({
        query: orders,
        hasData: orders.data !== undefined,
        rowCount: rows.length,
        hasFilters: false,
      })}
      pageSize={5}
      onRetry={() => {
        void orders.refetch();
      }}
      emptyState={<EmptyState isInline title={t('recent.empty')} />}
      errorState={
        <ErrorState
          isInline
          title={t('common.loadFailed')}
          action={
            <Button
              variant="outline"
              onClick={() => {
                void orders.refetch();
              }}
            >
              {t('table.retry', { ns: 'common' })}
            </Button>
          }
        />
      }
    />
  );
}
