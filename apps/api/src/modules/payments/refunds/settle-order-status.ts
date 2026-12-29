import { eq } from 'drizzle-orm';

import type { Tx } from '@/core/database/drizzle.module.js';
import * as schema from '@/core/database/schema/index.js';

type PackageState = Pick<schema.SubOrder, 'status' | 'escrowStatus'>;

/**
 * What the master order becomes once no package has anything left to wait for,
 * or `null` while one still does (`docs/feature/order-lifecycle.md` §7.2).
 *
 * A package the buyer kept after a full refund is `COMPLETED` with its escrow
 * `REFUNDED`: when every package ended without a sale the order is `REFUNDED`,
 * otherwise that package counts as completed like any other.
 */
export function settledOrderStatus(
  packages: readonly PackageState[],
): 'COMPLETED' | 'PARTIALLY_COMPLETED' | 'REFUNDED' | null {
  if (packages.length === 0) return null;

  const cameBack = (p: PackageState) => p.status === 'RETURNED' || p.status === 'CANCELLED';
  const kept = (p: PackageState) => p.status === 'DELIVERED' || p.status === 'COMPLETED';

  if (
    packages.every(
      (p) => cameBack(p) || (p.status === 'COMPLETED' && p.escrowStatus === 'REFUNDED'),
    )
  ) {
    return 'REFUNDED';
  }
  if (packages.every((p) => p.status === 'COMPLETED')) return 'COMPLETED';
  if (packages.some(cameBack) && packages.every((p) => cameBack(p) || kept(p))) {
    return 'PARTIALLY_COMPLETED';
  }
  return null;
}

/**
 * Call after the package's own row is written. The order is locked before the
 * packages are read, so of two packages closing at once the second sees the
 * first and closes the order.
 */
export async function settleOrderStatus(tx: Tx, orderId: string, now: Date): Promise<void> {
  const [order] = await tx
    .select({ status: schema.orders.status })
    .from(schema.orders)
    .where(eq(schema.orders.id, orderId))
    .for('update');
  if (!order) return;

  const packages = await tx
    .select({ status: schema.subOrders.status, escrowStatus: schema.subOrders.escrowStatus })
    .from(schema.subOrders)
    .where(eq(schema.subOrders.orderId, orderId));

  const next = settledOrderStatus(packages);
  if (next === null || next === order.status) return;

  await tx
    .update(schema.orders)
    .set({
      status: next,
      ...(next === 'COMPLETED' ? { completedAt: now } : {}),
      updatedAt: now,
    })
    .where(eq(schema.orders.id, orderId));
}
