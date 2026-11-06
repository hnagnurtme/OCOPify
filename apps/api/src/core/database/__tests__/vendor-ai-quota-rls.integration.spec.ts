import { randomUUID } from 'node:crypto';

import { Pool, type PoolClient } from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { getEnv } from '@/config/index.js';
import {
  ACCESS_MODE_SETTING,
  USER_SETTING,
  VENDOR_SETTING,
  type AccessContext,
} from '@/core/database/request-context.js';

const env = getEnv();

let appPool: Pool;
let ownerPool: Pool;

const suffix = randomUUID().slice(0, 8);
const vendorA = { id: randomUUID(), slug: `va-ai-${suffix}` };
const vendorB = { id: randomUUID(), slug: `vb-ai-${suffix}` };
const userA = { id: randomUUID(), email: `user-a-${suffix}@ocopify.test` };

const quotaA = {
  id: randomUUID(),
  vendorId: vendorA.id,
  currentPlanCode: 'FREE_STARTER',
  totalGrantedCredits: 10,
  usedCredits: 2,
  remainingCredits: 8,
};

const quotaB = {
  id: randomUUID(),
  vendorId: vendorB.id,
  currentPlanCode: 'AI_PACK_100',
  totalGrantedCredits: 110,
  usedCredits: 10,
  remainingCredits: 100,
};

const purchaseA = {
  id: randomUUID(),
  vendorId: vendorA.id,
  purchasedByUserId: userA.id,
  planCode: 'AI_PACK_30',
  planName: 'Gói HTX Cơ Bản',
  creditsAdded: 30,
  priceMinor: 49000,
  currencyCode: 'VND',
  paymentMethod: 'VIETQR',
  transferReference: `REF-A-${suffix}`,
  status: 'COMPLETED',
  idempotencyKey: `idemp-a-${suffix}`,
};

const purchaseB = {
  id: randomUUID(),
  vendorId: vendorB.id,
  purchasedByUserId: userA.id,
  planCode: 'AI_PACK_100',
  planName: 'Gói HTX Tăng Trưởng',
  creditsAdded: 100,
  priceMinor: 129000,
  currencyCode: 'VND',
  paymentMethod: 'VIETQR',
  transferReference: `REF-B-${suffix}`,
  status: 'COMPLETED',
  idempotencyKey: `idemp-b-${suffix}`,
};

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

beforeAll(async () => {
  appPool = new Pool({ connectionString: env.DATABASE_URL, max: 4 });
  ownerPool = new Pool({ connectionString: env.MIGRATION_DATABASE_URL, max: 1 });

  // 1. Create base users and vendors
  await ownerPool.query(
    `INSERT INTO users (id, email, phone_number, password_hash, full_name, role)
     VALUES ($1, $2, '0901234567', 'hash', 'User A', 'CUSTOMER')`,
    [userA.id, userA.email],
  );

  await ownerPool.query(
    `INSERT INTO vendors (id, name, slug, operational_status, is_active)
     VALUES ($1, 'Vendor A', $2, 'READY_FOR_SALE', true)`,
    [vendorA.id, vendorA.slug],
  );

  await ownerPool.query(
    `INSERT INTO vendors (id, name, slug, operational_status, is_active)
     VALUES ($1, 'Vendor B', $2, 'READY_FOR_SALE', true)`,
    [vendorB.id, vendorB.slug],
  );

  // 2. Insert test rows into vendor_ai_quotas
  await ownerPool.query(
    `INSERT INTO vendor_ai_quotas (id, vendor_id, current_plan_code, total_granted_credits, used_credits, remaining_credits)
     VALUES ($1, $2, $3, $4, $5, $6)`,
    [
      quotaA.id,
      quotaA.vendorId,
      quotaA.currentPlanCode,
      quotaA.totalGrantedCredits,
      quotaA.usedCredits,
      quotaA.remainingCredits,
    ],
  );

  await ownerPool.query(
    `INSERT INTO vendor_ai_quotas (id, vendor_id, current_plan_code, total_granted_credits, used_credits, remaining_credits)
     VALUES ($1, $2, $3, $4, $5, $6)`,
    [
      quotaB.id,
      quotaB.vendorId,
      quotaB.currentPlanCode,
      quotaB.totalGrantedCredits,
      quotaB.usedCredits,
      quotaB.remainingCredits,
    ],
  );

  // 3. Insert test rows into vendor_ai_purchases
  await ownerPool.query(
    `INSERT INTO vendor_ai_purchases (
       id, vendor_id, purchased_by_user_id, plan_code, plan_name, credits_added,
       price_minor, currency_code, payment_method, transfer_reference, status, idempotency_key
     ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)`,
    [
      purchaseA.id,
      purchaseA.vendorId,
      purchaseA.purchasedByUserId,
      purchaseA.planCode,
      purchaseA.planName,
      purchaseA.creditsAdded,
      purchaseA.priceMinor,
      purchaseA.currencyCode,
      purchaseA.paymentMethod,
      purchaseA.transferReference,
      purchaseA.status,
      purchaseA.idempotencyKey,
    ],
  );

  await ownerPool.query(
    `INSERT INTO vendor_ai_purchases (
       id, vendor_id, purchased_by_user_id, plan_code, plan_name, credits_added,
       price_minor, currency_code, payment_method, transfer_reference, status, idempotency_key
     ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)`,
    [
      purchaseB.id,
      purchaseB.vendorId,
      purchaseB.purchasedByUserId,
      purchaseB.planCode,
      purchaseB.planName,
      purchaseB.creditsAdded,
      purchaseB.priceMinor,
      purchaseB.currencyCode,
      purchaseB.paymentMethod,
      purchaseB.transferReference,
      purchaseB.status,
      purchaseB.idempotencyKey,
    ],
  );
});

afterAll(async () => {
  await ownerPool.query('DELETE FROM vendor_ai_purchases WHERE id IN ($1, $2)', [
    purchaseA.id,
    purchaseB.id,
  ]);
  await ownerPool.query('DELETE FROM vendor_ai_quotas WHERE id IN ($1, $2)', [
    quotaA.id,
    quotaB.id,
  ]);
  await ownerPool.query('DELETE FROM vendors WHERE id IN ($1, $2)', [vendorA.id, vendorB.id]);
  await ownerPool.query('DELETE FROM users WHERE id = $1', [userA.id]);

  await appPool.end();
  await ownerPool.end();
});

describe('vendor_ai_quotas and vendor_ai_purchases RLS isolation', () => {
  it('Vendor A reads its own quota, but sees zero rows for Vendor B quota', async () => {
    await withContext({ accessMode: 'vendor', vendorId: vendorA.id }, async (client) => {
      const { rows } = await client.query<{ vendor_id: string; remaining_credits: number }>(
        'SELECT vendor_id, remaining_credits FROM vendor_ai_quotas',
      );

      expect(rows).toHaveLength(1);
      expect(rows[0]?.vendor_id).toBe(vendorA.id);
      expect(rows[0]?.remaining_credits).toBe(8);
    });
  });

  it('Vendor A cannot update Vendor B quota (zero rows affected)', async () => {
    await withContext({ accessMode: 'vendor', vendorId: vendorA.id }, async (client) => {
      const res = await client.query(
        'UPDATE vendor_ai_quotas SET remaining_credits = 999 WHERE vendor_id = $1',
        [vendorB.id],
      );
      expect(res.rowCount).toBe(0);
    });

    // Verify Vendor B's quota was untouched in the database
    const { rows } = await ownerPool.query<{ remaining_credits: number }>(
      'SELECT remaining_credits FROM vendor_ai_quotas WHERE id = $1',
      [quotaB.id],
    );
    expect(rows[0]?.remaining_credits).toBe(100);
  });

  it('Vendor A reads its own purchases, but sees zero rows for Vendor B purchases', async () => {
    await withContext({ accessMode: 'vendor', vendorId: vendorA.id }, async (client) => {
      const { rows } = await client.query<{ id: string; vendor_id: string }>(
        'SELECT id, vendor_id FROM vendor_ai_purchases',
      );

      expect(rows).toHaveLength(1);
      expect(rows[0]?.id).toBe(purchaseA.id);
      expect(rows[0]?.vendor_id).toBe(vendorA.id);
    });
  });

  it('Customer and public modes cannot see any vendor AI quotas or purchases (fail-closed)', async () => {
    await withContext({ accessMode: 'customer', userId: userA.id }, async (client) => {
      const quotaRes = await client.query('SELECT id FROM vendor_ai_quotas');
      expect(quotaRes.rows).toHaveLength(0);

      const purchaseRes = await client.query('SELECT id FROM vendor_ai_purchases');
      expect(purchaseRes.rows).toHaveLength(0);
    });

    await withContext({ accessMode: 'public' }, async (client) => {
      const quotaRes = await client.query('SELECT id FROM vendor_ai_quotas');
      expect(quotaRes.rows).toHaveLength(0);

      const purchaseRes = await client.query('SELECT id FROM vendor_ai_purchases');
      expect(purchaseRes.rows).toHaveLength(0);
    });
  });

  it('Admin mode reads all vendor AI quotas and purchases', async () => {
    await withContext({ accessMode: 'admin', reason: 'Audit all quotas' }, async (client) => {
      const quotaRes = await client.query<{ id: string }>(
        'SELECT id FROM vendor_ai_quotas WHERE id IN ($1, $2)',
        [quotaA.id, quotaB.id],
      );
      expect(quotaRes.rows).toHaveLength(2);

      const purchaseRes = await client.query<{ id: string }>(
        'SELECT id FROM vendor_ai_purchases WHERE id IN ($1, $2)',
        [purchaseA.id, purchaseB.id],
      );
      expect(purchaseRes.rows).toHaveLength(2);
    });
  });
});
