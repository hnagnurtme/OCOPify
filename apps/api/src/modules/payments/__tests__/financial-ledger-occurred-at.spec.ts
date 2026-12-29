import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { Tx } from '@/core/database/drizzle.module.js';
import { FinancialLedgerService } from '@/modules/payments/index.js';

/** DR-0071: a caller may date an entry in the past; everyone else keeps "now". */
function fakeTx(): { tx: Tx; written: Record<string, unknown>[] } {
  const written: Record<string, unknown>[] = [];
  const chain = {
    from: () => chain,
    where: () => chain,
    orderBy: () => chain,
    limit: () => Promise.resolve([]),
  };
  const tx = {
    execute: () => Promise.resolve({ rows: [] }),
    select: () => chain,
    insert: () => ({
      values: (row: Record<string, unknown>) => {
        written.push(row);
        const result = Object.assign(Promise.resolve([row]), {
          returning: () => Promise.resolve([row]),
          onConflictDoNothing: () => result,
        });
        return result;
      },
    }),
  };
  return { tx: tx as unknown as Tx, written };
}

const entry = {
  entryType: 'PAYMENT_IN_ESCROW',
  direction: 'CREDIT',
  accountBucket: 'PLATFORM_ESCROW',
  amountMinor: 1000,
  dedupeKey: 'k',
  description: 'test',
} as const;

describe('FinancialLedgerService occurredAt', () => {
  beforeEach(() => vi.useFakeTimers({ now: new Date('2026-12-29T10:00:00Z') }));
  afterEach(() => vi.useRealTimers());

  it('dates the reference and the entry by the given moment', async () => {
    const { tx, written } = fakeTx();
    const occurredAt = new Date('2026-08-05T10:00:00Z');
    await new FinancialLedgerService().appendFinancialEntry(tx, { ...entry, occurredAt });
    expect(written).toHaveLength(1);
    expect(written[0]).toMatchObject({ occurredAt });
    expect(String(written[0]?.['transactionRef'])).toContain('20260805');
  });

  it('uses the current day when no moment is given', async () => {
    const { tx, written } = fakeTx();
    await new FinancialLedgerService().appendFinancialEntry(tx, entry);
    expect(String(written[0]?.['transactionRef'])).toContain('20261229');
  });
});
