import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import { Pool, type PoolClient } from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { getEnv } from '@/config/index.js';
import {
  ACCESS_MODE_SETTING,
  USER_SETTING,
  VENDOR_SETTING,
  type AccessContext,
} from '@/core/database/request-context.js';

/**
 * DR-0053, migration `0046`: the account a shop is paid into. Connected as the
 * runtime role `boilerplate_app` — the owner bypasses RLS, so asserting as the
 * owner would prove nothing (docs/rules/08-testing.md C2).
 */
const env = getEnv();

let appPool: Pool;
let ownerPool: Pool;

const suffix = randomUUID();
const vendorA = { id: randomUUID(), slug: `pa-a-${suffix}` };
const vendorB = { id: randomUUID(), slug: `pa-b-${suffix}` };
const accountA = randomUUID();
const accountB = randomUUID();
const BANK_CODE = `ZP${suffix.slice(0, 6).toUpperCase()}`;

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

function insertAccount(
  client: Pool | PoolClient,
  id: string,
  vendorId: string,
  status: string,
  extra: { number?: string } = {},
): Promise<unknown> {
  const pendingOrActive = status === 'PENDING_OTP' ? "now() + interval '15 minutes'" : 'NULL';
  const activated = status === 'ACTIVE' ? 'now()' : 'NULL';
  return client.query(
    `INSERT INTO vendor_payout_accounts
       (id, vendor_id, bank_code, bank_name, account_number, account_holder, status, expires_at, activated_at)
     VALUES ($1, $2, $3, 'Test Bank', $4, 'NGUYEN VAN A', $5, ${pendingOrActive}, ${activated})`,
    [id, vendorId, BANK_CODE, extra.number ?? '0123456789', status],
  );
}

beforeAll(async () => {
  appPool = new Pool({ connectionString: env.DATABASE_URL, max: 4 });
  ownerPool = new Pool({ connectionString: env.MIGRATION_DATABASE_URL, max: 1 });

  await ownerPool.query(
    `INSERT INTO vendors (id, name, slug, is_active) VALUES ($1, 'PA A', $2, true), ($3, 'PA B', $4, true)`,
    [vendorA.id, vendorA.slug, vendorB.id, vendorB.slug],
  );
  await ownerPool.query(
    `INSERT INTO banks (code, name, short_name, is_active) VALUES ($1, 'Test Bank', 'TB', true)`,
    [BANK_CODE],
  );
  await insertAccount(ownerPool, accountA, vendorA.id, 'ACTIVE');
  await insertAccount(ownerPool, accountB, vendorB.id, 'ACTIVE');
});

afterAll(async () => {
  await ownerPool.query('DELETE FROM vendor_payout_accounts WHERE bank_code = $1', [BANK_CODE]);
  await ownerPool.query('DELETE FROM banks WHERE code = $1', [BANK_CODE]);
  await ownerPool.query('DELETE FROM vendors WHERE id = ANY($1)', [[vendorA.id, vendorB.id]]);
  await appPool.end();
  await ownerPool.end();
});

describe('vendor_payout_accounts RLS and constraints', () => {
  it('lets a shop read its own account and hides another shop account', async () => {
    await withContext({ accessMode: 'vendor', vendorId: vendorA.id }, async (client) => {
      const own = await client.query('SELECT id FROM vendor_payout_accounts WHERE id = $1', [
        accountA,
      ]);
      const other = await client.query('SELECT id FROM vendor_payout_accounts WHERE id = $1', [
        accountB,
      ]);
      expect(own.rowCount).toBe(1);
      expect(other.rowCount).toBe(0);
    });
  });

  it('refuses a vendor-mode insert for another shop', async () => {
    await withContext({ accessMode: 'vendor', vendorId: vendorA.id }, async (client) => {
      await expect(insertAccount(client, randomUUID(), vendorB.id, 'PENDING_OTP')).rejects.toThrow(
        /row-level security/i,
      );
    });
  });

  it('lets a shop insert a pending change for itself', async () => {
    await withContext({ accessMode: 'vendor', vendorId: vendorA.id }, async (client) => {
      await insertAccount(client, randomUUID(), vendorA.id, 'PENDING_OTP');
    });
  });

  it('rejects a second ACTIVE row for the same shop', async () => {
    await expect(insertAccount(ownerPool, randomUUID(), vendorA.id, 'ACTIVE')).rejects.toThrow(
      /uq_vendor_payout_accounts_active/,
    );
  });

  it('rejects a second PENDING_OTP row for the same shop', async () => {
    await withContext({ accessMode: 'admin', reason: 'payout account test' }, async (client) => {
      await insertAccount(client, randomUUID(), vendorA.id, 'PENDING_OTP');
      await client.query('SAVEPOINT second');
      await expect(insertAccount(client, randomUUID(), vendorA.id, 'PENDING_OTP')).rejects.toThrow(
        /uq_vendor_payout_accounts_pending/,
      );
    });
  });

  it('rejects an account number that is not 6-19 digits', async () => {
    await expect(
      insertAccount(ownerPool, randomUUID(), vendorA.id, 'CANCELLED', { number: '12ab' }),
    ).rejects.toThrow(/ck_vendor_payout_accounts/);
  });

  it('refuses a vendor-mode DELETE of its own row', async () => {
    await withContext({ accessMode: 'vendor', vendorId: vendorA.id }, async (client) => {
      await expect(
        client.query('DELETE FROM vendor_payout_accounts WHERE id = $1', [accountA]),
      ).rejects.toThrow();
    });
  });
});

describe('migration 0046 backfill', () => {
  /** The backfill is the one INSERT in the migration; the DO block after it only reports. */
  const backfillSql =
    readFileSync(
      resolve(import.meta.dirname, '../../../../drizzle/0046_vendor_payout_accounts.sql'),
      'utf8',
    )
      .split('--> statement-breakpoint')
      .find((statement) => statement.trim().startsWith('INSERT INTO')) ?? '';

  it('creates one ACTIVE row per shop from its latest accepted application', async () => {
    const client = await ownerPool.connect();
    try {
      await client.query('BEGIN');
      const vendorC = randomUUID();
      const user = randomUUID();
      await client.query(
        `INSERT INTO vendors (id, name, slug, is_active) VALUES ($1, 'PA C', $2, true)`,
        [vendorC, `pa-c-${suffix}`],
      );
      await client.query(
        `INSERT INTO users (id, email, password_hash, full_name, role)
         VALUES ($1, $2, 'x', 'Applicant', 'CUSTOMER')`,
        [user, `pa-${suffix}@example.test`],
      );
      const insertApp = (number: string, reviewedAt: string): Promise<unknown> =>
        client.query(
          `INSERT INTO vendor_applications (id, applicant_user_id, status, entity_type, legal_name,
             tax_id, hotline, legal_rep_name, legal_rep_cccd, address_province, address_ward,
             address_detail, approved_vendor_id, reviewed_at, bank_code, bank_name,
             bank_account_number, bank_account_holder)
           VALUES ($1, $2, 'ACCEPTED', 'SME', 'PA C', '0101010101', '0900000000', 'Rep',
             '001200000000', 'P', 'W', 'D', $3, $4::timestamptz, $5, 'Test Bank', $6, 'NGUYEN VAN C')`,
          [randomUUID(), user, vendorC, reviewedAt, BANK_CODE, number],
        );
      await insertApp('1111 1111 11', '2026-01-01T00:00:00Z');
      await insertApp('2222222222', '2026-02-01T00:00:00Z');

      await client.query(backfillSql);

      const rows = await client.query<{ account_number: string; status: string }>(
        'SELECT account_number, status FROM vendor_payout_accounts WHERE vendor_id = $1',
        [vendorC],
      );
      expect(rows.rows).toEqual([{ account_number: '2222222222', status: 'ACTIVE' }]);
    } finally {
      await client.query('ROLLBACK');
      client.release();
    }
  });
});
