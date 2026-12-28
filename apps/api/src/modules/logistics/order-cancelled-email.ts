import { eq } from 'drizzle-orm';

import type { Tx } from '@/core/database/drizzle.module.js';
import * as schema from '@/core/database/schema/index.js';

export interface OrderCancelledEmailInput {
  buyerId: string;
  /** What was cancelled: the whole order, or one shop's package of it. */
  aggregateType: 'ORDER' | 'SUB_ORDER';
  aggregateId: string;
  code: string;
  cancelReason: string;
  /** Zero when nothing had been paid. */
  refundAmountMinor: number;
  now: Date;
}

/**
 * Queues the buyer's cancellation email in the transaction that cancels.
 * The time is part of the key because a late payment can revive an expired
 * order, which may then be cancelled a second time.
 */
export async function enqueueOrderCancelledEmail(
  tx: Tx,
  input: OrderCancelledEmailInput,
): Promise<void> {
  const [buyer] = await tx
    .select({ email: schema.users.email, fullName: schema.users.fullName })
    .from(schema.users)
    .where(eq(schema.users.id, input.buyerId))
    .limit(1);
  if (!buyer) return;

  await tx
    .insert(schema.outboxEvents)
    .values({
      eventType: 'ORDER_CANCELLED_BUYER_EMAIL',
      aggregateType: input.aggregateType,
      aggregateId: input.aggregateId,
      dedupeKey: `OUTBOX:ORDER_CANCELLED_EMAIL:${input.aggregateId}:${String(input.now.getTime())}`,
      payload: {
        buyerEmail: buyer.email,
        buyerName: buyer.fullName,
        orderCode: input.code,
        cancelReason: input.cancelReason,
        refundAmountMinor: input.refundAmountMinor,
      },
    })
    .onConflictDoNothing();
}
