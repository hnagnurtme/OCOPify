import { randomUUID } from 'node:crypto';

import { eq, sql } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { getEnv } from '@/config/index.js';
import { type Tx } from '@/core/database/drizzle.module.js';
import { ACCESS_MODE_SETTING, VENDOR_SETTING } from '@/core/database/request-context.js';
import * as schema from '@/core/database/schema/index.js';
import { DisputesRepository } from '@/modules/disputes/disputes.repository.js';
import { openDisputeForRefund } from '@/modules/payments/refunds/dispute-intake.js';

/**
 * The SQL of the dispute desk against real rows (DR-0046 §6, step 4f): the
 * `disputes` queue by status and `q`, the Q52 quota count, evidence, the
 * return waybill and the forward shipment it swaps, RTO assessments with
 * their call log, the summary counts and their "start of day" twins, and the
 * audit insert. Written in Pha 4; run in the merge phase (shared database).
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
const disputeIds: Record<string, string> = {};
const shipmentIds: string[] = [];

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

async function seedSubOrder(
  code: string,
  escrowStatus: string,
  payableMinor: number,
  buyerId: string = ids.buyer,
) {
  const id = randomUUID();
  subOrderIds.push(id);
  await ownerPool.query(
    `INSERT INTO sub_orders
       (id, sub_order_code, order_id, vendor_id, buyer_id, status, escrow_status,
        raw_subtotal_minor, sub_order_value_minor, payable_minor)
     VALUES ($1, $2, $3, $4, $5, 'DISPUTED', $6, $7, $7, $7)`,
    [id, code, ids.order, ids.vendor, buyerId, escrowStatus, payableMinor],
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
  buyerId?: string;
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
      opts.buyerId ?? ids.buyer,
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

async function seedShipment(
  subOrderId: string,
  status: string,
  updatedAt: string,
): Promise<string> {
  const id = randomUUID();
  shipmentIds.push(id);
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
       (id, sub_order_id, order_id, vendor_id, carrier_code, tracking_code, shipping_status,
        sender_address_snapshot, recipient_address_snapshot, updated_at, shipping_fee_minor)
     VALUES ($8, $1, $2, $3, 'MOCK', $4, $5, $6, $6, $7, 35000)`,
    [
      subOrderId,
      ids.order,
      ids.vendor,
      `TRK-${suffix}-${randomUUID().slice(0, 4)}`,
      status,
      address,
      updatedAt,
      id,
    ],
  );
  return id;
}

async function seedDispute(opts: {
  key: string;
  subOrderId: string;
  refundKey: string;
  status: string;
  claimedMinor: number;
  createdAt: string;
  isFastTrack?: boolean;
  decidedAt?: string | null;
}) {
  const id = randomUUID();
  disputeIds[opts.key] = id;
  const decided = opts.decidedAt ?? null;
  await ownerPool.query(
    `INSERT INTO disputes
       (id, dispute_code, sub_order_id, vendor_id, buyer_id, refund_id, status, reason_code,
        description, claimed_amount_minor, approved_amount_minor, is_fast_track, auto_resolve_at,
        decided_at, decided_by_actor, decision_note, created_at, updated_at)
     VALUES ($1, $2, $3, $4, $5, $6, $7, 'QUALITY_ISSUE', 'Hộp mận bị bục', $8, $9, $10, $11,
             $12, $13, $14, $15, $15)`,
    [
      id,
      `DSP-${suffix}-${opts.key}`,
      opts.subOrderId,
      ids.vendor,
      ids.buyer,
      refundIds[opts.refundKey] ?? null,
      opts.status,
      opts.claimedMinor,
      opts.status === 'PENDING' || opts.status === 'REJECTED' ? null : opts.claimedMinor,
      opts.isFastTrack ?? false,
      opts.isFastTrack === true ? opts.createdAt : null,
      decided,
      decided === null ? null : 'SYSTEM_CRON',
      opts.status === 'REJECTED' ? 'Không đủ minh chứng' : null,
      opts.createdAt,
    ],
  );
  return id;
}

let before: Awaited<ReturnType<DisputesRepository['findSummary']>>;
let rtoShipmentToday = '';
let forwardShipment = '';

beforeAll(async () => {
  appPool = new Pool({ connectionString: env.DATABASE_URL, max: 4 });
  ownerPool = new Pool({ connectionString: env.MIGRATION_DATABASE_URL, max: 2 });

  before = await asAdmin((tx) => repo.findSummary(DAY_START, new Date(), tx));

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

  await seedRefund({
    key: 'open-small',
    subOrderId: s1,
    reason: 'QUALITY_DISPUTE',
    status: 'PROCESSING',
    amountMinor: 120_000,
    createdAt: BEFORE_DAY,
  });
  await seedRefund({
    key: 'open-today',
    subOrderId: s2,
    reason: 'DISPUTE_WON',
    status: 'PROCESSING',
    amountMinor: 300_000,
    createdAt: TODAY,
    isReturnRequired: true,
  });
  await seedRefund({
    key: 'closed-today',
    subOrderId: s3,
    reason: 'QUALITY_DISPUTE',
    status: 'SUCCEEDED',
    amountMinor: 90_000,
    createdAt: BEFORE_DAY,
    processedAt: TODAY,
  });

  // Pending since before the day started, fast-track small claim.
  await seedDispute({
    key: 'pending-small',
    subOrderId: s1,
    refundKey: 'open-small',
    status: 'PENDING',
    claimedMinor: 120_000,
    createdAt: BEFORE_DAY,
    isFastTrack: true,
  });
  // Filed today, above the ceiling.
  await seedDispute({
    key: 'pending-today',
    subOrderId: s2,
    refundKey: 'open-today',
    status: 'PENDING',
    claimedMinor: 300_000,
    createdAt: TODAY,
  });
  // Decided today: pending at day start, not now; uses one Q52 fast refund.
  await seedDispute({
    key: 'decided-today',
    subOrderId: s3,
    refundKey: 'closed-today',
    status: 'APPROVED_NO_RETURN',
    claimedMinor: 90_000,
    createdAt: BEFORE_DAY,
    decidedAt: TODAY,
  });

  forwardShipment = await seedShipment(s4, 'DELIVERED', BEFORE_DAY);
  const rtoBefore = await seedShipment(s1, 'RETURNING', BEFORE_DAY);
  rtoShipmentToday = await seedShipment(s2, 'RETURNED', TODAY);
  await ownerPool.query(
    `INSERT INTO rto_assessments (shipment_id, sub_order_id, vendor_id, created_at, updated_at)
     VALUES ($1, $2, $3, $4, $4)`,
    [rtoBefore, s1, ids.vendor, BEFORE_DAY],
  );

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
  await ownerPool.query(
    `INSERT INTO dispute_evidence (dispute_id, kind, submitted_by_side, external_url)
     VALUES ($1, 'EXPIRY_LABEL', 'BUYER', 'https://cdn.test/expiry.jpg')`,
    [disputeIds['pending-small']],
  );
});

afterAll(async () => {
  await ownerPool.query('DELETE FROM audit_logs WHERE actor_id = $1', [ids.officer]);
  await ownerPool.query('DELETE FROM support_tickets WHERE id = ANY($1)', [
    [ids.ticket, ids.otherTicket],
  ]);
  await ownerPool.query('DELETE FROM carrier_call_logs WHERE shipment_id = ANY($1)', [shipmentIds]);
  await ownerPool.query('DELETE FROM rto_assessments WHERE vendor_id = $1', [ids.vendor]);
  await ownerPool.query('DELETE FROM dispute_evidence WHERE dispute_id = ANY($1)', [
    Object.values(disputeIds),
  ]);
  await ownerPool.query('DELETE FROM disputes WHERE vendor_id = $1', [ids.vendor]);
  await ownerPool.query('DELETE FROM shipments WHERE vendor_id = $1', [ids.vendor]);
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

describe('DisputesRepository.findCasePage', () => {
  it('lists the pending queue oldest first, with refund and buyer joined', async () => {
    const { rows, total } = await asAdmin((tx) =>
      repo.findCasePage({ q: `SO-DSP-${suffix}`, status: 'PENDING', page: 1, limit: 20 }, tx),
    );

    expect(total).toBe(2);
    expect(rows.map((row) => row.id)).toEqual([
      disputeIds['pending-small'],
      disputeIds['pending-today'],
    ]);
    expect(rows[0]).toMatchObject({
      orderCode: `ORD-DSP-${suffix}`,
      subOrderCode: `SO-DSP-${suffix}-1`,
      escrowStatus: 'FROZEN',
      customerName: 'Khách tranh chấp',
      vendorName: `HTX DSP ${suffix}`,
      claimedAmountMinor: 120_000,
      refundStatus: 'PROCESSING',
      isFastTrack: true,
    });
  });

  it('filters by another status and treats LIKE metacharacters as literals', async () => {
    const decided = await asAdmin((tx) =>
      repo.findCasePage(
        { q: `SO-DSP-${suffix}`, status: 'APPROVED_NO_RETURN', page: 1, limit: 20 },
        tx,
      ),
    );
    expect(decided.rows.map((row) => row.id)).toEqual([disputeIds['decided-today']]);

    const literal = await asAdmin((tx) =>
      repo.findCasePage({ q: `SO-DSP-${suffix}%`, status: 'PENDING', page: 1, limit: 20 }, tx),
    );
    expect(literal.total).toBe(0);
  });
});

describe('DisputesRepository.countFastRefundsByBuyer (Q52)', () => {
  it('counts fast refunds and pending fast-track cases in the rolling window', async () => {
    const { counts, counted } = await asAdmin((tx) =>
      repo.countFastRefundsByBuyer([ids.buyer], new Date(), tx),
    );
    expect(counts.get(ids.buyer)).toBe(2);
    expect(counted.has(disputeIds['pending-small'] ?? '')).toBe(true);
    expect(counted.has(disputeIds['pending-today'] ?? '')).toBe(false);
  });
});

describe('DisputesRepository evidence', () => {
  it('returns filed evidence with its kind, and customer-side ticket media', async () => {
    const filed = await asAdmin((tx) =>
      repo.findDisputeEvidence([disputeIds['pending-small'] ?? ''], tx),
    );
    expect(filed).toEqual([
      {
        disputeId: disputeIds['pending-small'],
        kind: 'EXPIRY_LABEL',
        externalUrl: 'https://cdn.test/expiry.jpg',
      },
    ]);

    const tickets = await asAdmin((tx) => repo.findTicketEvidence([`SO-DSP-${suffix}-1`], tx));
    expect(tickets).toHaveLength(2);
  });
});

describe('jobs wait for the COD settlement (DR-0067)', () => {
  it('lists a COD case only once its reconciliation is settled', async () => {
    const orderId = randomUUID();
    const reconciliationId = randomUUID();
    const subOrderId = await seedSubOrder(`SO-COD-${suffix}`, 'FROZEN', 80_000);
    const shipmentId = await seedShipment(subOrderId, 'DELIVERED', BEFORE_DAY);
    await seedRefund({
      key: 'cod',
      subOrderId,
      reason: 'QUALITY_DISPUTE',
      status: 'PROCESSING',
      amountMinor: 80_000,
      createdAt: BEFORE_DAY,
    });
    const id = await seedDispute({
      key: 'cod',
      subOrderId,
      refundKey: 'cod',
      status: 'PENDING',
      claimedMinor: 80_000,
      createdAt: BEFORE_DAY,
      isFastTrack: true,
    });
    await ownerPool.query('UPDATE disputes SET decide_by_at = $2 WHERE id = $1', [id, BEFORE_DAY]);
    await ownerPool.query(
      `INSERT INTO orders
         (id, order_code, numeric_order_code, buyer_id, idempotency_key, status,
          selected_payment_method, grand_total_minor, delivery_address_snapshot, expires_at)
       VALUES ($1, $2, $3, $4, $5, 'PROCESSING', 'COD', 80000, '{}', now() + interval '1 day')`,
      [orderId, `ORD-COD-${suffix}`, Date.now() * 100 + 8, ids.buyer, `idem-${orderId}`],
    );
    await ownerPool.query('UPDATE sub_orders SET order_id = $2 WHERE id = $1', [
      subOrderId,
      orderId,
    ]);
    await ownerPool.query(
      `INSERT INTO carrier_reconciliations (id, reconciliation_code, carrier_code, status)
       VALUES ($1, $2, 'MOCK', 'MATCHED')`,
      [reconciliationId, `REC-${suffix}`],
    );
    await ownerPool.query(
      `UPDATE shipments SET cod_status = 'COLLECTED', reconciliation_id = $2 WHERE id = $1`,
      [shipmentId, reconciliationId],
    );

    const due = () =>
      asAdmin(async (tx) => ({
        fast: await repo.findDueAutoResolve(new Date(), 1000, tx),
        overdue: await repo.findDueDecisions(new Date(), 1000, tx),
      }));

    try {
      const waiting = await due();
      expect(waiting.fast).not.toContain(id);
      expect(waiting.overdue).not.toContain(id);
      // The prepaid case is not held back.
      expect(waiting.fast).toContain(disputeIds['pending-small']);

      await ownerPool.query(
        `UPDATE carrier_reconciliations SET status = 'SETTLED', settled_at = now() WHERE id = $1`,
        [reconciliationId],
      );
      const settled = await due();
      expect(settled.fast).toContain(id);
      expect(settled.overdue).toContain(id);
    } finally {
      await ownerPool.query('DELETE FROM disputes WHERE id = $1', [id]);
      await ownerPool.query('DELETE FROM shipments WHERE id = $1', [shipmentId]);
      await ownerPool.query('DELETE FROM carrier_reconciliations WHERE id = $1', [
        reconciliationId,
      ]);
      await ownerPool.query('DELETE FROM refunds WHERE id = $1', [refundIds['cod']]);
      await ownerPool.query('DELETE FROM sub_orders WHERE id = $1', [subOrderId]);
      await ownerPool.query('DELETE FROM orders WHERE id = $1', [orderId]);
    }
  });
});

describe('return waybill', () => {
  it('swaps the forward shipment addresses and is no longer a forward shipment', async () => {
    const forward = await asAdmin((tx) => repo.findForwardShipment(subOrderIds[3] ?? '', tx));
    expect(forward?.id).toBe(forwardShipment);

    const created = await asAdmin(async (tx) => {
      if (forward === null) throw new Error('no forward shipment');
      const shipment = await repo.insertReturnShipment(forward, `TH-${suffix}-1`, tx);
      shipmentIds.push(shipment.id);
      return shipment;
    });
    expect(created).toMatchObject({ shippingStatus: 'READY_TO_PICK', codAmountMinor: 0 });
  });
});

describe('RTO assessments', () => {
  it('opens one assessment per shipment and lists it with its calls', async () => {
    const assessmentId = await asAdmin(async (tx) => {
      const shipment = (
        await tx
          .select()
          .from(schema.shipments)
          .where(sql`${schema.shipments.id} = ${rtoShipmentToday}`)
      )[0];
      if (shipment === undefined) throw new Error('missing shipment');
      const id = await repo.insertRtoAssessment(
        shipment,
        { deliveryAttempts: 1, outboundFeeMinor: 35_000, returnFeeMinor: 35_000, decideByAt: null },
        tx,
      );
      if (id === null) throw new Error('not opened');
      await repo.insertCarrierCalls(
        [
          {
            shipmentId: shipment.id,
            rtoAssessmentId: id,
            carrierCode: 'MOCK',
            calledAt: new Date(),
            outcome: 'NO_ANSWER',
            note: 'Không nghe máy',
          },
        ],
        tx,
      );
      // A second sweep is a no-op.
      expect(
        await repo.insertRtoAssessment(
          shipment,
          { deliveryAttempts: 1, outboundFeeMinor: 0, returnFeeMinor: 0, decideByAt: null },
          tx,
        ),
      ).toBeNull();
      return id;
    });

    const { rows, total } = await asAdmin((tx) =>
      repo.findRtoPage({ q: `TRK-${suffix}`, status: 'PENDING', page: 1, limit: 20 }, tx),
    );
    expect(total).toBe(2);
    expect(rows.map((row) => row.id)).toContain(assessmentId);

    const calls = await asAdmin((tx) => repo.findCarrierCalls([assessmentId], tx));
    expect(calls).toEqual([
      expect.objectContaining({ outcome: 'NO_ANSWER', source: 'MOCK_CARRIER' }),
    ]);
  });
});

describe('DisputesRepository.findSummary', () => {
  it('moves each count by exactly what the fixtures add', async () => {
    const after = await asAdmin((tx) => repo.findSummary(DAY_START, new Date(), tx));

    expect(after.openCases - before.openCases).toBe(2);
    // pending-small and decided-today were pending at day start; pending-today did not exist.
    expect(after.openCasesAtDayStart - before.openCasesAtDayStart).toBe(2);
    expect(after.smallClaimsOpen - before.smallClaimsOpen).toBe(1);
    expect(after.autoResolvePending - before.autoResolvePending).toBe(1);
    expect(after.frozenSubOrderCount - before.frozenSubOrderCount).toBe(2);
    expect(after.frozenAmountMinor - before.frozenAmountMinor).toBe(420_000);
    expect(after.pendingRto - before.pendingRto).toBe(2);
    expect(after.pendingRtoAtDayStart - before.pendingRtoAtDayStart).toBe(1);
  });
});

describe('DisputesRepository.insertAudit', () => {
  it('writes one audit row in admin mode', async () => {
    await asAdmin((tx) =>
      repo.insertAudit(
        {
          actorId: ids.officer,
          vendorId: ids.vendor,
          action: 'DISPUTE_DECIDED',
          resourceType: 'Dispute',
          resourceId: disputeIds['pending-small'] ?? '',
          beforeState: { status: 'PENDING' },
          afterState: { status: 'APPROVED_NO_RETURN' },
        },
        tx,
      ),
    );

    const { rows } = await ownerPool.query<{ action: string; resource_type: string }>(
      'SELECT action, resource_type FROM audit_logs WHERE actor_id = $1',
      [ids.officer],
    );
    expect(rows).toEqual([{ action: 'DISPUTE_DECIDED', resource_type: 'Dispute' }]);
  });
});

/**
 * Q52 race (`plan/10` step 4f review): two filings of one customer at the
 * same time. The customer has one fast refund in the window; the first
 * filing takes the second slot and holds its transaction open. The second
 * must wait on the per-buyer advisory lock and then see the first one's row,
 * so it is not fast-tracked. Without the lock it would count 1 and pass too.
 * Runs last: it adds pending fast-track rows the summary test would count.
 */
describe('openDisputeForRefund (Q52 quota lock)', () => {
  it('serializes count and insert per buyer, so concurrent filings cannot both use the last slot', async () => {
    const buyer = ids.otherBuyer;
    const [used, first, second] = await Promise.all(
      ['used', 'first', 'second'].map((key) =>
        seedSubOrder(`SO-Q52-${suffix}-${key}`, 'FROZEN', 100_000, buyer),
      ),
    );
    if (used === undefined || first === undefined || second === undefined) {
      throw new Error('sub-orders not seeded');
    }
    for (const [key, subOrderId] of [
      ['q52-used', used],
      ['q52-first', first],
      ['q52-second', second],
    ] as const) {
      await seedRefund({
        key,
        subOrderId,
        reason: 'QUALITY_DISPUTE',
        status: 'PROCESSING',
        amountMinor: 100_000,
        createdAt: TODAY,
        buyerId: buyer,
      });
    }
    // One fast refund already used in the window.
    await ownerPool.query(
      `INSERT INTO disputes
         (dispute_code, sub_order_id, vendor_id, buyer_id, refund_id, status, reason_code,
          claimed_amount_minor, approved_amount_minor, decided_at, decided_by_actor)
       VALUES ($1, $2, $3, $4, $5, 'APPROVED_NO_RETURN', 'QUALITY_ISSUE', 100000, 100000,
               now(), 'SYSTEM_CRON')`,
      [`DSP-Q52-${suffix}-used`, used, ids.vendor, buyer, refundIds['q52-used']],
    );

    async function file(refundKey: string, afterInsert?: () => Promise<void>) {
      return asAdmin(async (tx) => {
        const refund = (
          await tx
            .select()
            .from(schema.refunds)
            .where(eq(schema.refunds.id, refundIds[refundKey] ?? ''))
        )[0];
        const subOrder = (
          await tx
            .select()
            .from(schema.subOrders)
            .where(eq(schema.subOrders.id, refund?.subOrderId ?? ''))
        )[0];
        if (refund === undefined || subOrder === undefined) throw new Error('fixture missing');
        const dispute = await openDisputeForRefund(tx, {
          refund,
          subOrder,
          reasonCode: 'QUALITY_ISSUE',
          evidenceUrls: [],
          now: new Date(),
        });
        if (afterInsert !== undefined) await afterInsert();
        return dispute;
      });
    }

    let release = (): void => undefined;
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    let markInserted = (): void => undefined;
    const firstInserted = new Promise<void>((resolve) => {
      markInserted = resolve;
    });

    // The first filing holds the lock (and its uncommitted row) until `release`.
    const firstFiling = file('q52-first', async () => {
      markInserted();
      await gate;
    });
    await firstInserted;

    let secondDone = false;
    const secondFiling = file('q52-second').then((dispute) => {
      secondDone = true;
      return dispute;
    });
    await new Promise((resolve) => setTimeout(resolve, 300));
    expect(secondDone).toBe(false);

    release();
    const [a, b] = await Promise.all([firstFiling, secondFiling]);
    expect(a.isFastTrack).toBe(true);
    expect(b.isFastTrack).toBe(false);
    expect(b.autoResolveAt).toBeNull();
  });
});
