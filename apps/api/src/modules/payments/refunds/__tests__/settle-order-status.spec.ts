import { describe, expect, it } from 'vitest';

import type { EscrowStatus, SubOrderStatus } from '@/core/database/schema/index.js';
import { settledOrderStatus } from '@/modules/payments/refunds/settle-order-status.js';

const pkg = (status: SubOrderStatus, escrowStatus: EscrowStatus = 'HOLDING') => ({
  status,
  escrowStatus,
});

describe('settledOrderStatus', () => {
  it.each([
    [
      'one package kept, the other refunded without a return',
      [pkg('COMPLETED', 'RELEASED'), pkg('COMPLETED', 'REFUNDED')],
      'COMPLETED',
    ],
    ['a single package partly refunded', [pkg('COMPLETED')], 'COMPLETED'],
    ['a single package fully refunded', [pkg('COMPLETED', 'REFUNDED')], 'REFUNDED'],
    [
      'every package fully refunded',
      [pkg('COMPLETED', 'REFUNDED'), pkg('COMPLETED', 'REFUNDED')],
      'REFUNDED',
    ],
    [
      'refunded and cancelled packages only',
      [pkg('RETURNED', 'REFUNDED'), pkg('CANCELLED')],
      'REFUNDED',
    ],
    [
      'one package returned, the other completed',
      [pkg('RETURNED', 'REFUNDED'), pkg('COMPLETED')],
      'PARTIALLY_COMPLETED',
    ],
    [
      'one package returned, the other delivered',
      [pkg('RETURNED', 'REFUNDED'), pkg('DELIVERED')],
      'PARTIALLY_COMPLETED',
    ],
  ] as const)('%s', (_name, packages, expected) => {
    expect(settledOrderStatus(packages)).toBe(expected);
  });

  it.each([
    ['still shipping', [pkg('COMPLETED', 'REFUNDED'), pkg('SHIPPING')]],
    ['still disputed', [pkg('COMPLETED'), pkg('DISPUTED', 'FROZEN')]],
    ['delivered, buyer not confirmed yet', [pkg('COMPLETED', 'REFUNDED'), pkg('DELIVERED')]],
    ['no packages', []],
  ] as const)('leaves the order alone: %s', (_name, packages) => {
    expect(settledOrderStatus(packages)).toBeNull();
  });
});
