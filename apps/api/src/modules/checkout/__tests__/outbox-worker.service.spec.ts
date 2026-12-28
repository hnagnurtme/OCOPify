import { drizzle } from 'drizzle-orm/node-postgres';
import { describe, expect, it, vi } from 'vitest';

import type { Tx } from '@/core/database/drizzle.module.js';
import type { TransactionManager } from '@/core/database/transaction.manager.js';
import type { MailService } from '@/core/mail/index.js';
import type { RedisService } from '@/core/redis/index.js';
import { OutboxWorkerService } from '@/modules/checkout/outbox-worker.service.js';
import type { PaymentGatewayRegistry } from '@/modules/payments/index.js';

function cancelledEmail(overrides: Record<string, unknown> = {}) {
  return {
    id: 'evt-1',
    eventType: 'ORDER_CANCELLED_BUYER_EMAIL',
    status: 'PROCESSING',
    attempts: 1,
    maxAttempts: 5,
    payload: {
      buyerEmail: 'buyer@example.test',
      orderCode: 'OCOP-1',
      cancelReason: 'Đổi ý',
      refundAmountMinor: 68000,
    },
    ...overrides,
  };
}

function setup(events: unknown[]) {
  const writes: Record<string, unknown>[] = [];
  let claimWhere: unknown;
  const select: Record<string, unknown> = {
    from: () => select,
    where: (condition: unknown) => {
      claimWhere = condition;
      return select;
    },
    orderBy: () => select,
    limit: () => select,
    for: () => Promise.resolve(events),
  };
  const tx = {
    select: () => select,
    update: () => ({
      set: (values: Record<string, unknown>) => {
        writes.push(values);
        return { where: () => Promise.resolve() };
      },
    }),
  };
  const txManager = {
    runAsAdmin: (_tag: string, cb: (tx: Tx) => Promise<unknown>) => cb(tx as unknown as Tx),
  } as unknown as TransactionManager;
  const sendNotificationMail = vi.fn().mockResolvedValue(undefined);
  const mail: Partial<MailService> = { sendNotificationMail };
  const redis: Partial<RedisService> = {};
  const gateways: Partial<PaymentGatewayRegistry> = {};
  const worker = new OutboxWorkerService(
    txManager,
    mail as MailService,
    redis as RedisService,
    gateways as PaymentGatewayRegistry,
  );
  return { worker, writes, sendNotificationMail, claimWhere: () => claimWhere };
}

describe('OutboxWorkerService', () => {
  it('claims events that are due and events a dead worker left PROCESSING for 10 minutes', async () => {
    const { worker, claimWhere } = setup([]);
    const before = Date.now();
    await worker.processPendingOutboxBatch();

    const { sql, params } = drizzle
      .mock()
      .select()
      .from((await import('@/core/database/schema/index.js')).outboxEvents)
      .where(claimWhere() as never)
      .toSQL();
    expect(sql).toMatch(
      /"status" = \$1 and .*"next_retry_at" <= \$2\) or \(.*"status" = \$3 and .*"updated_at" <= \$4/,
    );
    expect([params[0], params[2]]).toEqual(['PENDING', 'PROCESSING']);
    const staleBefore = new Date(String(params[3])).getTime();
    expect(Math.abs(before - 10 * 60 * 1000 - staleBefore)).toBeLessThan(5000);
  });

  it('sends a reclaimed event and closes it', async () => {
    const { worker, writes, sendNotificationMail } = setup([cancelledEmail()]);

    expect(await worker.processPendingOutboxBatch()).toBe(1);
    expect(writes.map((w) => w['status'])).toEqual(['PROCESSING', 'PROCESSED']);
    expect(writes[0]).toMatchObject({ attempts: 2 });
    const mail = sendNotificationMail.mock.calls[0]?.[0] as { facts: { label: string }[] };
    expect(mail).toMatchObject({ toEmail: 'buyer@example.test', ctaPath: '/catalog' });
    expect(mail.facts.map((f) => f.label)).toContain('Số tiền hoàn');
  });

  it('fails an event whose attempts are used up instead of sending it again', async () => {
    const { worker, writes, sendNotificationMail } = setup([cancelledEmail({ attempts: 5 })]);

    expect(await worker.processPendingOutboxBatch()).toBe(0);
    expect(writes.map((w) => w['status'])).toEqual(['FAILED']);
    expect(sendNotificationMail).not.toHaveBeenCalled();
  });
});
