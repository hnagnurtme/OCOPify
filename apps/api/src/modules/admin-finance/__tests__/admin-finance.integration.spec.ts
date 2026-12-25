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
  AdminFinanceRepository,
  type Period,
} from '@/modules/admin-finance/admin-finance.repository.js';

/**
 * The SQL of the finance desk against real rows (DR-0045 §3): the ledger
 * windows and `Asia/Ho_Chi_Minh` day buckets, the "money held" predicate, the
 * escrow list population and the refund search.
 *
 * Connected as `boilerplate_app` in `admin` access mode, as the service does
 * through `txManager.runAsAdmin` — never as the owner, which is exempt from
 * its own policies (docs/rules/08-testing.md C2). Fixtures are seeded as owner.
 *
 * The shared database may hold other data. Ledger figures are read in a window
 * in March 2001 that no other fixture touches; lists are narrowed by `q` to
 * this run's suffix; the "now" balances are compared as a before/after delta.
 */
const env = getEnv();
const suffix = randomUUID().slice(0, 8);

let appPool: Pool;
let ownerPool: Pool;
const repo = new AdminFinanceRepository();

const ids = { buyer: randomUUID(), vendor: randomUUID() };
const orderIds: string[] = [];
const ledgerIds: string[] = [];

/** March 2001, read in Vietnam time. */
const MARCH: Period = {
  from: new Date('2001-02-28T17:00:00.000Z'),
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

async function seedOrder(opts: { paidAt: string | null; method: 'VNPAY' | 'COD' }) {
  const id = randomUUID();
  orderIds.push(id);
  const code = `FIN-${suffix}-${String(orderIds.length)}`;
  await ownerPool.query(
    `INSERT INTO orders
       (id, order_code, numeric_order_code, buyer_id, idempotency_key, status,
        selected_payment_method, grand_total_minor, delivery_address_snapshot,
        expires_at, paid_at)
     VALUES ($1, $2, $3, $4, $5, 'PAID', $6, 1, $7, now() + interval '1 day', $8)`,
    [
      id,
      code,
      Date.now() * 100 + orderIds.length,
      ids.buyer,
      `idem-${id}`,
      opts.method,
      JSON.stringify({ recipientName: 'Người nhận' }),
      opts.paidAt,
    ],
  );
  return { id, code };
}

let subOrderSeq = 0;
async function seedSubOrder(opts: {
  orderId: string;
  status: string;
  escrowStatus: string;
  payoutStatus?: string;
  payableMinor: number;
  netMinor?: number;
  deliveredAt?: string | null;
}): Promise<{ id: string; code: string }> {
  const id = randomUUID();
  subOrderSeq += 1;
  const code = `SO-FIN-${suffix}-${String(subOrderSeq)}`;
  await ownerPool.query(
    `INSERT INTO sub_orders
       (id, sub_order_code, order_id, vendor_id, buyer_id, status, escrow_status, payout_status,
        raw_subtotal_minor, sub_order_value_minor, payable_minor, vendor_net_earning_minor,
        delivered_at)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $9, $9, $10, $11)`,
    [
      id,
      code,
      opts.orderId,
      ids.vendor,
      ids.buyer,
      opts.status,
      opts.escrowStatus,
      opts.payoutStatus ?? 'HOLDING',
      opts.payableMinor,
      opts.netMinor ?? 0,
      opts.deliveredAt ?? null,
    ],
  );
  return { id, code };
}

async function seedLedger(opts: {
  entryType: string;
  direction: 'CREDIT' | 'DEBIT';
  bucket: string;
  amountMinor: number;
  occurredAt: string;
  subOrderId?: string;
}): Promise<void> {
  const id = randomUUID();
  ledgerIds.push(id);
  await ownerPool.query(
    `INSERT INTO financial_ledger_entries
       (id, transaction_ref, entry_type, direction, account_bucket, amount_minor,
        balance_before_minor, balance_after_minor, description, dedupe_key,
        prev_entry_hash, entry_hash, occurred_at, sub_order_id, vendor_id)
     VALUES ($1, $2, $3, $4, $5, $6, 0, 0, 'fixture', $7, 'x', $8, $9, $10, $11)`,
    [
      id,
      `TX-FIN-${suffix}`,
      opts.entryType,
      opts.direction,
      opts.bucket,
      opts.amountMinor,
      `FIN-${suffix}-${id}`,
      `hash-${id}`,
      opts.occurredAt,
      opts.subOrderId ?? null,
      opts.subOrderId === undefined ? null : ids.vendor,
    ],
  );
}

let heldSubOrder = { id: '', code: '' };
let cancelledUnpaid = { id: '', code: '' };
let refundOrderCode = '';

beforeAll(async () => {
  appPool = new Pool({ connectionString: env.DATABASE_URL, max: 4 });
  ownerPool = new Pool({ connectionString: env.MIGRATION_DATABASE_URL, max: 2 });

  await ownerPool.query(
    `INSERT INTO users (id, email, password_hash, full_name, role)
     VALUES ($1, $2, 'x', 'Khách mua', 'CUSTOMER')`,
    [ids.buyer, `fin-${suffix}@example.test`],
  );
  await ownerPool.query(
    `INSERT INTO vendors (id, name, slug, is_active, operational_status, tax_id)
     VALUES ($1, $2, $3, true, 'READY_FOR_SALE', '0101234567')`,
    [ids.vendor, `FIN ${suffix} HTX`, `fin-${suffix}`],
  );

  const paid = await seedOrder({ paidAt: '2001-03-10T20:00:00Z', method: 'VNPAY' });
  heldSubOrder = await seedSubOrder({
    orderId: paid.id,
    status: 'DELIVERED',
    escrowStatus: 'HOLDING',
    payableMinor: 450_000,
    deliveredAt: '2001-03-12T03:30:00Z',
  });
  cancelledUnpaid = await seedSubOrder({
    orderId: paid.id,
    status: 'CANCELLED',
    escrowStatus: 'HOLDING',
    payableMinor: 1,
  });
  await seedSubOrder({
    orderId: paid.id,
    status: 'COMPLETED',
    escrowStatus: 'RELEASED',
    payoutStatus: 'ELIGIBLE',
    payableMinor: 300_000,
    netMinor: 276_000,
  });

  // 10 Mar 20:00Z is 11 Mar 03:00 in Vietnam: the day bucket must say the 11th.
  await seedLedger({
    entryType: 'PAYMENT_IN_ESCROW',
    direction: 'CREDIT',
    bucket: 'PLATFORM_ESCROW',
    amountMinor: 750_000,
    occurredAt: '2001-03-10T20:00:00Z',
  });
  await seedLedger({
    entryType: 'ESCROW_RELEASE_TO_VENDOR',
    direction: 'DEBIT',
    bucket: 'PLATFORM_ESCROW',
    amountMinor: 300_000,
    occurredAt: '2001-03-15T02:00:00Z',
    subOrderId: heldSubOrder.id,
  });
  // A refund leaves escrow too, but it is not a release.
  await seedLedger({
    entryType: 'REFUND_OUT',
    direction: 'DEBIT',
    bucket: 'PLATFORM_ESCROW',
    amountMinor: 50_000,
    occurredAt: '2001-03-15T03:00:00Z',
  });
  await seedLedger({
    entryType: 'PLATFORM_COMMISSION',
    direction: 'CREDIT',
    bucket: 'PLATFORM_REVENUE',
    amountMinor: 24_000,
    occurredAt: '2001-03-15T02:00:00Z',
  });
  // Outside March: must not leak into the window.
  await seedLedger({
    entryType: 'PAYMENT_IN_ESCROW',
    direction: 'CREDIT',
    bucket: 'PLATFORM_ESCROW',
    amountMinor: 999_000,
    occurredAt: '2001-04-02T00:00:00Z',
  });

  const refundOrder = await seedOrder({ paidAt: '2001-03-10T20:00:00Z', method: 'VNPAY' });
  refundOrderCode = refundOrder.code;
  await ownerPool.query(
    `INSERT INTO refunds (refund_code, order_id, buyer_id, vendor_id, amount_minor, reason, status)
     VALUES ($1, $2, $3, $4, 120000, 'QUALITY_DISPUTE', 'PENDING'),
            ($5, $2, $3, $4, 80000, 'GOODS_RETURNED', 'SUCCEEDED')`,
    [`RF-FIN-${suffix}-1`, refundOrder.id, ids.buyer, ids.vendor, `RF-FIN-${suffix}-2`],
  );
});

afterAll(async () => {
  await ownerPool.query('DELETE FROM financial_ledger_entries WHERE id = ANY($1)', [ledgerIds]);
  await ownerPool.query('DELETE FROM refunds WHERE order_id = ANY($1)', [orderIds]);
  await ownerPool.query('DELETE FROM sub_orders WHERE order_id = ANY($1)', [orderIds]);
  await ownerPool.query('DELETE FROM orders WHERE id = ANY($1)', [orderIds]);
  await ownerPool.query('DELETE FROM vendors WHERE id = $1', [ids.vendor]);
  await ownerPool.query('DELETE FROM users WHERE id = $1', [ids.buyer]);
  await appPool.end();
  await ownerPool.end();
});

describe('AdminFinanceRepository (integration)', () => {
  it('forecasts what a batch could draw, with no scan having marked it ELIGIBLE', async () => {
    const cutoff = new Date(Date.now() - 72 * 60 * 60 * 1000);
    const forecast = () => asAdmin((tx) => repo.findPayoutForecast(cutoff, tx));
    const before = await forecast();

    const paid = await seedOrder({ paidAt: '2001-03-10T20:00:00Z', method: 'VNPAY' });
    const cod = await seedOrder({ paidAt: null, method: 'COD' });
    const base = { status: 'DELIVERED', escrowStatus: 'HOLDING', payableMinor: 100_000 };
    const old = '2001-03-12T03:30:00Z';
    await seedSubOrder({ ...base, orderId: paid.id, netMinor: 92_000, deliveredAt: old });
    // Not payable: inside the 72-hour hold, frozen, and COD the carrier has not settled.
    await seedSubOrder({
      ...base,
      orderId: paid.id,
      netMinor: 1_000,
      deliveredAt: new Date().toISOString(),
    });
    await seedSubOrder({
      ...base,
      orderId: paid.id,
      escrowStatus: 'FROZEN',
      netMinor: 2_000,
      deliveredAt: old,
    });
    await seedSubOrder({ ...base, orderId: cod.id, netMinor: 4_000, deliveredAt: old });

    const after = await forecast();
    expect(after.amountMinor - before.amountMinor).toBe(92_000);
    expect(after.subOrderCount - before.subOrderCount).toBe(1);
    expect(after.vendorCount - before.vendorCount).toBe(1);
  });

  it('sums escrow inflow and net service revenue inside the window only', async () => {
    const totals = await asAdmin((tx) => repo.findPeriodTotals(MARCH, tx));
    expect(totals).toEqual({ transactionVolumeMinor: 750_000, serviceRevenueMinor: 24_000 });
  });

  it('buckets the escrow flow by Vietnamese day and keeps refunds out of releases', async () => {
    const flow = await asAdmin((tx) => repo.findEscrowFlow(MARCH, tx));
    expect(flow).toEqual([
      { day: '2001-03-11', inflowMinor: 750_000, releasedMinor: 0 },
      { day: '2001-03-15', inflowMinor: 0, releasedMinor: 300_000 },
    ]);
  });

  it('counts a newly frozen, paid sub-order into the held and frozen balances', async () => {
    const before = await asAdmin((tx) => repo.findEscrowBalance(tx));
    const order = await seedOrder({ paidAt: '2001-03-10T20:00:00Z', method: 'VNPAY' });
    await seedSubOrder({
      orderId: order.id,
      status: 'DISPUTED',
      escrowStatus: 'FROZEN',
      payableMinor: 210_000,
    });
    // A COD parcel not yet delivered holds no money.
    const cod = await seedOrder({ paidAt: null, method: 'COD' });
    await seedSubOrder({
      orderId: cod.id,
      status: 'SHIPPING',
      escrowStatus: 'HOLDING',
      payableMinor: 5_000_000,
    });
    const after = await asAdmin((tx) => repo.findEscrowBalance(tx));

    expect(after.heldMinor - before.heldMinor).toBe(210_000);
    expect(after.heldCount - before.heldCount).toBe(1);
    expect(after.frozenMinor - before.frozenMinor).toBe(210_000);
    expect(after.frozenCount - before.frozenCount).toBe(1);
  });

  it('lists the escrow population by search, without the cancelled-before-payment row', async () => {
    const page = await asAdmin((tx) =>
      repo.findEscrowPage({ q: `SO-FIN-${suffix}`, page: 1, limit: 50 }, tx),
    );
    const codes = page.rows.map((row) => row.subOrderCode);

    expect(codes).toContain(heldSubOrder.code);
    expect(codes).not.toContain(cancelledUnpaid.code);
    expect(page.total).toBe(page.rows.length);

    const eligible = await asAdmin((tx) =>
      repo.findEscrowPage({ q: suffix, payoutStatus: 'ELIGIBLE', page: 1, limit: 50 }, tx),
    );
    expect(eligible.rows.map((row) => row.payoutStatus)).toEqual(['ELIGIBLE']);
  });

  it('pages refunds with search and status filter, joined to the order code', async () => {
    const all = await asAdmin((tx) =>
      repo.findRefundPage({ q: `RF-FIN-${suffix}`, page: 1, limit: 1 }, tx),
    );
    expect(all.total).toBe(2);
    expect(all.rows).toHaveLength(1);

    const pending = await asAdmin((tx) =>
      repo.findRefundPage({ q: refundOrderCode, status: 'PENDING', page: 1, limit: 20 }, tx),
    );
    expect(pending.rows).toHaveLength(1);
    expect(pending.rows[0]).toMatchObject({
      orderCode: refundOrderCode,
      reason: 'QUALITY_DISPUTE',
      vendorName: `FIN ${suffix} HTX`,
    });
  });

  it('reads the latest escrow ledger entries with their vendor', async () => {
    const activity = await asAdmin((tx) => repo.findRecentEscrowActivity(50, tx));
    const release = activity.find(
      (row) =>
        row.entryType === 'ESCROW_RELEASE_TO_VENDOR' && row.subOrderCode === heldSubOrder.code,
    );
    expect(release?.vendorName).toBe(`FIN ${suffix} HTX`);
  });
});
