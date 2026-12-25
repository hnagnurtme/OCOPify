import { eq, inArray, isNotNull, lte, or, sql, type SQL } from 'drizzle-orm';

import { orders, subOrders } from '@/core/database/schema/index.js';

import { OPEN_REFUND_STATUSES } from './admin-finance.constants.js';

/** Shares of refunds already paid on the package (DR-0057 C1): off the shop's net and the commission. */
export const REFUND_VENDOR_SHARE: SQL = sql`COALESCE((SELECT SUM(r.vendor_borne_minor) FROM refunds r WHERE r.sub_order_id = ${subOrders.id} AND r.status = 'SUCCEEDED'), 0)`;
export const REFUND_PLATFORM_SHARE: SQL = sql`COALESCE((SELECT SUM(r.platform_borne_minor) FROM refunds r WHERE r.sub_order_id = ${subOrders.id} AND r.status = 'SUCCEEDED'), 0)`;

/**
 * Sub-orders a payout batch may draw: delivered and past the 72-hour hold (or
 * confirmed by the buyer), escrow still `HOLDING` (not frozen), not yet paid,
 * money actually in (online paid, or COD collected and settled with the
 * carrier), no open refund, and never drawn before.
 *
 * Shared by the batch and the overview's forecast, so the forecast is what a
 * batch over every delivery day would draw (DR-0064). The query must join
 * `orders`.
 */
export function payableConditions(holdCutoff: Date): SQL[] {
  return [
    inArray(subOrders.status, ['DELIVERED', 'COMPLETED']),
    inArray(subOrders.payoutStatus, ['HOLDING', 'ELIGIBLE']),
    eq(subOrders.escrowStatus, 'HOLDING'),
    isNotNull(subOrders.deliveredAt),
    // `COMPLETED` = the buyer confirmed receipt, which waives the 72-hour hold.
    or(eq(subOrders.status, 'COMPLETED'), lte(subOrders.deliveredAt, holdCutoff)) ?? sql`true`,
    sql`${subOrders.vendorNetEarningMinor} - ${REFUND_VENDOR_SHARE} > 0`,
    sql`(
      (${orders.selectedPaymentMethod} <> 'COD' AND ${orders.paidAt} IS NOT NULL)
      OR (${orders.selectedPaymentMethod} = 'COD' AND EXISTS (
        SELECT 1 FROM shipments sh
        JOIN carrier_reconciliations cr ON cr.id = sh.reconciliation_id
        WHERE sh.sub_order_id = ${subOrders.id}
          AND sh.cod_status = 'COLLECTED'
          AND cr.status = 'SETTLED'
      ))
    )`,
    sql`NOT EXISTS (
      SELECT 1 FROM payout_item_sub_orders p WHERE p.sub_order_id = ${subOrders.id}
    )`,
    sql`NOT EXISTS (
      SELECT 1 FROM refunds r
      WHERE r.sub_order_id = ${subOrders.id}
        AND r.status IN (${sql.raw(OPEN_REFUND_STATUSES.map((s) => `'${s}'`).join(', '))})
    )`,
  ];
}
