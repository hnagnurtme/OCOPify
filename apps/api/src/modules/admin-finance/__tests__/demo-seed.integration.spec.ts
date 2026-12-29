import { randomUUID } from 'node:crypto';

import { sql } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { getEnv } from '@/config/index.js';
import { type Tx } from '@/core/database/drizzle.module.js';
import { ACCESS_MODE_SETTING, VENDOR_SETTING } from '@/core/database/request-context.js';
import * as schema from '@/core/database/schema/index.js';
import type { TransactionManager } from '@/core/database/transaction.manager.js';
import type { StorageProvider } from '@/integrations/storage/index.js';
import {
  type DemoSeedReport,
  DemoSeedService,
} from '@/modules/admin-finance/scripts/demo-seed/demo-seed.service.js';
import { FinancialLedgerService } from '@/modules/payments/index.js';

/**
 * The demo batch of plan/17 against the migrated database, for one shop and two
 * months of 1996: written once, run again, and checked by its own verifier.
 */
const env = getEnv();
const suffix = randomUUID().slice(0, 8);
const batch = `it-${suffix}`;
const ids = {
  admin: randomUUID(),
  vendor: randomUUID(),
  region: randomUUID(),
  province: randomUUID(),
  category: randomUUID(),
  product: randomUUID(),
  variant: randomUUID(),
};

let appPool: Pool;
let ownerPool: Pool;
let provinceId: string = ids.province;

const txManager = {
  runAsAdmin: async <T>(_reason: string, fn: (tx: Tx) => Promise<T>): Promise<T> =>
    drizzle(appPool, { schema, casing: 'snake_case' }).transaction(async (tx) => {
      await tx.execute(
        sql`SELECT set_config(${ACCESS_MODE_SETTING}, 'admin', true), set_config(${VENDOR_SETTING}, '', true)`,
      );
      return fn(tx);
    }),
} as unknown as TransactionManager;

const service = new DemoSeedService(txManager, new FinancialLedgerService(), {
  getPublicUrl: (key: string) => `https://cdn.test/${key}`,
} as unknown as StorageProvider);

const run = (apply: boolean): Promise<DemoSeedReport> =>
  service.run({
    apply,
    batch,
    asOf: new Date('1996-04-25T00:00:00Z'),
    vendorIds: [ids.vendor],
    config: { buyerCount: 10, ordersPerMonth: { '1996-03': 30, '1996-04': 30 } },
  });

async function counts(): Promise<Record<string, unknown>> {
  const { rows } = await ownerPool.query<Record<string, unknown>>(
    `SELECT (SELECT COUNT(*) FROM orders WHERE idempotency_key LIKE $1) AS orders,
            (SELECT COUNT(*) FROM products_reviews WHERE product_id = $2) AS reviews,
            (SELECT COUNT(*) FROM vendor_ledger_entries WHERE vendor_id = $3) AS vendor_ledger,
            (SELECT COUNT(*) FROM financial_ledger_entries l JOIN orders o ON o.id = l.order_id
              WHERE o.idempotency_key LIKE $1) AS ledger,
            (SELECT COUNT(*) FROM payout_items WHERE vendor_id = $3) AS payout_items,
            (SELECT COUNT(*) FROM audit_logs WHERE resource_id = $4) AS audits`,
    [`demo-seed:${batch}:%`, ids.product, ids.vendor, batch],
  );
  return rows[0] ?? {};
}

beforeAll(async () => {
  appPool = new Pool({ connectionString: env.DATABASE_URL, max: 2 });
  ownerPool = new Pool({ connectionString: env.MIGRATION_DATABASE_URL, max: 2 });
  await ownerPool.query(
    `INSERT INTO users (id, email, password_hash, full_name, role)
     VALUES ($1, $2, 'x', 'Quản trị', 'PLATFORM_ADMIN')`,
    [ids.admin, `demo-seed-${suffix}@example.test`],
  );
  const { rows } = await ownerPool.query<{ id: string }>(
    `SELECT p.id FROM provinces p JOIN wards w ON w.province_id = p.id
     WHERE p.is_active AND w.is_active LIMIT 1`,
  );
  if (rows[0] !== undefined) {
    provinceId = rows[0].id;
  } else {
    await ownerPool.query(`INSERT INTO regions (id, name, code, slug) VALUES ($1, $2, $3, $3)`, [
      ids.region,
      `Vùng ${suffix}`,
      `R-${suffix}`,
    ]);
    await ownerPool.query(
      `INSERT INTO provinces (id, region_id, name, code, is_active) VALUES ($1, $2, $3, $4, true)`,
      [ids.province, ids.region, `Tỉnh ${suffix}`, `P${suffix}`],
    );
    await ownerPool.query(
      `INSERT INTO wards (province_id, name, code, is_active) VALUES ($1, $2, $3, true)`,
      [ids.province, `Xã ${suffix}`, `W${suffix}`],
    );
  }
  await ownerPool.query(
    `INSERT INTO vendors (id, name, slug, is_active, operational_status, entity_type,
                          address_province, address_detail)
     VALUES ($1, $2, $3, true, 'READY_FOR_SALE', 'COOPERATIVE', 'Huế', '1 Lê Lợi')`,
    [ids.vendor, `Demo ${suffix} HTX`, `demo-${suffix}`],
  );
  await ownerPool.query(
    `INSERT INTO vendor_payout_accounts (vendor_id, bank_code, bank_name, account_number,
                                         account_holder, status, activated_at)
     VALUES ($1, 'VCB', 'Vietcombank', '0011000000', 'HTX DEMO', 'ACTIVE', now())`,
    [ids.vendor],
  );
  await ownerPool.query(`INSERT INTO categories (id, name, slug) VALUES ($1, $2, $3)`, [
    ids.category,
    `Trà ${suffix}`,
    `tra-${suffix}`,
  ]);
  await ownerPool.query(
    `INSERT INTO products (id, vendor_id, category_id, name, slug, status, origin_province_id, published_at)
     VALUES ($1, $2, $3, 'Trà', $4, 'PUBLISHED', $5, '1996-01-01')`,
    [ids.product, ids.vendor, ids.category, `demo-tra-${suffix}`, provinceId],
  );
  await ownerPool.query(
    `INSERT INTO product_variants (id, product_id, vendor_id, sku, name, price_minor, stock_quantity, is_active)
     VALUES ($1, $2, $3, $4, 'Hộp', 90000, 7, true)`,
    [ids.variant, ids.product, ids.vendor, `DEMO-${suffix}`],
  );
});

afterAll(async () => {
  // Orders and ledger rows stay in the test database. The payout periods must
  // go, or the next run meets its own live batches.
  await ownerPool.query('DELETE FROM payout_item_sub_orders WHERE vendor_id = $1', [ids.vendor]);
  await ownerPool.query('DELETE FROM payout_items WHERE vendor_id = $1', [ids.vendor]);
  await ownerPool.query(
    `DELETE FROM payout_batches b WHERE period_start >= '1996-03-01' AND period_end < '1996-05-01'
       AND note LIKE '%plan/17%' AND NOT EXISTS (SELECT 1 FROM payout_items i WHERE i.batch_id = b.id)`,
  );
  await ownerPool.query('DELETE FROM vendor_payout_accounts WHERE vendor_id = $1', [ids.vendor]);
  await appPool.end();
  await ownerPool.end();
});

describe('demo seed', () => {
  it('lists without writing', async () => {
    const report = await run(false);
    expect(report).toMatchObject({ applied: false, problems: [] });
    expect(report.plan.orders.length).toBeGreaterThan(40);
    expect(await counts()).toMatchObject({ orders: '0', audits: '0' });
  });

  it('writes a sound batch, dated in the past, and a second run adds nothing', async () => {
    const first = await run(true);
    expect(first).toMatchObject({ applied: true, resumed: false, problems: [] });
    const written = await counts();
    expect(written).toMatchObject({ orders: String(first.plan.orders.length), audits: '1' });
    expect(Number(written['vendor_ledger'])).toBeGreaterThan(0);

    const second = await run(true);
    expect(second).toMatchObject({ applied: true, resumed: true, problems: [] });
    expect(await counts()).toEqual(written);

    const { rows } = await ownerPool.query<{ late: string; stock: number }>(
      `SELECT (SELECT COUNT(*) FROM financial_ledger_entries l JOIN orders o ON o.id = l.order_id
                WHERE o.idempotency_key LIKE $1 AND l.occurred_at > '1996-04-25') AS late,
              (SELECT stock_quantity FROM product_variants WHERE id = $2) AS stock`,
      [`demo-seed:${batch}:%`, ids.variant],
    );
    expect(rows[0]).toMatchObject({ late: '0', stock: 7 });
  });

  it('refuses to resume when the catalogue has changed', async () => {
    await ownerPool.query('UPDATE product_variants SET price_minor = 95000 WHERE id = $1', [
      ids.variant,
    ]);
    const report = await run(true);
    expect(report.applied).toBe(false);
    expect(report.problems).toContain(
      'The catalogue changed since this batch started; it cannot be resumed',
    );
  });
});
