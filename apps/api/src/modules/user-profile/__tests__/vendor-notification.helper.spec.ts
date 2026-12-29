import { describe, expect, it, vi } from 'vitest';

import type { Tx } from '@/core/database/drizzle.module.js';
import { buildOrderLifecycleNotification } from '@/modules/user-profile/order-notification.helper.js';
import {
  buildVendorNotification,
  insertVendorNotification,
} from '@/modules/user-profile/vendor-notification.helper.js';

const CODE = 'OCOP-20261229-708131-P1';

function txWith(recipients: { userId: string }[]) {
  const values = vi.fn().mockResolvedValue(undefined);
  const insert = vi.fn(() => ({ values }));
  const where = vi.fn().mockResolvedValue(recipients);
  const selectDistinct = vi.fn(() => ({ from: () => ({ innerJoin: () => ({ where }) }) }));
  return { tx: { insert, selectDistinct } as unknown as Tx, insert, values };
}

describe('vendor notifications', () => {
  it('writes one row per shop manager, linking to the shop order page', async () => {
    const { tx, values } = txWith([{ userId: 'owner' }, { userId: 'admin' }]);

    await insertVendorNotification(tx, 'v1', {
      event: 'NEW_ORDER',
      subOrderCode: CODE,
      isCod: true,
    });

    expect(values).toHaveBeenCalledWith([
      expect.objectContaining({ userId: 'owner', actionLink: `/vendor/orders/${CODE}` }),
      expect.objectContaining({ userId: 'admin', actionLink: `/vendor/orders/${CODE}` }),
    ]);
  });

  it('writes nothing for a shop with no active manager', async () => {
    const { tx, insert } = txWith([]);
    await insertVendorNotification(tx, 'v1', { event: 'DISPUTE_REJECTED', subOrderCode: CODE });
    expect(insert).not.toHaveBeenCalled();
  });

  it('tells the shop what it bears of a refund', () => {
    const { content } = buildVendorNotification({
      event: 'DISPUTE_REFUNDED',
      subOrderCode: CODE,
      refundAmountMinor: 103_000,
      vendorBorneMinor: 98_880,
    });
    expect(content).toContain('103.000₫');
    expect(content).toContain('98.880₫');
  });

  it('sends a payout to the finance page with its amount', () => {
    const text = buildVendorNotification({
      event: 'PAYOUT_PAID',
      paymentOrderCode: 'LC-1',
      netAmountMinor: 1_250_000,
      deductionAmountMinor: 0,
    });
    expect(text.title).toBe('Sàn đã chi trả 1.250.000₫');
    expect(text.content).not.toContain('nợ cước');
    expect(text.actionLink).toBe('/vendor/finance');
  });

  it('names the shipping debt taken out of a payout', () => {
    const text = buildVendorNotification({
      event: 'PAYOUT_PAID',
      paymentOrderCode: 'LC-1',
      netAmountMinor: 100_000,
      deductionAmountMinor: 38_000,
    });
    expect(text.title).toBe('Sàn đã chi trả 100.000₫');
    expect(text.content).toContain('đã trừ 38.000₫ nợ cước vận chuyển');
  });

  it('never reports a payout of 0₫ when the debt took all of it', () => {
    const text = buildVendorNotification({
      event: 'PAYOUT_PAID',
      paymentOrderCode: 'LC-1',
      netAmountMinor: 0,
      deductionAmountMinor: 24_000,
    });
    expect(text.title).toBe('Đã cấn trừ 24.000₫ nợ cước');
    expect(text.content).toContain('không có tiền chuyển khoản');
    expect(text.content).toContain('LC-1');
    expect(`${text.title} ${text.content}`).not.toMatch(/(^|\s)0₫/);
    expect(text.referenceId).toBe('LC-1:PAYOUT_PAID');
  });

  it('states both 48-hour deadlines in Vietnam time', () => {
    const at = new Date('2026-12-31T16:41:00.000Z');
    const shop = buildVendorNotification({
      event: 'RETRIEVAL_ARRIVED',
      subOrderCode: CODE,
      reviewBy: at,
    });
    const buyer = buildOrderLifecycleNotification({
      userId: 'buyer',
      orderCode: 'OCOP-20261229-708131',
      subOrderCode: CODE,
      event: 'ORDER_DISPUTE_RETURN_REQUIRED',
      dueAt: at,
    });
    expect(shop.content).toContain('23:41 31/12/2026');
    expect(buyer.content).toContain('23:41 31/12/2026');
    expect(buyer.actionLink).toBe('/orders/OCOP-20261229-708131');
  });
});
