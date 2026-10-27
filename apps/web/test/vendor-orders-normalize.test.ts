import { describe, expect, it } from 'vitest';

import { formatDateTime, isOverdue } from '@/features/vendor-orders/format';
import { toOrderDetail, toOrderSummary } from '@/features/vendor-orders/normalize';
import { nextActionFor } from '@/features/vendor-orders/types';

/**
 * The seam where the contract enters the feature.
 *
 * `openapi-typescript` renders every nullable column as `T | unknown`, which
 * collapses to `unknown`, so these two functions are the only place the real
 * shape is established — and the only place a server that starts answering
 * differently can be caught. They are written to survive a missing field
 * rather than to throw: an order desk that renders a blank cell is usable, and
 * one that renders a stack trace is not.
 */
describe('toOrderSummary', () => {
  it('keeps the values a well-formed row carries', () => {
    const row = toOrderSummary({
      id: 'id-1',
      subOrderCode: 'OCOP-20260601-123456-P1',
      status: 'PACKING',
      escrowStatus: 'HOLDING',
      payoutStatus: 'ELIGIBLE',
      itemCount: 2,
      totalQuantity: 3,
      payableMinor: 120000,
      vendorNetEarningMinor: 92000,
      currencyCode: 'VND',
      recipientName: 'Nguyễn Thị Mai',
      shippingStatus: 'READY_TO_PICK',
      trackingCode: 'GHTK-1',
      confirmByAt: '2026-06-01T00:00:00.000Z',
      confirmedAt: null,
      createdAt: '2026-05-31T00:00:00.000Z',
    });

    expect(row.status).toBe('PACKING');
    expect(row.payoutStatus).toBe('ELIGIBLE');
    expect(row.shippingStatus).toBe('READY_TO_PICK');
    expect(row.recipientName).toBe('Nguyễn Thị Mai');
  });

  it('turns every absent nullable column into null rather than undefined', () => {
    const row = toOrderSummary({ id: 'id-1', subOrderCode: 'X', createdAt: '' });

    expect(row.recipientName).toBeNull();
    expect(row.shippingStatus).toBeNull();
    expect(row.trackingCode).toBeNull();
    expect(row.confirmByAt).toBeNull();
    expect(row.confirmedAt).toBeNull();
  });

  /*
   * A status the client does not know lands in the queue a human looks at.
   * Mapping it to `COMPLETED` or dropping the row would hide a real order.
   */
  it('files an unknown status under the queue that gets read', () => {
    expect(toOrderSummary({ status: 'SOMETHING_NEW' }).status).toBe('AWAITING_CONFIRMATION');
  });

  it('refuses an unknown shipping status instead of inventing one', () => {
    expect(toOrderSummary({ shippingStatus: 'TELEPORTED' }).shippingStatus).toBeNull();
  });
});

describe('toOrderDetail', () => {
  it('reads the items, the shipment and the history', () => {
    const detail = toOrderDetail({
      id: 'id-1',
      subOrderCode: 'OCOP-1-P1',
      status: 'SHIPPING',
      createdAt: '2026-05-31T00:00:00.000Z',
      commissionRateBps: 800,
      items: [{ id: 'item-1', quantity: 2, lineTotalMinor: 100000, thumbnailUrl: null }],
      shipment: {
        id: 'ship-1',
        trackingCode: 'GHTK-1',
        shippingStatus: 'PICKED',
        codStatus: 'UNCOLLECTED',
        codAmountMinor: 120000,
        recipientAddress: { name: 'Mai', phone: '0900000000', districtName: null },
      },
      history: [{ id: 'h-1', toStatus: 'CONFIRMED', actorType: 'VENDOR', fromStatus: null }],
    });

    expect(detail.items).toHaveLength(1);
    expect(detail.shipment?.shippingStatus).toBe('PICKED');
    expect(detail.shipment?.recipientAddress.districtName).toBeNull();
    expect(detail.history[0]?.toStatus).toBe('CONFIRMED');
  });

  it('answers null for a shipment the payload does not carry', () => {
    expect(toOrderDetail({ shipment: null }).shipment).toBeNull();
  });

  it('answers null for a shipment that is missing its tracking code', () => {
    expect(toOrderDetail({ shipment: { id: 'ship-1' } }).shipment).toBeNull();
  });
});

describe('nextActionFor', () => {
  it.each([
    ['AWAITING_CONFIRMATION', 'confirmation'],
    ['CONFIRMED', 'packing'],
    ['PACKING', 'handover'],
  ] as const)('offers %s the %s step', (status, action) => {
    expect(nextActionFor(status)).toBe(action);
  });

  it.each(['PENDING_PAYMENT', 'SHIPPING', 'DELIVERED', 'COMPLETED', 'CANCELLED'] as const)(
    'offers no step on %s',
    (status) => {
      expect(nextActionFor(status)).toBeNull();
    },
  );
});

describe('isOverdue', () => {
  it('is false once the order has been confirmed, however late', () => {
    expect(isOverdue('2020-01-01T00:00:00.000Z', '2020-06-01T00:00:00.000Z')).toBe(false);
  });

  it('is true for a deadline in the past with no confirmation', () => {
    expect(isOverdue('2020-01-01T00:00:00.000Z', null)).toBe(true);
  });

  it('is false when there is no deadline at all', () => {
    expect(isOverdue(null, null)).toBe(false);
  });
});

describe('formatDateTime', () => {
  it('answers null rather than "Invalid Date" for junk', () => {
    expect(formatDateTime('vi', 'not-a-date')).toBeNull();
    expect(formatDateTime('vi', '')).toBeNull();
    expect(formatDateTime('vi', null)).toBeNull();
  });
});
