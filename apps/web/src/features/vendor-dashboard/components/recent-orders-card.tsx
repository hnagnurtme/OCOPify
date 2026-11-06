import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';

import { formatDateTime, formatMoney } from '@/features/vendor-dashboard/format';
import {
  useVendorOrders,
  type VendorOrderQuery,
  type VendorOrderStatus,
} from '@/features/vendor-orders';
import { Alert, Badge, Card, EmptyState, Skeleton, TEXT_LINK, type BadgeTone } from '@/shared/ui';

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
  const { t, i18n } = useTranslation(['vendorDashboard', 'vendorOrders']);
  const orders = useVendorOrders(RECENT_QUERY, vendorId);

  const rows = orders.data?.items ?? [];

  return (
    <Card className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-heading text-foreground">{t('recent.title')}</h2>
        {vendorId === undefined ? (
          <Link className={TEXT_LINK} to="/vendor/orders">
            {t('recent.viewAll')}
          </Link>
        ) : null}
      </div>

      {orders.isError ? (
        <Alert tone="danger">{t('common.loadFailed')}</Alert>
      ) : orders.data === undefined ? (
        <Skeleton className="h-40 w-full" />
      ) : rows.length === 0 ? (
        <EmptyState isInline title={t('recent.empty')} />
      ) : (
        <table className="text-body w-full">
          <caption className="sr-only">{t('recent.title')}</caption>
          {/* Figma `200:13400` gives the header its own tinted band and the
              columns Mã đơn · Khách hàng · Sản phẩm · Giá trị · Trạng thái.
              "Sản phẩm" is the line count here: the list endpoint returns
              `itemCount`, never a product name, and naming one of several
              items would be a guess (DR-0039). */}
          <thead className="bg-muted">
            <tr className="text-muted-foreground text-label text-left">
              <th scope="col" className="rounded-s-inner px-3 py-2">
                {t('recent.columns.code')}
              </th>
              <th scope="col" className="px-3 py-2">
                {t('recent.columns.customer')}
              </th>
              <th scope="col" className="px-3 py-2">
                {t('recent.columns.items')}
              </th>
              <th scope="col" className="px-3 py-2 text-right">
                {t('recent.columns.payable')}
              </th>
              <th scope="col" className="rounded-e-inner px-3 py-2">
                {t('recent.columns.status')}
              </th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.id} className="border-border border-t">
                <td className="px-3 py-2">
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
                </td>
                <td className="px-3 py-2">
                  {row.recipientName ?? (
                    <span className="text-muted-foreground">{t('recent.unknownCustomer')}</span>
                  )}
                </td>
                <td className="text-muted-foreground px-3 py-2">
                  {t('recent.itemCount', { count: row.itemCount })}
                </td>
                <td className="px-3 py-2 text-right font-semibold tabular-nums">
                  {formatMoney(i18n.language, row.payableMinor)}
                </td>
                <td className="px-3 py-2">
                  <Badge tone={STATUS_TONE[row.status]}>
                    {t(`status.${row.status}`, { ns: 'vendorOrders' })}
                  </Badge>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </Card>
  );
}
