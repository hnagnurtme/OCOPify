import { randomUUID } from 'node:crypto';

import { drizzle } from 'drizzle-orm/node-postgres';
import { Pool, type PoolClient } from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { getEnv } from '@/config/index.js';
import type { Tx } from '@/core/database/drizzle.module.js';
import {
  ACCESS_MODE_SETTING,
  USER_SETTING,
  VENDOR_SETTING,
  type AccessContext,
} from '@/core/database/request-context.js';
import { VendorFinanceRepository } from '@/modules/vendor-finance/vendor-finance.repository.js';
import { VendorInsightsRepository } from '@/modules/vendor-insights/vendor-insights.repository.js';

/**
 * "Doanh số & Đối soát" reads two tables a shop must never see across the
 * fence: `sub_orders` and `vendor_ledger_entries`. The repository puts
 * `vendor_id` in every predicate, but that clause is the first line and not
 * the last — this file asserts the last one, against real rows.
 *
 * Connected as `boilerplate_app`, never as the owner: the owner is exempt from
 * its own policies, so every assertion below would pass while proving nothing
 * (docs/rules/08-testing.md C2).
 */
const env = getEnv();

interface CountRow {
  count: string;
}

interface SumRow {
  total: string;
}

let appPool: Pool;
let ownerPool: Pool;

const suffix = randomUUID();
const vendorA = { id: randomUUID(), slug: `fin-a-${suffix}` };
const vendorB = { id: randomUUID(), slug: `fin-b-${suffix}` };
const buyer = { id: randomUUID(), email: `fin-${suffix}@example.test` };
const orderA = { id: randomUUID(), code: `FIN-A-${suffix.slice(0, 8)}` };
const orderB = { id: randomUUID(), code: `FIN-B-${suffix.slice(0, 8)}` };

/** Two paid sub-orders for A, one for B. The sums below are built from these. */
const subOrderA1 = { id: randomUUID(), code: `SOA1-${suffix.slice(0, 8)}`, netMinor: 920_000 };
const subOrderA2 = { id: randomUUID(), code: `SOA2-${suffix.slice(0, 8)}`, netMinor: 1_380_000 };
const subOrderB1 = { id: randomUUID(), code: `SOB1-${suffix.slice(0, 8)}`, netMinor: 500_000 };

/** Still in escrow, partly refunded: 100.000 paid, 20.000 back at 8% commission. */
const partial = { id: randomUUID(), code: `SOC1-${suffix.slice(0, 8)}`, netMinor: 92_000 };
const vendorC = { id: randomUUID(), slug: `fin-c-${suffix}` };
const refundC = randomUUID();

const payoutA1 = randomUUID();
const payoutA2 = randomUUID();
const payoutB1 = randomUUID();

async function withContext<T>(
  context: AccessContext,
  fn: (client: PoolClient) => Promise<T>,
): Promise<T> {
  const client = await appPool.connect();
  try {
    await client.query('BEGIN');
    await client.query(
      'SELECT set_config($1, $2, true), set_config($3, $4, true), set_config($5, $6, true)',
      [
        ACCESS_MODE_SETTING,
        context.accessMode,
        VENDOR_SETTING,
        context.accessMode === 'vendor' ? context.vendorId : '',
        USER_SETTING,
        context.accessMode === 'customer' ? context.userId : '',
      ],
    );
    return await fn(client);
  } finally {
    await client.query('ROLLBACK');
    client.release();
  }
}

async function countOf(client: PoolClient, sql: string, params: unknown[]): Promise<number> {
  const result = await client.query<CountRow>(sql, params);
  return Number(result.rows[0]?.count ?? '0');
}

async function sumOf(client: PoolClient, sql: string, params: unknown[]): Promise<number> {
  const result = await client.query<SumRow>(sql, params);
  return Number(result.rows[0]?.total ?? '0');
}

async function seedOrder(orderId: string, orderCode: string, numeric: number): Promise<void> {
  await ownerPool.query(
    `INSERT INTO orders
       (id, order_code, numeric_order_code, buyer_id, idempotency_key,
        status, selected_payment_method, grand_total_minor,
        delivery_address_snapshot, expires_at)
     VALUES ($1, $2, $3, $4, $5, 'COMPLETED', 'COD', 2500000, $6, now() + interval '1 day')`,
    [
      orderId,
      orderCode,
      numeric,
      buyer.id,
      `idem-${orderCode}`,
      JSON.stringify({ recipientName: 'Người nhận', phone: '0900000000', detail: 'Thôn 1' }),
    ],
  );
}

async function seedSubOrder(
  subOrder: { id: string; code: string; netMinor: number },
  orderId: string,
  vendorId: string,
): Promise<void> {
  await ownerPool.query(
    `INSERT INTO sub_orders
       (id, sub_order_code, order_id, vendor_id, buyer_id, status,
        escrow_status, payout_status, raw_subtotal_minor, sub_order_value_minor,
        payable_minor, commission_rate_bps, commission_amount_minor, vendor_net_earning_minor,
        delivered_at)
     VALUES ($1, $2, $3, $4, $5, 'COMPLETED', 'RELEASED', 'PAID', $6, $6, $6, 800, $7, $8,
             now() - interval '5 days')`,
    [
      subOrder.id,
      subOrder.code,
      orderId,
      vendorId,
      buyer.id,
      Math.round(subOrder.netMinor / 0.92),
      Math.round(subOrder.netMinor / 0.92) - subOrder.netMinor,
      subOrder.netMinor,
    ],
  );
}

async function seedPayout(
  id: string,
  vendorId: string,
  orderId: string,
  subOrder: { id: string; code: string; netMinor: number },
  balanceBefore: number,
): Promise<void> {
  await ownerPool.query(
    `INSERT INTO vendor_ledger_entries
       (id, vendor_id, order_id, sub_order_id, entry_type, direction, amount_minor,
        balance_before_minor, balance_after_minor, dedupe_key, description, metadata)
     VALUES ($1, $2, $3, $4, 'PAYOUT', 'DEBIT', $5, $6, $7, $8, $9, $10)`,
    [
      id,
      vendorId,
      orderId,
      subOrder.id,
      subOrder.netMinor,
      balanceBefore,
      balanceBefore - subOrder.netMinor,
      `VENDOR_PAYOUT_RECORD:SUB_ORDER:${subOrder.id}`,
      `Chi trả doanh thu đơn ${subOrder.code}`,
      JSON.stringify({ bankTransferRef: `AUTO-ESCROW-PAYOUT-${subOrder.code}` }),
    ],
  );
}

beforeAll(async () => {
  appPool = new Pool({ connectionString: env.DATABASE_URL, max: 4 });
  ownerPool = new Pool({ connectionString: env.MIGRATION_DATABASE_URL, max: 1 });

  await ownerPool.query(
    `INSERT INTO vendors (id, name, slug, is_active) VALUES ($1, 'Doanh số A', $2, true), ($3, 'Doanh số B', $4, true), ($5, 'Doanh số C', $6, true)`,
    [vendorA.id, vendorA.slug, vendorB.id, vendorB.slug, vendorC.id, vendorC.slug],
  );
  await ownerPool.query(
    `INSERT INTO users (id, email, password_hash, full_name, role)
     VALUES ($1, $2, 'x', 'Khách mua', 'CUSTOMER')`,
    [buyer.id, buyer.email],
  );

  const numericBase = Date.now();
  await seedOrder(orderA.id, orderA.code, numericBase);
  await seedOrder(orderB.id, orderB.code, numericBase + 1);

  await seedSubOrder(subOrderA1, orderA.id, vendorA.id);
  await seedSubOrder(subOrderA2, orderA.id, vendorA.id);
  await seedSubOrder(subOrderB1, orderB.id, vendorB.id);

  await seedSubOrder(partial, orderB.id, vendorC.id);
  await ownerPool.query(
    `UPDATE sub_orders SET escrow_status = 'HOLDING', payout_status = 'HOLDING' WHERE id = $1`,
    [partial.id],
  );
  await ownerPool.query(
    `INSERT INTO refunds
       (id, refund_code, order_id, sub_order_id, buyer_id, vendor_id, amount_minor, reason, status,
        refund_scope, prorata_basis_minor, vendor_borne_minor, platform_borne_minor)
     VALUES ($1, $2, $3, $4, $5, $6, 20000, 'QUALITY_DISPUTE', 'SUCCEEDED',
             'PARTIAL', 100000, 18400, 1600)`,
    [refundC, `RFD-${partial.code}`, orderB.id, partial.id, buyer.id, vendorC.id],
  );

  await seedPayout(payoutA1, vendorA.id, orderA.id, subOrderA1, 3_000_000);
  await seedPayout(payoutA2, vendorA.id, orderA.id, subOrderA2, 3_000_000 - subOrderA1.netMinor);
  await seedPayout(payoutB1, vendorB.id, orderB.id, subOrderB1, 2_000_000);
});

afterAll(async () => {
  await ownerPool.query('DELETE FROM vendor_ledger_entries WHERE id = ANY($1)', [
    [payoutA1, payoutA2, payoutB1],
  ]);
  await ownerPool.query('DELETE FROM refunds WHERE id = $1', [refundC]);
  await ownerPool.query('DELETE FROM sub_orders WHERE id = ANY($1)', [
    [subOrderA1.id, subOrderA2.id, subOrderB1.id, partial.id],
  ]);
  await ownerPool.query('DELETE FROM orders WHERE id = ANY($1)', [[orderA.id, orderB.id]]);
  await ownerPool.query('DELETE FROM users WHERE id = $1', [buyer.id]);
  await ownerPool.query('DELETE FROM vendors WHERE id = ANY($1)', [
    [vendorA.id, vendorB.id, vendorC.id],
  ]);
  await appPool.end();
  await ownerPool.end();
});

describe('vendor finance RLS', () => {
  it('hides another shop ledger entries from vendor mode', async () => {
    await withContext({ accessMode: 'vendor', vendorId: vendorA.id }, async (client) => {
      expect(
        await countOf(client, 'SELECT count(*) FROM vendor_ledger_entries WHERE id = ANY($1)', [
          [payoutA1, payoutA2],
        ]),
      ).toBe(2);
      expect(
        await countOf(client, 'SELECT count(*) FROM vendor_ledger_entries WHERE id = $1', [
          payoutB1,
        ]),
      ).toBe(0);
    });
  });

  it('hides another shop sub-orders from vendor mode', async () => {
    await withContext({ accessMode: 'vendor', vendorId: vendorA.id }, async (client) => {
      expect(
        await countOf(client, 'SELECT count(*) FROM sub_orders WHERE id = $1', [subOrderA1.id]),
      ).toBe(1);
      expect(
        await countOf(client, 'SELECT count(*) FROM sub_orders WHERE id = $1', [subOrderB1.id]),
      ).toBe(0);
    });
  });

  /**
   * The number the payout table shows and the number the order list shows have
   * to be the same money. One comes from `vendor_ledger_entries`, the other
   * from `sub_orders.vendor_net_earning_minor`; if
   * `EscrowSchedulerService.recordVendorPayout` ever wrote a different amount
   * than it settled, this is where it shows
   * (`plan/08-vendor-orders-finance-dashboard.md` §6).
   */
  it('settles every PAID sub-order for exactly its net earning', async () => {
    await withContext({ accessMode: 'vendor', vendorId: vendorA.id }, async (client) => {
      const payoutTotal = await sumOf(
        client,
        `SELECT COALESCE(SUM(amount_minor), 0) AS total
           FROM vendor_ledger_entries
          WHERE vendor_id = $1 AND entry_type = 'PAYOUT'`,
        [vendorA.id],
      );
      const earnedTotal = await sumOf(
        client,
        `SELECT COALESCE(SUM(vendor_net_earning_minor), 0) AS total
           FROM sub_orders
          WHERE vendor_id = $1 AND payout_status = 'PAID'`,
        [vendorA.id],
      );

      expect(payoutTotal).toBe(subOrderA1.netMinor + subOrderA2.netMinor);
      expect(payoutTotal).toBe(earnedTotal);
    });
  });

  it('orders the payout list by sequence_no, newest first', async () => {
    await withContext({ accessMode: 'vendor', vendorId: vendorA.id }, async (client) => {
      const result = await client.query<{ id: string }>(
        `SELECT id FROM vendor_ledger_entries
          WHERE vendor_id = $1 AND entry_type = 'PAYOUT'
          ORDER BY sequence_no DESC`,
        [vendorA.id],
      );

      expect(result.rows.map((row) => row.id)).toEqual([payoutA2, payoutA1]);
    });
  });

  it('takes a partial refund off revenue, commission and net earnings', async () => {
    const period = {
      from: new Date(Date.now() - 86_400_000),
      to: new Date(Date.now() + 86_400_000),
    };
    const net = {
      revenueMinor: 80_000,
      commissionMinor: 6_400,
      netEarningMinor: 73_600,
      subOrderCount: 1,
    };

    await withContext({ accessMode: 'vendor', vendorId: vendorC.id }, async (client) => {
      const tx = drizzle(client) as unknown as Tx;
      const finance = new VendorFinanceRepository();

      expect(await finance.sumPeriodTotals(vendorC.id, period, tx)).toEqual(net);
      expect(await finance.findRevenueSeries(vendorC.id, period, 'day', tx)).toEqual([
        expect.objectContaining(net),
      ]);
      expect(await finance.sumHeldEarningsMinor(vendorC.id, tx)).toBe(net.netEarningMinor);
      expect(
        await new VendorInsightsRepository().sumRevenueTotals(vendorC.id, period, tx),
      ).toMatchObject({ revenueMinor: net.revenueMinor, netEarningMinor: net.netEarningMinor });
    });
  });

  /**
   * The reason this module has no write endpoint: `WITH CHECK` on
   * `vendor_ledger_entries_access_policy` admits `admin` alone, so a shop
   * cannot add to its own book even in its own access mode.
   */
  it('refuses a vendor-mode write to the ledger', async () => {
    await withContext({ accessMode: 'vendor', vendorId: vendorA.id }, async (client) => {
      await expect(
        client.query(
          `INSERT INTO vendor_ledger_entries
             (vendor_id, entry_type, direction, amount_minor, balance_before_minor,
              balance_after_minor, dedupe_key, description)
           VALUES ($1, 'PAYOUT', 'DEBIT', 1000, 1000, 0, $2, 'Tự ghi sổ')`,
          [vendorA.id, `SELF_WRITE:${suffix}`],
        ),
      ).rejects.toThrow();
    });
  });
});
