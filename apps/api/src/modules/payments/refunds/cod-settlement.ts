import { and, eq, sql, type SQL } from 'drizzle-orm';
import type { AnyPgColumn } from 'drizzle-orm/pg-core';

import type { Tx } from '@/core/database/drizzle.module.js';
import {
  carrierReconciliations,
  orders,
  shipments,
  subOrders,
} from '@/core/database/schema/index.js';
import { ResourceConflictError } from '@/core/errors/index.js';

/**
 * COD cash reaches `PLATFORM_ESCROW` only when the carrier's reconciliation is
 * settled (`COD_ESCROW_ALLOCATED`). Refunding earlier debits an escrow that was
 * never credited, so a complaint on a COD order is approved only after that
 * (DR-0067). It is the same gate the payout engine applies to the shop's money.
 */
export class CodRefundNotSettledError extends ResourceConflictError {
  constructor(subOrderId: string) {
    super(
      'Đơn COD chưa đối soát xong với hãng vận chuyển nên chưa duyệt hoàn tiền được. Hãy chốt đối soát trước.',
      { subOrderId },
    );
  }
}

/** Throws when the order is COD and the carrier has not handed its cash over yet. */
export async function assertRefundFunded(
  tx: Tx,
  input: { paymentMethod: string | null; subOrderId: string },
): Promise<void> {
  if (input.paymentMethod !== 'COD') return;
  const settled = await tx
    .select({ id: shipments.id })
    .from(shipments)
    .innerJoin(carrierReconciliations, eq(carrierReconciliations.id, shipments.reconciliationId))
    .where(
      and(
        eq(shipments.subOrderId, input.subOrderId),
        eq(shipments.direction, 'FORWARD'),
        eq(shipments.codStatus, 'COLLECTED'),
        eq(carrierReconciliations.status, 'SETTLED'),
      ),
    )
    .limit(1);
  if (settled.length === 0) throw new CodRefundNotSettledError(input.subOrderId);
}

/**
 * `assertRefundFunded` as a filter, for the jobs: cases still waiting for the
 * carrier stay out of the batch, so they neither fail every sweep nor crowd out
 * cases that can move. They are picked up on the first sweep after settlement.
 */
export function refundFundedSql(subOrderId: AnyPgColumn): SQL {
  return sql`(
    exists (
      select 1 from ${subOrders}
      inner join ${orders} on ${orders.id} = ${subOrders.orderId}
      where ${subOrders.id} = ${subOrderId}
        and ${orders.selectedPaymentMethod} is distinct from 'COD'
    )
    or exists (
      select 1 from ${shipments}
      inner join ${carrierReconciliations}
        on ${carrierReconciliations.id} = ${shipments.reconciliationId}
      where ${shipments.subOrderId} = ${subOrderId}
        and ${shipments.direction} = 'FORWARD'
        and ${shipments.codStatus} = 'COLLECTED'
        and ${carrierReconciliations.status} = 'SETTLED'
    )
  )`;
}
