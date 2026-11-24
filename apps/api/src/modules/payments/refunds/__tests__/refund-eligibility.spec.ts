import { describe, expect, it } from 'vitest';

import {
  REFUND_REQUEST_WINDOW_MS,
  checkRefundRequestable,
  refundRequestDeadline,
} from '@/modules/payments/refunds/refund-eligibility.js';

const deliveredAt = new Date('2026-11-20T00:00:00.000Z');
const delivered = { status: 'DELIVERED', escrowStatus: 'HOLDING', deliveredAt };
const within = new Date(deliveredAt.getTime() + REFUND_REQUEST_WINDOW_MS - 1);
const after = new Date(deliveredAt.getTime() + REFUND_REQUEST_WINDOW_MS + 1);

describe('checkRefundRequestable', () => {
  it('accepts a delivered package inside 72 hours', () => {
    expect(checkRefundRequestable(delivered, within)).toBeNull();
  });

  it('accepts the exact deadline instant', () => {
    expect(
      checkRefundRequestable(delivered, new Date(deliveredAt.getTime() + REFUND_REQUEST_WINDOW_MS)),
    ).toBeNull();
  });

  it('refuses after 72 hours', () => {
    expect(checkRefundRequestable(delivered, after)).toBe('WINDOW_EXPIRED');
  });

  it('refuses a package not delivered yet', () => {
    expect(checkRefundRequestable({ ...delivered, status: 'SHIPPING' }, within)).toBe(
      'NOT_DELIVERED',
    );
  });

  it('refuses once the buyer confirmed satisfaction', () => {
    expect(checkRefundRequestable({ ...delivered, status: 'COMPLETED' }, within)).toBe(
      'ALREADY_CONFIRMED',
    );
  });

  it('refuses a package already disputed, returned or refunded', () => {
    expect(checkRefundRequestable({ ...delivered, status: 'DISPUTED' }, within)).toBe(
      'ALREADY_IN_PROGRESS',
    );
    expect(checkRefundRequestable({ ...delivered, status: 'RETURNED' }, within)).toBe(
      'ALREADY_IN_PROGRESS',
    );
    expect(checkRefundRequestable({ ...delivered, escrowStatus: 'REFUNDED' }, within)).toBe(
      'ALREADY_IN_PROGRESS',
    );
  });

  it('refuses when escrow no longer holds the money', () => {
    expect(checkRefundRequestable({ ...delivered, escrowStatus: 'RELEASED' }, within)).toBe(
      'ESCROW_NOT_HELD',
    );
    expect(checkRefundRequestable({ ...delivered, escrowStatus: 'FROZEN' }, within)).toBe(
      'ESCROW_NOT_HELD',
    );
  });

  it('refuses a delivered package without a delivery time', () => {
    expect(checkRefundRequestable({ ...delivered, deliveredAt: null }, within)).toBe(
      'WINDOW_EXPIRED',
    );
  });
});

describe('refundRequestDeadline', () => {
  it('is delivery plus 72 hours for a delivered package', () => {
    expect(refundRequestDeadline(delivered)?.toISOString()).toBe('2026-11-23T00:00:00.000Z');
  });

  it('is null for any other status', () => {
    expect(refundRequestDeadline({ ...delivered, status: 'COMPLETED' })).toBeNull();
  });
});
