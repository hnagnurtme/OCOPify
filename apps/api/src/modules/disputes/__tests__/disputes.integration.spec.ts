import { randomUUID } from 'node:crypto';

import { sql } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { getEnv } from '@/config/index.js';
import { type Tx } from '@/core/database/drizzle.module.js';
import { ACCESS_MODE_SETTING, VENDOR_SETTING } from '@/core/database/request-context.js';
import * as schema from '@/core/database/schema/index.js';
import { DisputesRepository } from '@/modules/disputes/disputes.repository.js';

/**
 * The SQL of the dispute desk against real rows (DR-0046): which refunds are
 * open cases, the `q` match on the sub-order code, evidence from support
 * tickets, the summary counts and their "start of day" twins, and the audit
 * insert.
 *
 * Connected as `boilerplate_app` in `admin` access mode, as the service does
 * through `txManager.runAsAdmin` — never as the owner, which is exempt from
 * its own policies (docs/rules/08-testing.md C2). Fixtures are seeded as owner.
 *
 * The shared database may hold other rows, so the list is narrowed by `q` to
 * this run's suffix and the summary is read as a difference before and after
 * seeding.
 */
const env = getEnv();
const suffix = randomUUID().slice(0, 8).toUpperCase();

let appPool: Pool;
let ownerPool: Pool;
const repo = new DisputesRepository();

const ids = {
  buyer: randomUUID(),
  otherBuyer: randomUUID(),
  officer: randomUUID(),
  vendor: randomUUID(),
  order: randomUUID(),
  ticket: randomUUID(),
  otherTicket: randomUUID(),
};
const subOrderIds: string[] = [];
const refundIds: Record<string, string> = {};

/** A day start well after every fixture's `created_at`, before none of the "today" ones. */
const DAY_START = new Date('2026-11-05T17:00:00.000Z');
const BEFORE_DAY = '2026-11-04T03:00:00Z';
const TODAY = new Date(Date.now()).toISOString();

async function asAdmin<T>(fn: (tx: Tx) => Promise<T>): Promise<T> {
  const db = drizzle(appPool, { schema, casing: 'snake_case' });
  return db.transaction(async (tx) => {
    await tx.execute(
      sql`SELECT set_config(${ACCESS_MODE_SETTING}, 'admin', true), set_config(${VENDOR_SETTING}, '', true)`,
    );
    return fn(tx);
  });
}

async function seedSubOrder(code: string, escrowStatus: string, payableMinor: number) {
  const id = randomUUID();
  subOrderIds.push(id);
  await ownerPool.query(
    `INSERT INTO sub_orders
       (id, sub_order_code, order_id, vendor_id, buyer_id, status, escrow_status,
        raw_subtotal_minor, sub_order_value_minor, payable_minor)
     VALUES ($1, $2, $3, $4, $5, 'DISPUTED', $6, $7, $7, $7)`,
    [id, code, ids.order, ids.vendor, ids.buyer, escrowStatus, payableMinor],
  );
  return id;
}

async function seedRefund(opts: {
  key: string;
  subOrderId: string;
  reason: string;
  status: string;
  amountMinor: number;
  createdAt: string;
  processedAt?: string | null;
  isReturnRequired?: boolean;
}) {
  const id = randomUUID();
  refundIds[opts.key] = id;
  await ownerPool.query(
    `INSERT INTO refunds
       (id, refund_code, order_id, sub_order_id, buyer_id, vendor_id, amount_minor, reason,
        status, is_return_required, notes, created_at, updated_at, processed_at)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, 'Hộp mận bị bục', $11, $11, $12)`,
    [
      id,
      `RFD-${suffix}-${opts.key}`,
      ids.order,
      opts.subOrderId,
      ids.buyer,
      ids.vendor,
      opts.amountMinor,
      opts.reason,
      opts.status,
      opts.isReturnRequired ?? false,
      opts.createdAt,
      opts.processedAt ?? null,
    ],
  );
  return id;
}

async function seedShipment(subOrderId: string, status: string, updatedAt: string) {
  const address = JSON.stringify({
    name: 'A',
    phone: '0900000000',
    addressLine: '1',
    wardName: 'W',
    provinceName: 'P',
    fullAddressText: '1 W P',
  });
  await ownerPool.query(
    `INSERT INTO shipments
       (sub_order_id, order_id, vendor_id, carrier_code, tracking_code, shipping_status,
        sender_address_snapshot, recipient_address_snapshot, updated_at)
     VALUES ($1, $2, $3, 'MOCK', $4, $5, $6, $6, $7)`,
    [
      subOrderId,
      ids.order,
      ids.vendor,
      `TRK-${suffix}-${randomUUID().slice(0, 4)}`,
      status,
      address,
      updatedAt,
    ],
  );
}

let before: Awaited<ReturnType<DisputesRepository['findSummary']>>;

beforeAll(async () => {
  appPool = new Pool({ connectionString: env.DATABASE_URL, max: 4 });
  ownerPool = new Pool({ connectionString: env.MIGRATION_DATABASE_URL, max: 2 });

  before = await asAdmin((tx) => repo.findSummary(DAY_START, tx));

  await ownerPool.query(
    `INSERT INTO users (id, email, password_hash, full_name, role) VALUES
       ($1, $2, 'x', 'Khách tranh chấp', 'CUSTOMER'),
       ($3, $4, 'x', 'Khách khác', 'CUSTOMER'),
       ($5, $6, 'x', 'Cán bộ phân xử', 'PLATFORM_ADMIN')`,
    [
      ids.buyer,
      `dsp-${suffix}@example.test`,
      ids.otherBuyer,
      `dsp-other-${suffix}@example.test`,
      ids.officer,
      `dsp-officer-${suffix}@example.test`,
    ],
  );
  await ownerPool.query(
    `INSERT INTO vendors (id, name, slug, is_active, operational_status)
     VALUES ($1, $2, $3, true, 'READY_FOR_SALE')`,
    [ids.vendor, `HTX DSP ${suffix}`, `dsp-${suffix.toLowerCase()}`],
  );
  await ownerPool.query(
    `INSERT INTO orders
       (id, order_code, numeric_order_code, buyer_id, idempotency_key, status,
        selected_payment_method, grand_total_minor, delivery_address_snapshot, expires_at)
     VALUES ($1, $2, $3, $4, $5, 'PAID', 'VNPAY', 1, $6, now() + interval '1 day')`,
    [
      ids.order,
      `ORD-DSP-${suffix}`,
      Date.now() * 100 + 7,
      ids.buyer,
      `idem-${ids.order}`,
      JSON.stringify({ recipientName: 'Người nhận' }),
    ],
  );

  const s1 = await seedSubOrder(`SO-DSP-${suffix}-1`, 'FROZEN', 120_000);
  const s2 = await seedSubOrder(`SO-DSP-${suffix}-2`, 'FROZEN', 300_000);
  const s3 = await seedSubOrder(`SO-DSP-${suffix}-3`, 'REFUNDED', 90_000);
  const s4 = await seedSubOrder(`SO-DSP-${suffix}-4`, 'HOLDING', 50_000);

  // Open before the day started, small claim.
  await seedRefund({
    key: 'open-small',
    subOrderId: s1,
    reason: 'QUALITY_DISPUTE',
    status: 'PROCESSING',
    amountMinor: 120_000,
    createdAt: BEFORE_DAY,
  });
  // Opened today, above the ceiling, with a return.
  await seedRefund({
    key: 'open-today',
    subOrderId: s2,
    reason: 'DISPUTE_WON',
    status: 'PENDING',
    amountMinor: 300_000,
    createdAt: TODAY,
    isReturnRequired: true,
  });
  // Closed today: open at day start, not now.
  await seedRefund({
    key: 'closed-today',
    subOrderId: s3,
    reason: 'QUALITY_DISPUTE',
    status: 'SUCCEEDED',
    amountMinor: 90_000,
    createdAt: BEFORE_DAY,
    processedAt: TODAY,
  });
  // Not a dispute reason: never a case.
  await seedRefund({
    key: 'cancel',
    subOrderId: s4,
    reason: 'USER_CANCEL',
    status: 'PROCESSING',
    amountMinor: 50_000,
    createdAt: BEFORE_DAY,
  });

  await seedShipment(s1, 'RETURNING', BEFORE_DAY);
  await seedShipment(s2, 'RETURNED', TODAY);
  await seedShipment(s3, 'DELIVERED', BEFORE_DAY);

  await ownerPool.query(
    `INSERT INTO support_tickets
       (id, vendor_id, customer_user_id, order_ref, category, subject, description) VALUES
       ($1, $3, $4, $5, 'COMPLAINT', 'Hàng dập', 'Hộp bục'),
       ($2, $3, $6, $5, 'COMPLAINT', 'Không phải tôi', 'Khác')`,
    [ids.ticket, ids.otherTicket, ids.vendor, ids.buyer, `SO-DSP-${suffix}-1`, ids.otherBuyer],
  );
  await ownerPool.query(
    `INSERT INTO support_ticket_messages (ticket_id, author_side, body, media) VALUES
       ($1, 'CUSTOMER', 'Ảnh đây', $3),
       ($1, 'VENDOR', 'Ảnh kho', $4),
       ($2, 'CUSTOMER', 'Ảnh khác', $5)`,
    [
      ids.ticket,
      ids.otherTicket,
      JSON.stringify([{ type: 'IMAGE', url: 'https://cdn.test/label.jpg' }]),
      JSON.stringify([{ type: 'IMAGE', url: 'https://cdn.test/vendor.jpg' }]),
      JSON.stringify([{ type: 'IMAGE', url: 'https://cdn.test/other.jpg' }]),
    ],
  );
});

afterAll(async () => {
  await ownerPool.query('DELETE FROM audit_logs WHERE actor_id = $1', [ids.officer]);
  await ownerPool.query('DELETE FROM support_tickets WHERE id = ANY($1)', [
    [ids.ticket, ids.otherTicket],
  ]);
  await ownerPool.query('DELETE FROM shipments WHERE sub_order_id = ANY($1)', [subOrderIds]);
  await ownerPool.query('DELETE FROM refunds WHERE id = ANY($1)', [Object.values(refundIds)]);
  await ownerPool.query('DELETE FROM sub_orders WHERE id = ANY($1)', [subOrderIds]);
  await ownerPool.query('DELETE FROM orders WHERE id = $1', [ids.order]);
  await ownerPool.query('DELETE FROM vendors WHERE id = $1', [ids.vendor]);
  await ownerPool.query('DELETE FROM users WHERE id = ANY($1)', [
    [ids.buyer, ids.otherBuyer, ids.officer],
  ]);
  await appPool.end();
  await ownerPool.end();
});

describe('DisputesRepository.findOpenCasePage', () => {
  it('lists only open refunds of the two dispute reasons, oldest first', async () => {
    const { rows, total } = await asAdmin((tx) =>
      repo.findOpenCasePage({ q: `SO-DSP-${suffix}`, page: 1, limit: 20 }, tx),
    );

    expect(total).toBe(2);
    expect(rows.map((row) => row.id)).toEqual([refundIds['open-small'], refundIds['open-today']]);
    expect(rows[0]).toMatchObject({
      orderCode: `ORD-DSP-${suffix}`,
      subOrderCode: `SO-DSP-${suffix}-1`,
      escrowStatus: 'FROZEN',
      customerName: 'Khách tranh chấp',
      vendorName: `HTX DSP ${suffix}`,
      amountMinor: 120_000,
    });
  });

  it('treats LIKE metacharacters in q as literals', async () => {
    const { total } = await asAdmin((tx) =>
      repo.findOpenCasePage({ q: `SO-DSP-${suffix}%`, page: 1, limit: 20 }, tx),
    );
    expect(total).toBe(0);
  });

  it('pages without losing the total', async () => {
    const { rows, total } = await asAdmin((tx) =>
      repo.findOpenCasePage({ q: `SO-DSP-${suffix}`, page: 2, limit: 1 }, tx),
    );
    expect(total).toBe(2);
    expect(rows.map((row) => row.id)).toEqual([refundIds['open-today']]);
  });
});

describe('DisputesRepository.findCaseById', () => {
  it('returns a decided case too, and null for an unknown id', async () => {
    const closed = await asAdmin((tx) => repo.findCaseById(refundIds['closed-today'] ?? '', tx));
    expect(closed?.status).toBe('SUCCEEDED');

    const missing = await asAdmin((tx) => repo.findCaseById(randomUUID(), tx));
    expect(missing).toBeNull();
  });
});

describe('DisputesRepository.findTicketEvidence', () => {
  it('returns customer-side media of tickets naming the code, with the filer', async () => {
    const rows = await asAdmin((tx) => repo.findTicketEvidence([`SO-DSP-${suffix}-1`], tx));

    expect(rows).toHaveLength(2);
    expect(rows).toEqual(
      expect.arrayContaining([
        {
          customerUserId: ids.buyer,
          orderRef: `SO-DSP-${suffix}-1`,
          media: [{ type: 'IMAGE', url: 'https://cdn.test/label.jpg' }],
        },
        {
          customerUserId: ids.otherBuyer,
          orderRef: `SO-DSP-${suffix}-1`,
          media: [{ type: 'IMAGE', url: 'https://cdn.test/other.jpg' }],
        },
      ]),
    );
  });
});

describe('DisputesRepository.findSummary', () => {
  it('moves each count by exactly what the fixtures add', async () => {
    const after = await asAdmin((tx) => repo.findSummary(DAY_START, tx));

    expect(after.openCases - before.openCases).toBe(2);
    // open-small and closed-today were open at day start; open-today did not exist.
    expect(after.openCasesAtDayStart - before.openCasesAtDayStart).toBe(2);
    expect(after.smallClaimsOpen - before.smallClaimsOpen).toBe(1);
    expect(after.frozenSubOrderCount - before.frozenSubOrderCount).toBe(2);
    expect(after.frozenAmountMinor - before.frozenAmountMinor).toBe(420_000);
    expect(after.pendingRto - before.pendingRto).toBe(2);
    expect(after.pendingRtoAtDayStart - before.pendingRtoAtDayStart).toBe(1);
  });
});

describe('DisputesRepository.insertDecisionAudit', () => {
  it('writes one audit row in admin mode', async () => {
    await asAdmin((tx) =>
      repo.insertDecisionAudit(
        {
          actorId: ids.officer,
          vendorId: ids.vendor,
          refundId: refundIds['open-small'] ?? '',
          action: 'DISPUTE_DECIDED',
          beforeState: { status: 'PROCESSING' },
          afterState: { status: 'SUCCEEDED', decision: 'APPROVE_CUSTOMER_DISPOSES' },
        },
        tx,
      ),
    );

    const { rows } = await ownerPool.query<{ action: string; resource_type: string }>(
      'SELECT action, resource_type FROM audit_logs WHERE actor_id = $1',
      [ids.officer],
    );
    expect(rows).toEqual([{ action: 'DISPUTE_DECIDED', resource_type: 'Refund' }]);
  });
});
