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
import { AdminFinanceRepository } from '@/modules/admin-finance/admin-finance.repository.js';
import { FinanceOperationsRepository } from '@/modules/admin-finance/finance-operations.repository.js';
import { FinanceOperationsService } from '@/modules/admin-finance/finance-operations.service.js';
import { FinancePayoutsRepository } from '@/modules/admin-finance/finance-payouts.repository.js';
import { FinancePayoutsService } from '@/modules/admin-finance/finance-payouts.service.js';
import { FinanceTaxRepository } from '@/modules/admin-finance/finance-tax.repository.js';
import { FinanceTaxService } from '@/modules/admin-finance/finance-tax.service.js';
import { FinancialLedgerService } from '@/modules/payments/index.js';

/**
 * The Pha 4 writes of the finance desk against the migrated database
 * (DR-0045 §5–§8): escrow freeze (Q50), payout batch draw → lock → pay with
 * real ledger entries (4c), shipping deduction (4d), tax checks (4e).
 *
 * Runs as `boilerplate_app` in `admin` mode, as `runAsAdmin` does; fixtures
 * are seeded as owner. Written in Pha 4, run in the merge phase (the local
 * database is shared with the other desk lanes while they run).
 *
 * Deliveries are in March 2001 so the payout draw sees only this run's rows.
 */
const env = getEnv();
const suffix = randomUUID().slice(0, 8);

let appPool: Pool;
let ownerPool: Pool;

const ids = {
  admin: randomUUID(),
  buyer: randomUUID(),
  vendor: randomUUID(),
  application: randomUUID(),
};
const orderIds: string[] = [];

async function asAdmin<T>(fn: (tx: Tx) => Promise<T>): Promise<T> {
  const db = drizzle(appPool, { schema, casing: 'snake_case' });
  return db.transaction(async (tx) => {
    await tx.execute(
      sql`SELECT set_config(${ACCESS_MODE_SETTING}, 'admin', true), set_config(${VENDOR_SETTING}, '', true)`,
    );
    return fn(tx);
  });
}

const txManager = {
  runAsAdmin: <T>(_reason: string, fn: (tx: Tx) => Promise<T>) => asAdmin(fn),
} as unknown as TransactionManager;

const ledger = new FinancialLedgerService();
const reads = new AdminFinanceRepository();
const operations = new FinanceOperationsService(
  new FinanceOperationsRepository(),
  reads,
  ledger,
  txManager,
);
const payouts = new FinancePayoutsService(new FinancePayoutsRepository(), ledger, txManager);
const tax = new FinanceTaxService(new FinanceTaxRepository(), txManager);

async function seedOrder(): Promise<string> {
  const id = randomUUID();
  orderIds.push(id);
  await ownerPool.query(
    `INSERT INTO orders
       (id, order_code, numeric_order_code, buyer_id, idempotency_key, status,
        selected_payment_method, grand_total_minor, delivery_address_snapshot,
        expires_at, paid_at)
     VALUES ($1, $2, $3, $4, $5, 'PAID', 'VNPAY', 1, $6, now() + interval '1 day', '2001-03-01T00:00:00Z')`,
    [
      id,
      `FINW-${suffix}-${String(orderIds.length)}`,
      Date.now() * 100 + orderIds.length,
      ids.buyer,
      `idem-${id}`,
      JSON.stringify({ recipientName: 'Người nhận' }),
    ],
  );
  return id;
}

let seq = 0;
async function seedSubOrder(orderId: string, deliveredAt: string): Promise<string> {
  const id = randomUUID();
  seq += 1;
  await ownerPool.query(
    `INSERT INTO sub_orders
       (id, sub_order_code, order_id, vendor_id, buyer_id, status, escrow_status, payout_status,
        raw_subtotal_minor, sub_order_value_minor, payable_minor, commission_rate_bps,
        commission_amount_minor, vendor_net_earning_minor, delivered_at)
     VALUES ($1, $2, $3, $4, $5, 'DELIVERED', 'HOLDING', 'HOLDING',
             100000, 100000, 100000, 800, 8000, 92000, $6)`,
    [id, `SO-FINW-${suffix}-${String(seq)}`, orderId, ids.vendor, ids.buyer, deliveredAt],
  );
  return id;
}

let payoutSubOrder = '';
let freezeSubOrder = '';
let shipmentId = '';

beforeAll(async () => {
  appPool = new Pool({ connectionString: env.DATABASE_URL, max: 4 });
  ownerPool = new Pool({ connectionString: env.MIGRATION_DATABASE_URL, max: 2 });

  await ownerPool.query(
    `INSERT INTO users (id, email, password_hash, full_name, role, platform_desk)
     VALUES ($1, $2, 'x', 'Kế toán', 'PLATFORM_ADMIN', 'FINANCE'),
            ($3, $4, 'x', 'Khách', 'CUSTOMER', NULL)`,
    [ids.admin, `finw-admin-${suffix}@example.test`, ids.buyer, `finw-${suffix}@example.test`],
  );
  await ownerPool.query(
    `INSERT INTO vendors (id, name, slug, is_active, operational_status, tax_id, entity_type,
                          address_province, address_detail)
     VALUES ($1, $2, $3, true, 'READY_FOR_SALE', '12345', 'COOPERATIVE', 'Huế', '1 Lê Lợi')`,
    [ids.vendor, `FINW ${suffix} HTX`, `finw-${suffix}`],
  );

  const orderId = await seedOrder();
  payoutSubOrder = await seedSubOrder(orderId, '2001-03-05T03:00:00Z');
  freezeSubOrder = await seedSubOrder(orderId, '2001-04-05T03:00:00Z');

  shipmentId = randomUUID();
  await ownerPool.query(
    `INSERT INTO shipments (id, sub_order_id, order_id, vendor_id, carrier_code, tracking_code,
                            shipping_status, shipping_fee_minor, weight_grams,
                            sender_address_snapshot, recipient_address_snapshot)
     VALUES ($1, $2, $3, $4, 'MOCK', $5, 'DELIVERED', 20000, 500, '{}'::jsonb, '{}'::jsonb)`,
    [shipmentId, freezeSubOrder, orderId, ids.vendor, `VN-FINW-${suffix}`],
  );
});

afterAll(async () => {
  await ownerPool.query('DELETE FROM audit_logs WHERE actor_id = $1', [ids.admin]);
  await ownerPool.query('DELETE FROM tax_validation_issues WHERE vendor_id = $1', [ids.vendor]);
  await ownerPool.query('DELETE FROM vendor_ledger_entries WHERE vendor_id = $1', [ids.vendor]);
  await ownerPool.query('DELETE FROM financial_ledger_entries WHERE vendor_id = $1', [ids.vendor]);
  await ownerPool.query('DELETE FROM payout_item_sub_orders WHERE vendor_id = $1', [ids.vendor]);
  await ownerPool.query('DELETE FROM payout_items WHERE vendor_id = $1', [ids.vendor]);
  await ownerPool.query('DELETE FROM payout_batches WHERE created_by_user_id = $1', [ids.admin]);
  await ownerPool.query('DELETE FROM shipping_adjustments WHERE vendor_id = $1', [ids.vendor]);
  await ownerPool.query('DELETE FROM shipments WHERE vendor_id = $1', [ids.vendor]);
  await ownerPool.query('DELETE FROM sub_orders WHERE order_id = ANY($1)', [orderIds]);
  await ownerPool.query('DELETE FROM orders WHERE id = ANY($1)', [orderIds]);
  await ownerPool.query('DELETE FROM vendors WHERE id = $1', [ids.vendor]);
  await ownerPool.query('DELETE FROM users WHERE id = ANY($1)', [[ids.admin, ids.buyer]]);
  await appPool.end();
  await ownerPool.end();
});

describe('escrow freeze (Q50)', () => {
  it('freezes, refuses a second freeze, then lifts its own freeze', async () => {
    const frozen = await operations.freezeEscrow(
      freezeSubOrder,
      'Nghi giao dịch bất thường',
      ids.admin,
    );
    expect(frozen).toMatchObject({ escrowStatus: 'FROZEN', holdSource: 'FINANCE' });

    await expect(operations.freezeEscrow(freezeSubOrder, 'Lần hai', ids.admin)).rejects.toThrow();

    const lifted = await operations.unfreezeEscrow(freezeSubOrder, 'Đã xác minh', ids.admin);
    expect(lifted).toMatchObject({ escrowStatus: 'HOLDING', holdSource: null });

    const audits = await ownerPool.query<{ action: string }>(
      `SELECT action FROM audit_logs WHERE resource_id = $1 ORDER BY created_at`,
      [freezeSubOrder],
    );
    expect(audits.rows.map((row) => row.action)).toEqual([
      'FINANCE_ESCROW_FROZEN',
      'FINANCE_ESCROW_UNFROZEN',
    ]);
  });
});

describe('payout batch (4c)', () => {
  it('draws the March delivery, locks, refuses a line without account, then pays it', async () => {
    const created = await payouts.createBatch(
      { periodStart: '2001-03-01', periodEnd: '2001-03-31' },
      ids.admin,
    );
    expect(created.batch.status).toBe('DRAFT');
    expect(created.items).toHaveLength(1);
    expect(created.items[0]).toMatchObject({ netAmountMinor: 92_000, grossAmountMinor: 100_000 });
    expect(created.items[0]?.beneficiary.isComplete).toBe(false);

    const drawn = await ownerPool.query<{ payout_status: string }>(
      'SELECT payout_status FROM sub_orders WHERE id = $1',
      [payoutSubOrder],
    );
    expect(drawn.rows[0]?.payout_status).toBe('PROCESSING');

    const itemId = created.items[0]?.id ?? '';
    await expect(
      payouts.decide(created.batch.id, { itemIds: [itemId], decision: 'APPROVE' }, ids.admin),
    ).rejects.toThrow(/khoá số liệu/);

    await payouts.lockBatch(created.batch.id, ids.admin);
    await expect(
      payouts.decide(created.batch.id, { itemIds: [itemId], decision: 'APPROVE' }, ids.admin),
    ).rejects.toThrow(/thụ hưởng/);

    await ownerPool.query(
      `UPDATE payout_items SET beneficiary_bank_code = 'VCB', beneficiary_account_number = '0123456789',
              beneficiary_account_holder = 'HTX' WHERE id = $1`,
      [itemId],
    );
    const paid = await payouts.decide(
      created.batch.id,
      { itemIds: [itemId], decision: 'APPROVE' },
      ids.admin,
    );
    expect(paid.batch.status).toBe('PAID');
    expect(paid.items[0]?.paymentOrderCode).toMatch(/^UNC-/);

    const after = await ownerPool.query<{ payout_status: string; escrow_status: string }>(
      'SELECT payout_status, escrow_status FROM sub_orders WHERE id = $1',
      [payoutSubOrder],
    );
    expect(after.rows[0]).toEqual({ payout_status: 'PAID', escrow_status: 'RELEASED' });

    const entries = await ownerPool.query<{ entry_type: string }>(
      `SELECT entry_type FROM financial_ledger_entries WHERE sub_order_id = $1`,
      [payoutSubOrder],
    );
    expect(entries.rows.map((row) => row.entry_type)).toEqual(
      expect.arrayContaining(['ESCROW_RELEASE_TO_VENDOR', 'PAYOUT_OUT']),
    );

    const file = await payouts.exportBatch(created.batch.id);
    expect(Buffer.from(file.contentBase64, 'base64').subarray(0, 2).toString()).toBe('PK');
  });
});

describe('shipping adjustment (4d)', () => {
  it('records a heavier parcel and deducts the difference to the shop ledger', async () => {
    const created = await operations.createShippingAdjustment(
      { shipmentId, actualWeightGrams: 1_200, actualFeeMinor: 32_000 },
      ids.admin,
    );
    expect(created).toMatchObject({ adjustmentMinor: 12_000, status: 'PENDING' });

    const deducted = await operations.deductShippingAdjustment(created.id, ids.admin);
    expect(deducted.status).toBe('DEDUCTED');

    const debt = await ownerPool.query<{ amount_minor: string; entry_type: string }>(
      `SELECT amount_minor, entry_type FROM vendor_ledger_entries WHERE dedupe_key = $1`,
      [`SHIPPING_DEBT_WEIGHT:ADJUSTMENT:${created.id}`],
    );
    expect(debt.rows[0]).toMatchObject({ entry_type: 'SHIPPING_DEBT_WEIGHT' });
    expect(Number(debt.rows[0]?.amount_minor)).toBe(12_000);
  });
});

describe('tax data check (4e)', () => {
  it('opens a TAX_ID issue for a malformed tax id and resolves it with a note', async () => {
    const run = await tax.runValidation('2001-Q1', ids.admin);
    expect(run.checkedVendorCount).toBeGreaterThan(0);

    const audit = await ownerPool.query<{ resource_type: string; after_state: unknown }>(
      `SELECT resource_type, after_state FROM audit_logs
        WHERE actor_id = $1 AND action = 'FINANCE_TAX_VALIDATION_RUN' AND resource_id = '2001-Q1'`,
      [ids.admin],
    );
    expect(audit.rows).toHaveLength(1);
    expect(audit.rows[0]).toMatchObject({
      resource_type: 'TaxValidationRun',
      after_state: {
        quarter: '2001-Q1',
        newIssueCount: run.newIssueCount,
        resolvedIssueCount: 0,
        resolvedIssueIds: [],
      },
    });

    const issues = await ownerPool.query<{ id: string; issue_code: string }>(
      `SELECT id, issue_code FROM tax_validation_issues WHERE vendor_id = $1 AND period_quarter = '2001-Q1'`,
      [ids.vendor],
    );
    const codes = issues.rows.map((row) => row.issue_code);
    expect(codes).toContain('TAX_ID_INVALID_FORMAT');

    const taxIssue = issues.rows.find((row) => row.issue_code === 'TAX_ID_INVALID_FORMAT');
    const resolved = await tax.resolveIssue(
      taxIssue?.id ?? '',
      { status: 'IGNORED', note: 'Đã đối chiếu giấy phép' },
      ids.admin,
    );
    expect(resolved.status).toBe('IGNORED');

    const detail = await tax.getVendorDetail(ids.vendor, '2001-Q1');
    expect(detail.log.map((entry) => entry.action)).toContain('FINANCE_TAX_ISSUE_RESOLVED');
  });

  it('closes an issue the data no longer shows, with the closing ids in the run audit', async () => {
    await ownerPool.query('UPDATE vendors SET address_detail = NULL WHERE id = $1', [ids.vendor]);
    await tax.runValidation('2001-Q1', ids.admin);
    const opened = await ownerPool.query<{ id: string }>(
      `SELECT id FROM tax_validation_issues
        WHERE vendor_id = $1 AND period_quarter = '2001-Q1' AND issue_code = 'ADDRESS_INCOMPLETE'
          AND status = 'OPEN'`,
      [ids.vendor],
    );
    const addressIssue = opened.rows[0]?.id ?? '';
    expect(addressIssue).not.toBe('');

    // The 13-digit branch id without a hyphen is valid in the onboarding contract.
    await ownerPool.query(
      `UPDATE vendors SET address_detail = '1 Lê Lợi', tax_id = '0101234567001' WHERE id = $1`,
      [ids.vendor],
    );
    const run = await tax.runValidation('2001-Q1', ids.admin);
    expect(run.resolvedIssueCount).toBeGreaterThanOrEqual(1);

    const closed = await ownerPool.query<{ status: string; resolved_by_user_id: string }>(
      'SELECT status, resolved_by_user_id FROM tax_validation_issues WHERE id = $1',
      [addressIssue],
    );
    expect(closed.rows[0]).toEqual({ status: 'RESOLVED', resolved_by_user_id: ids.admin });

    const audit = await ownerPool.query<{ after_state: { resolvedIssueIds: string[] } }>(
      `SELECT after_state FROM audit_logs
        WHERE actor_id = $1 AND action = 'FINANCE_TAX_VALIDATION_RUN'
        ORDER BY created_at DESC LIMIT 1`,
      [ids.admin],
    );
    expect(audit.rows[0]?.after_state.resolvedIssueIds).toContain(addressIssue);

    const taxIdIssues = await ownerPool.query<{ id: string }>(
      `SELECT id FROM tax_validation_issues
        WHERE vendor_id = $1 AND period_quarter = '2001-Q1'
          AND issue_code = 'TAX_ID_INVALID_FORMAT' AND status = 'OPEN'`,
      [ids.vendor],
    );
    expect(taxIdIssues.rows).toHaveLength(0);
  });
});
