import { describe, expect, it, vi } from 'vitest';

import type { Tx } from '@/core/database/drizzle.module.js';
import type { TransactionManager } from '@/core/database/transaction.manager.js';
import { OrderExpirationWorker } from '@/modules/checkout/order-expiration.worker.js';
import type { OutboxWorkerService } from '@/modules/checkout/outbox-worker.service.js';

/**
 * An order whose payment window expired is cancelled by the system, not by
 * anyone's decision; Q33 records that as `SYSTEM_PAYMENT` so it never counts
 * towards a vendor's cancellation rate.
 */
describe('OrderExpirationWorker cancel_initiator', () => {
  it('cancels the sub-orders of an expired order as SYSTEM_PAYMENT', async () => {
    const orderId = '22222222-2222-2222-2222-222222222222';
    const subOrderSets: Record<string, unknown>[] = [];

    const selectChain = (rows: unknown[]): Record<string, unknown> => {
      const chain: Record<string, unknown> = {
        from: vi.fn(() => chain),
        where: vi.fn(() => chain),
        orderBy: vi.fn(() => chain),
        limit: vi.fn(() => chain),
        for: vi.fn(() => chain),
        then: (resolve: (value: unknown[]) => unknown) => Promise.resolve(rows).then(resolve),
      };
      return chain;
    };

    // Statement order inside expireSingleOrder: order, reservations, sub-orders, buyer.
    const selects = [
      [
        {
          id: orderId,
          orderCode: 'OCOP-1',
          status: 'PENDING_PAYMENT',
          buyerId: 'buyer-1',
          appliedPlatformVoucherId: null,
        },
      ],
      [],
      [{ id: 'sub-1', vendorVoucherId: null }],
      [{ email: 'buyer@example.test', fullName: 'Khách mua' }],
    ];

    const inserted: Record<string, unknown>[] = [];
    let updateTarget: unknown;
    const tx = {
      select: vi.fn(() => selectChain(selects.shift() ?? [])),
      update: vi.fn((table: unknown) => {
        updateTarget = table;
        const chain: Record<string, unknown> = {
          set: vi.fn((values: Record<string, unknown>) => {
            if (values['status'] === 'CANCELLED' && 'cancelReason' in values) {
              subOrderSets.push({ table: updateTarget, ...values });
            }
            return chain;
          }),
          where: vi.fn(() => chain),
          returning: vi.fn(() => Promise.resolve([])),
        };
        return chain;
      }),
      insert: vi.fn(() => ({
        values: vi.fn((values: Record<string, unknown>) => {
          inserted.push(values);
          return { onConflictDoNothing: vi.fn() };
        }),
      })),
    };

    const txManager = {
      runAsAdmin: vi
        .fn()
        .mockImplementationOnce((_tag: string, cb: (tx: Tx) => Promise<unknown>) =>
          cb({
            select: () => selectChain([{ id: orderId }]),
          } as unknown as Tx),
        )
        .mockImplementation((_tag: string, cb: (tx: Tx) => Promise<unknown>) =>
          cb(tx as unknown as Tx),
        ),
    } as unknown as TransactionManager;
    const outbox = { notifyImmediateWakeup: vi.fn() } as unknown as OutboxWorkerService;

    const expired = await new OrderExpirationWorker(txManager, outbox).sweepExpiredPendingOrders();

    expect(expired).toBe(1);
    // First CANCELLED write is the sub-orders', the second the master order's.
    expect(subOrderSets).toHaveLength(2);
    expect(subOrderSets[0]).toMatchObject({ cancelInitiator: 'SYSTEM_PAYMENT' });
    expect(subOrderSets[1]).not.toHaveProperty('cancelInitiator');
    expect(inserted).toContainEqual(
      expect.objectContaining({
        eventType: 'ORDER_CANCELLED_BUYER_EMAIL',
        aggregateId: orderId,
        payload: expect.objectContaining({
          buyerEmail: 'buyer@example.test',
          orderCode: 'OCOP-1',
          refundAmountMinor: 0,
        }) as unknown,
      }),
    );
  });
});
