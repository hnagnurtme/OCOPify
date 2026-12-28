import { sql, type SQL } from 'drizzle-orm';

/**
 * Shares of the refunds already paid on a package (DR-0057 C1), for a query
 * that reads `sub_orders` alone.
 *
 * `sub_orders.id` is written out, not interpolated: in a select over one table
 * Drizzle drops the table name from interpolated columns, and a bare `id`
 * inside this subquery is `refunds.id`, so nothing would ever match.
 */
export const SUB_ORDER_REFUND_VENDOR_SHARE: SQL = sql`COALESCE((SELECT SUM(r.vendor_borne_minor) FROM refunds r WHERE r.sub_order_id = "sub_orders"."id" AND r.status = 'SUCCEEDED'), 0)`;
export const SUB_ORDER_REFUND_PLATFORM_SHARE: SQL = sql`COALESCE((SELECT SUM(r.platform_borne_minor) FROM refunds r WHERE r.sub_order_id = "sub_orders"."id" AND r.status = 'SUCCEEDED'), 0)`;
