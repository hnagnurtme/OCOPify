import { randomUUID } from 'node:crypto';

import { sql } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { getEnv } from '@/config/index.js';
import { type Tx } from '@/core/database/drizzle.module.js';
import { ACCESS_MODE_SETTING, VENDOR_SETTING } from '@/core/database/request-context.js';
import * as schema from '@/core/database/schema/index.js';
import {
  DISCIPLINE_LEVELS,
  type DisciplineLevel,
} from '@/modules/admin-insights/admin-insights.constants.js';
import { toVendorOperationRow } from '@/modules/admin-insights/admin-insights.mapper.js';
import {
  AdminInsightsRepository,
  type Period,
} from '@/modules/admin-insights/admin-insights.repository.js';

/**
 * The SQL of the admin dashboards against real rows: the GMV predicate, the
 * `Asia/Ho_Chi_Minh` bucketing, the 9-vs-10
 * order boundary and the RLS-mirroring `hiddenProductCount`.
 *
 * Connected as `boilerplate_app` in `admin` access mode, as the service does
 * through `txManager.runAsAdmin` — never as the owner, which is exempt from
 * its own policies (docs/rules/08-testing.md C2). Fixtures are seeded as owner.
 *
 * The shared database may hold other data. The money figures are therefore
 * read in a window in March 2001, which no fixture outside this file touches;
 * the rolling-window vendor and certificate reads are narrowed by `q` to this
 * run's unique suffix.
 */
const env = getEnv();
const suffix = randomUUID().slice(0, 8);

let appPool: Pool;
let ownerPool: Pool;
const repo = new AdminInsightsRepository();

const ids = {
  buyer: randomUUID(),
  region: randomUUID(),
  province: randomUUID(),
  category: randomUUID(),
  asset: randomUUID(),
  v1: randomUUID(),
  v2: randomUUID(),
  v9: randomUUID(),
  v10: randomUUID(),
  vCert: randomUUID(),
};
const orderIds: string[] = [];
const productIds: string[] = [];

/** March 2001, read in Vietnam time. */
const WINDOW: Period = {
  from: new Date('2001-02-28T17:00:00.000Z'), // 2001-03-01T00:00+07:00
  to: new Date('2001-03-31T17:00:00.000Z'),
};

async function asAdmin<T>(fn: (tx: Tx) => Promise<T>): Promise<T> {
  const db = drizzle(appPool, { schema, casing: 'snake_case' });
  return db.transaction(async (tx) => {
    await tx.execute(
      sql`SELECT set_config(${ACCESS_MODE_SETTING}, 'admin', true), set_config(${VENDOR_SETTING}, '', true)`,
    );
    return fn(tx);
  });
}

async function seedOrder(opts: {
  paidAt: string | null;
  method: 'VNPAY' | 'COD';
  status: string;
}): Promise<string> {
  const id = randomUUID();
  orderIds.push(id);
  await ownerPool.query(
    `INSERT INTO orders
       (id, order_code, numeric_order_code, buyer_id, idempotency_key, status,
        selected_payment_method, grand_total_minor, delivery_address_snapshot,
        expires_at, paid_at, created_at)
     VALUES ($1, $2, $3, $4, $5, $6, $7, 1, $8, now() + interval '1 day', $9, COALESCE($9::timestamptz, '2001-03-20T17:30:00Z'))`,
    [
      id,
      `OBS-${suffix}-${String(orderIds.length)}`,
      Date.now() * 100 + orderIds.length,
      ids.buyer,
      `idem-${id}`,
      opts.status,
      opts.method,
      JSON.stringify({ recipientName: 'Người nhận' }),
      opts.paidAt,
    ],
  );
  return id;
}

type CancelInitiator = 'BUYER' | 'VENDOR' | 'SYSTEM_SLA' | 'SYSTEM_PAYMENT' | 'ADMIN';

let subOrderSeq = 0;
async function seedSubOrder(opts: {
  orderId: string;
  vendorId: string;
  status: string;
  payableMinor: number;
  createdAt: string;
  cancelInitiator?: CancelInitiator | null;
}): Promise<string> {
  const id = randomUUID();
  subOrderSeq += 1;
  await ownerPool.query(
    `INSERT INTO sub_orders
       (id, sub_order_code, order_id, vendor_id, buyer_id, status,
        raw_subtotal_minor, sub_order_value_minor, payable_minor, created_at, cancel_initiator)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $7, $7, $8, $9)`,
    [
      id,
      `SO-OBS-${suffix}-${String(subOrderSeq)}`,
      opts.orderId,
      opts.vendorId,
      ids.buyer,
      opts.status,
      opts.payableMinor,
      opts.createdAt,
      opts.cancelInitiator ?? null,
    ],
  );
  return id;
}

async function seedProduct(status: 'PUBLISHED' | 'DRAFT', n: number): Promise<string> {
  const id = randomUUID();
  productIds.push(id);
  await ownerPool.query(
    `INSERT INTO products
       (id, vendor_id, category_id, origin_province_id, name, slug, status, published_at)
     VALUES ($1, $2, $3, $4, $5, $6, $7, CASE WHEN $7 = 'PUBLISHED' THEN now() ELSE NULL END)`,
    [
      id,
      ids.vCert,
      ids.category,
      ids.province,
      `SP OBS ${suffix} ${String(n)}`,
      `sp-obs-${suffix}-${String(n)}`,
      status,
    ],
  );
  return id;
}

async function seedProductCertification(productId: string, expiresAt: string): Promise<string> {
  const id = randomUUID();
  await ownerPool.query(
    `INSERT INTO product_certifications
       (id, product_id, vendor_id, star_rating, certificate_number, issuing_authority,
        issued_at, expires_at, document_asset_id, status, is_current,
        verified_by_user_id, verified_at)
     VALUES ($1, $2, $3, 4, $4, 'UBND tỉnh', $5::timestamptz - interval '2 years', $5,
             $6, 'VERIFIED', true, $7, now())`,
    [id, productId, ids.vCert, `CERT-${suffix}-${id.slice(0, 4)}`, expiresAt, ids.asset, ids.buyer],
  );
  return id;
}

beforeAll(async () => {
  appPool = new Pool({ connectionString: env.DATABASE_URL, max: 4 });
  ownerPool = new Pool({ connectionString: env.MIGRATION_DATABASE_URL, max: 2 });

  await ownerPool.query(
    `INSERT INTO users (id, email, password_hash, full_name, role)
     VALUES ($1, $2, 'x', 'Khách mua', 'CUSTOMER')`,
    [ids.buyer, `obs-${suffix}@example.test`],
  );
  await ownerPool.query(
    `INSERT INTO vendors (id, name, slug, is_active, operational_status) VALUES
       ($1, $6, $7, true, 'READY_FOR_SALE'), ($2, $8, $9, true, 'READY_FOR_SALE'),
       ($3, $10, $11, true, 'READY_FOR_SALE'), ($4, $12, $13, true, 'READY_FOR_SALE'),
       ($5, $14, $15, true, 'READY_FOR_SALE')`,
    [
      ids.v1,
      ids.v2,
      ids.v9,
      ids.v10,
      ids.vCert,
      `OBS ${suffix} Một`,
      `obs-${suffix}-1`,
      `OBS ${suffix} Hai`,
      `obs-${suffix}-2`,
      `OBS ${suffix} Chín`,
      `obs-${suffix}-9`,
      `OBS ${suffix} Mười`,
      `obs-${suffix}-10`,
      `OBS ${suffix} Chứng nhận`,
      `obs-${suffix}-c`,
    ],
  );

  // --- money fixture, March 2001 -------------------------------------------
  // O1 paid 2001-03-10T20:00Z = 11 Mar 03:00 in Vietnam; O2 paid 12 Mar.
  const o1 = await seedOrder({ paidAt: '2001-03-10T20:00:00Z', method: 'VNPAY', status: 'PAID' });
  const o2 = await seedOrder({ paidAt: '2001-03-12T10:00:00Z', method: 'VNPAY', status: 'PAID' });
  const o3 = await seedOrder({ paidAt: null, method: 'VNPAY', status: 'CANCELLED' }); // never paid
  const o4 = await seedOrder({ paidAt: null, method: 'COD', status: 'PROCESSING' });
  const created = '2001-03-10T00:00:00Z';

  await seedSubOrder({
    orderId: o1,
    vendorId: ids.v1,
    status: 'COMPLETED',
    payableMinor: 1_000_000,
    createdAt: created,
  });
  await seedSubOrder({
    orderId: o1,
    vendorId: ids.v2,
    status: 'CONFIRMED',
    payableMinor: 2_500_000,
    createdAt: created,
  });
  // The buyer cancelled it: the dashboard statistic still counts it (Q33).
  await seedSubOrder({
    orderId: o2,
    vendorId: ids.v1,
    status: 'CANCELLED',
    payableMinor: 700_000,
    createdAt: created,
    cancelInitiator: 'BUYER',
  });
  const returned = await seedSubOrder({
    orderId: o2,
    vendorId: ids.v2,
    status: 'RETURNED',
    payableMinor: 400_000,
    createdAt: created,
  });
  await seedSubOrder({
    orderId: o3,
    vendorId: ids.v1,
    status: 'CANCELLED',
    payableMinor: 900_000,
    createdAt: created,
    cancelInitiator: 'SYSTEM_PAYMENT',
  });
  // COD: counted from creation, 2001-03-20T17:30Z = 21 Mar 00:30 in Vietnam.
  await seedSubOrder({
    orderId: o4,
    vendorId: ids.v2,
    status: 'DELIVERED',
    payableMinor: 750_000,
    createdAt: '2001-03-20T17:30:00Z',
  });

  await ownerPool.query(
    `INSERT INTO refunds (refund_code, order_id, sub_order_id, buyer_id, vendor_id,
                          amount_minor, reason, status, processed_at)
     VALUES ($1, $2, $3, $4, $5, 400000, 'GOODS_RETURNED', 'SUCCEEDED', '2001-03-15T00:00:00Z')`,
    [`RF-OBS-${suffix}`, o2, returned, ids.buyer, ids.v2],
  );

  // --- vendor discipline: recent orders, window is relative to now ---------
  const recent = await seedOrder({
    paidAt: new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString(),
    method: 'VNPAY',
    status: 'PAID',
  });
  const now = new Date().toISOString();
  // v9: nine shop-caused cancellations, refusals and missed SLAs both count.
  for (let i = 0; i < 9; i += 1) {
    await seedSubOrder({
      orderId: recent,
      vendorId: ids.v9,
      status: 'CANCELLED',
      payableMinor: 100_000,
      createdAt: now,
      cancelInitiator: i % 2 === 0 ? 'VENDOR' : 'SYSTEM_SLA',
    });
  }
  // v10: ten paid, five cancelled, but only the first is the shop's doing
  // (Q33). The buyer's, the payment window's, the admin's and an
  // unattributed (NULL) one stay out of the numerator, not the denominator.
  const v10Initiators: (CancelInitiator | null)[] = [
    'VENDOR',
    'BUYER',
    'SYSTEM_PAYMENT',
    'ADMIN',
    null,
  ];
  for (let i = 0; i < 10; i += 1) {
    const initiator = v10Initiators[i];
    await seedSubOrder({
      orderId: recent,
      vendorId: ids.v10,
      status: initiator === undefined ? 'COMPLETED' : 'CANCELLED',
      payableMinor: 100_000,
      createdAt: now,
      cancelInitiator: initiator ?? null,
    });
  }

  // --- certificates ---------------------------------------------------------
  await ownerPool.query(
    `INSERT INTO regions (id, code, slug, name, is_active) VALUES ($1, $2, $2, 'Vùng OBS', true)`,
    [ids.region, `obs-${suffix}`],
  );
  await ownerPool.query(
    `INSERT INTO provinces (id, code, name, region_id, is_active) VALUES ($1, $2, 'Tỉnh OBS', $3, true)`,
    [ids.province, `obs-${suffix}`, ids.region],
  );
  await ownerPool.query(
    `INSERT INTO categories (id, name, slug, is_active) VALUES ($1, 'Danh mục OBS', $2, true)`,
    [ids.category, `obs-cat-${suffix}`],
  );
  await ownerPool.query(
    `INSERT INTO media_assets
       (id, storage_key, original_file_name, mime_type, size_bytes, created_by_user_id)
     VALUES ($1, $2, 'c.pdf', 'application/pdf', 100, $3)`,
    [ids.asset, `obs/${suffix}.pdf`, ids.buyer],
  );
  const daysFromNow = (days: number): string =>
    new Date(Date.now() + days * 24 * 60 * 60 * 1000).toISOString();

  const expiredPublished = await seedProduct('PUBLISHED', 1);
  const expiredDraft = await seedProduct('DRAFT', 2);
  const expiring = await seedProduct('PUBLISHED', 3);
  const fresh = await seedProduct('PUBLISHED', 4);
  await seedProductCertification(expiredPublished, daysFromNow(-10));
  await seedProductCertification(expiredDraft, daysFromNow(-10));
  await seedProductCertification(expiring, daysFromNow(20));
  await seedProductCertification(fresh, daysFromNow(200));
  await ownerPool.query(
    `INSERT INTO vendor_certifications
       (vendor_id, certification_type, certificate_number, issuing_authority,
        issued_at, expires_at, document_asset_id, status, is_current, verified_by_user_id, verified_at)
     VALUES ($1, 'FOOD_SAFETY', $2, 'Chi cục ATTP', $3::timestamptz - interval '3 years', $3,
             $4, 'VERIFIED', true, $5, now())`,
    [ids.vCert, `ATTP-${suffix}`, daysFromNow(-1), ids.asset, ids.buyer],
  );
});

afterAll(async () => {
  await ownerPool.query('DELETE FROM refunds WHERE refund_code = $1', [`RF-OBS-${suffix}`]);
  await ownerPool.query('DELETE FROM sub_orders WHERE order_id = ANY($1)', [orderIds]);
  await ownerPool.query('DELETE FROM orders WHERE id = ANY($1)', [orderIds]);
  await ownerPool.query('DELETE FROM vendor_certifications WHERE vendor_id = $1', [ids.vCert]);
  await ownerPool.query('DELETE FROM product_certifications WHERE vendor_id = $1', [ids.vCert]);
  await ownerPool.query('DELETE FROM products WHERE id = ANY($1)', [productIds]);
  await ownerPool.query('DELETE FROM media_assets WHERE id = $1', [ids.asset]);
  await ownerPool.query('DELETE FROM categories WHERE id = $1', [ids.category]);
  await ownerPool.query('DELETE FROM provinces WHERE id = $1', [ids.province]);
  await ownerPool.query('DELETE FROM regions WHERE id = $1', [ids.region]);
  await ownerPool.query('DELETE FROM vendors WHERE id = ANY($1)', [
    [ids.v1, ids.v2, ids.v9, ids.v10, ids.vCert],
  ]);
  await ownerPool.query('DELETE FROM users WHERE id = $1', [ids.buyer]);
  await appPool.end();
  await ownerPool.end();
});

describe('admin dashboard SQL', () => {
  it('sums GMV by hand: paid and kept only, COD from creation, never the unpaid', async () => {
    const totals = await asAdmin((tx) => repo.findSummaryTotals(WINDOW, tx));

    // 1.000.000 + 2.500.000 (online, kept) + 750.000 (COD). Cancelled 700.000,
    // returned 400.000 and the never-paid 900.000 carry no GMV.
    expect(totals.gmvMinor).toBe(4_250_000);
    // Paid population: S1, S2, S3 (cancelled), S4 (returned), COD. Not the unpaid one.
    expect(totals.paidSubOrderCount).toBe(5);
    // The buyer-initiated S3: the statistic counts every cancellation (Q33).
    expect(totals.cancelledSubOrderCount).toBe(1);
    expect(totals.refundedSubOrderCount).toBe(1);
    expect(totals.activeVendorCount).toBe(2);
  });

  it('buckets by Vietnam midnight, not UTC midnight', async () => {
    const day = await asAdmin((tx) => repo.findRevenueSeries(WINDOW, 'day', tx));
    // 10 Mar 20:00Z is already 11 Mar in Vietnam; the COD sale at 17:30Z is 21 Mar 00:30.
    // O2 (12 Mar) holds only a cancelled and a returned sub-order: no GMV, but
    // the bucket is present because the cancellation counts.
    expect(day).toEqual([
      {
        bucket: '2001-03-11T00:00:00+07:00',
        gmvMinor: 3_500_000,
        subOrderCount: 2,
        deliveredSubOrderCount: 1,
        cancelledSubOrderCount: 0,
      },
      {
        bucket: '2001-03-12T00:00:00+07:00',
        gmvMinor: 0,
        subOrderCount: 0,
        deliveredSubOrderCount: 0,
        cancelledSubOrderCount: 1,
      },
      {
        bucket: '2001-03-21T00:00:00+07:00',
        gmvMinor: 750_000,
        subOrderCount: 1,
        deliveredSubOrderCount: 1,
        cancelledSubOrderCount: 0,
      },
    ]);

    const month = await asAdmin((tx) => repo.findRevenueSeries(WINDOW, 'month', tx));
    // COMPLETED + DELIVERED succeed; RETURNED is neither; the never-paid
    // cancellation stays out, so the month agrees with the summary's one.
    expect(month).toEqual([
      {
        bucket: '2001-03-01T00:00:00+07:00',
        gmvMinor: 4_250_000,
        subOrderCount: 3,
        deliveredSubOrderCount: 2,
        cancelledSubOrderCount: 1,
      },
    ]);
  });
});

describe('admin vendor operations SQL', () => {
  it('levels 9 paid sub-orders INSUFFICIENT_DATA and 10 with a real level, counting only shop-caused cancellations', async () => {
    const window: Period = { from: new Date(Date.now() - 30 * 86_400_000), to: new Date() };
    const rows = await asAdmin((tx) => repo.findVendorOperationRows(window, suffix, tx));
    const byId = new Map(rows.map((row) => [row.vendorId, toVendorOperationRow(row)]));

    const nine = byId.get(ids.v9);
    expect(nine).toMatchObject({ totalSubOrders: 9, cancelledSubOrders: 9 });
    expect(nine?.disciplineLevel).toBe('INSUFFICIENT_DATA');

    // Five cancelled, one by the shop: 10%, not 50% (Q33).
    const ten = byId.get(ids.v10);
    expect(ten).toMatchObject({
      totalSubOrders: 10,
      cancelledSubOrders: 1,
      cancellationRateBps: 1000,
    });
    expect(ten?.disciplineLevel).toBe('WARNING');
    expect(ten?.activeSuspension).toBeNull();
  });

  it('reports the open suspension of a shop and ignores a lifted one', async () => {
    const window: Period = { from: new Date(Date.now() - 30 * 86_400_000), to: new Date() };
    const open = randomUUID();
    const lifted = randomUUID();
    await ownerPool.query(
      `INSERT INTO vendor_suspensions
         (id, vendor_id, reason, starts_at, min_lifted_at, lifted_at, lifted_by_user_id, created_by_user_id)
       VALUES ($1, $3, 'Đã gỡ', now() - interval '20 days', now() - interval '13 days',
               now() - interval '12 days', $4, $4),
              ($2, $3, 'Đang khoá', now(), now() + interval '7 days', NULL, NULL, $4)`,
      [lifted, open, ids.v9, ids.buyer],
    );
    try {
      const rows = await asAdmin((tx) => repo.findVendorOperationRows(window, suffix, tx));
      const byId = new Map(rows.map((row) => [row.vendorId, toVendorOperationRow(row)]));

      // One row per shop: the lifted suspension does not duplicate it.
      expect(rows.filter((row) => row.vendorId === ids.v9)).toHaveLength(1);
      expect(byId.get(ids.v9)?.activeSuspension).toMatchObject({ id: open });
      expect(Date.parse(byId.get(ids.v9)?.activeSuspension?.minLiftedAt ?? '')).toBeGreaterThan(
        Date.now(),
      );
      expect(byId.get(ids.v10)?.activeSuspension).toBeNull();
    } finally {
      await ownerPool.query('DELETE FROM vendor_suspensions WHERE id = ANY($1)', [[open, lifted]]);
    }
  });

  describe('paged read', () => {
    const window = (): Period => ({ from: new Date(Date.now() - 30 * 86_400_000), to: new Date() });
    const page = (query: { level?: DisciplineLevel; page: number; limit: number }) =>
      asAdmin((tx) => repo.findVendorOperationPage(window(), { q: suffix, ...query }, tx));

    it('orders worst level first and reports the unpaged total on every page', async () => {
      const first = await page({ page: 1, limit: 2 });
      // WARNING leads; among INSUFFICIENT_DATA the 100% rate of 9 sub-orders beats the idle shops.
      expect(first.rows.map((row) => row.vendorId)).toEqual([ids.v10, ids.v9]);
      expect(first.total).toBe(5);

      const second = await page({ page: 2, limit: 2 });
      expect(second.rows).toHaveLength(2);
      expect(second.total).toBe(5);

      const third = await page({ page: 3, limit: 2 });
      expect(third.rows).toHaveLength(1);

      const past = await page({ page: 4, limit: 2 });
      expect(past.rows).toEqual([]);
      expect(past.total).toBe(5);

      const seen = [...first.rows, ...second.rows, ...third.rows].map((row) => row.vendorId);
      expect(new Set(seen)).toEqual(new Set([ids.v1, ids.v2, ids.v9, ids.v10, ids.vCert]));
    });

    it('filters by level in SQL and agrees with the JavaScript derivation', async () => {
      const warning = await page({ level: 'WARNING', page: 1, limit: 10 });
      expect(warning.rows.map((row) => row.vendorId)).toEqual([ids.v10]);
      expect(warning.total).toBe(1);

      const all = await asAdmin((tx) => repo.findVendorOperationRows(window(), suffix, tx));
      for (const level of DISCIPLINE_LEVELS) {
        const expected = all
          .filter((row) => toVendorOperationRow(row).disciplineLevel === level)
          .map((row) => row.vendorId)
          .sort();
        const got = await page({ level, page: 1, limit: 100 });
        expect(got.rows.map((row) => row.vendorId).sort()).toEqual(expected);
        expect(got.total).toBe(expected.length);
      }
    });
  });
});

describe('admin certification expiries SQL', () => {
  const now = new Date();

  it('counts a hidden product only when a published product lost its certificate', async () => {
    const rows = await asAdmin((tx) =>
      repo.findCertificationRows(
        { now, withinDays: 90, q: suffix },
        ['PRODUCT_OCOP', 'VENDOR_FACILITY'],
        tx,
      ),
    );
    const hiddenByName = new Map(
      rows.map((row) => [row.product?.name ?? row.kind, row.hiddenProductCount]),
    );

    // Expired + PUBLISHED: off the storefront. Expired + DRAFT: not published, so not "hidden".
    expect(hiddenByName.get(`SP OBS ${suffix} 1`)).toBe(1);
    expect(hiddenByName.get(`SP OBS ${suffix} 2`)).toBe(0);
    // Expiring in 20 days is still valid for the RLS function.
    expect(hiddenByName.get(`SP OBS ${suffix} 3`)).toBe(0);
    // 200 days out is outside the 90-day window.
    expect(hiddenByName.has(`SP OBS ${suffix} 4`)).toBe(false);
    // Facility papers are not read by catalog_product_is_public.
    expect(hiddenByName.get('VENDOR_FACILITY')).toBe(0);
  });

  it('filters by state', async () => {
    const expired = await asAdmin((tx) =>
      repo.findCertificationRows(
        { now, withinDays: 90, state: 'EXPIRED', q: suffix },
        ['PRODUCT_OCOP'],
        tx,
      ),
    );
    const expiring = await asAdmin((tx) =>
      repo.findCertificationRows(
        { now, withinDays: 90, state: 'EXPIRING', q: suffix },
        ['PRODUCT_OCOP'],
        tx,
      ),
    );

    const [valid, all] = await Promise.all(
      (['VALID', 'ALL'] as const).map((state) =>
        asAdmin((tx) =>
          repo.findCertificationRows(
            { now, withinDays: 90, state, q: suffix },
            ['PRODUCT_OCOP'],
            tx,
          ),
        ),
      ),
    );

    expect(expired).toHaveLength(2);
    expect(expiring).toHaveLength(1);
    // The paper lapsing in 200 days: outside the window, so only these two show it.
    expect(valid?.map((row) => row.product?.name)).toEqual([`SP OBS ${suffix} 4`]);
    expect(all).toHaveLength(4);
  });

  it("runs the KPI strip query and includes this run's fixtures", async () => {
    const stats = await asAdmin((tx) => repo.findCertificationStats(now, tx));

    // Lower bounds only: the shared database may hold other certificates.
    // Fixtures: 2 expired product certs + 1 expired facility cert; 1 product
    // cert expiring in 20 days; 1 published product hidden.
    expect(stats.expiredCount).toBeGreaterThanOrEqual(3);
    expect(stats.expiringWithin30Days).toBeGreaterThanOrEqual(1);
    expect(stats.expiringWithin60Days).toBeGreaterThanOrEqual(stats.expiringWithin30Days);
    expect(stats.expiringWithin90Days).toBeGreaterThanOrEqual(stats.expiringWithin60Days);
    expect(stats.hiddenProductCount).toBeGreaterThanOrEqual(1);
  });

  describe('paged read', () => {
    const both = ['PRODUCT_OCOP', 'VENDOR_FACILITY'] as const;
    const read = (
      filter: { state?: 'EXPIRED' | 'EXPIRING'; q?: string },
      kinds: readonly ('PRODUCT_OCOP' | 'VENDOR_FACILITY')[],
      page: number,
      limit: number,
    ) =>
      asAdmin((tx) =>
        repo.findCertificationPage(
          { now, withinDays: 90, q: suffix, ...filter },
          kinds,
          { page, limit },
          tx,
        ),
      );

    it('merges both kinds, soonest to lapse first, and counts the whole set', async () => {
      const first = await read({}, both, 1, 3);
      // Two expired product papers (-10 days), the facility paper (-1 day), then the one expiring in 20 days.
      expect(first.total).toBe(4);
      expect(first.rows.map((row) => row.kind)).toEqual([
        'PRODUCT_OCOP',
        'PRODUCT_OCOP',
        'VENDOR_FACILITY',
      ]);
      expect(first.rows[2]?.product).toBeNull();
      expect(first.rows.map((row) => row.hiddenProductCount).sort()).toEqual([0, 0, 1]);

      const second = await read({}, both, 2, 3);
      expect(second.total).toBe(4);
      expect(second.rows.map((row) => row.product?.name)).toEqual([`SP OBS ${suffix} 3`]);

      const past = await read({}, both, 3, 3);
      expect(past.rows).toEqual([]);
      expect(past.total).toBe(4);
    });

    it('pushes kind, state and q into the query', async () => {
      expect((await read({}, ['VENDOR_FACILITY'], 1, 20)).total).toBe(1);
      expect((await read({ state: 'EXPIRING' }, both, 1, 20)).total).toBe(1);
      expect((await read({ state: 'EXPIRED' }, both, 1, 20)).total).toBe(3);
      expect((await read({ q: `ATTP-${suffix}` }, both, 1, 20)).total).toBe(1);
      expect(await read({}, [], 1, 20)).toEqual({ rows: [], total: 0 });
    });
  });
});
