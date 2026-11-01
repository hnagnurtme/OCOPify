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

/**
 * Schema added for the platform-admin surface (plan/09 §4, migrations 0031+).
 * Policies and triggers are asserted as `boilerplate_app` — the owner bypasses
 * both, so asserting as owner would prove nothing (docs/rules/08-testing.md C2).
 * Each test runs in a transaction that is rolled back.
 */
const env = getEnv();

const suffix = randomUUID();
const vendorA = { id: randomUUID(), slug: `pa-a-${suffix}` };
const admin = { id: randomUUID(), email: `pa-admin-${suffix}@example.test` };

let appPool: Pool;
let ownerPool: Pool;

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

/** Runs a statement that must fail and returns its Postgres error code. */
async function failureCode(
  client: PoolClient,
  statement: string,
  params: unknown[],
): Promise<string> {
  await client.query('SAVEPOINT attempt');
  try {
    await client.query(statement, params);
  } catch (error) {
    await client.query('ROLLBACK TO SAVEPOINT attempt');
    return (error as { code?: string }).code ?? 'NO_CODE';
  }
  return 'NO_ERROR';
}

async function count(
  client: PoolClient,
  statement: string,
  params: unknown[] = [],
): Promise<number> {
  const result = await client.query<{ count: string }>(statement, params);
  return Number(result.rows[0]?.count ?? '0');
}

const CHECK_VIOLATION = '23514';
const UNIQUE_VIOLATION = '23505';
const RLS_VIOLATION = '42501';

beforeAll(async () => {
  appPool = new Pool({ connectionString: env.DATABASE_URL, max: 4 });
  ownerPool = new Pool({ connectionString: env.MIGRATION_DATABASE_URL, max: 1 });

  await ownerPool.query(
    `INSERT INTO vendors (id, name, slug, is_active) VALUES ($1, 'PA A', $2, true)`,
    [vendorA.id, vendorA.slug],
  );
  await ownerPool.query(
    `INSERT INTO users (id, email, password_hash, full_name, role)
     VALUES ($1, $2, 'x', 'Admin', 'PLATFORM_ADMIN')`,
    [admin.id, admin.email],
  );
});

afterAll(async () => {
  await ownerPool.query('DELETE FROM vendors WHERE id = $1', [vendorA.id]);
  await ownerPool.query('DELETE FROM users WHERE id = $1', [admin.id]);
  await appPool.end();
  await ownerPool.end();
});

describe('0031 vendor_suspensions', () => {
  const insertOpen = `INSERT INTO vendor_suspensions (vendor_id, reason, starts_at, min_lifted_at, created_by_user_id)
                      VALUES ($1, $2, now(), now() + interval '7 days', $3)`;

  it('lets admin mode write and read, and hides the table from every other mode', async () => {
    await withContext(
      { accessMode: 'admin', reason: 'platform-admin-schema test' },
      async (client) => {
        await client.query(insertOpen, [vendorA.id, 'Vi phạm', admin.id]);
        expect(await count(client, 'SELECT count(*) FROM vendor_suspensions')).toBe(1);
      },
    );
    await ownerPool.query(
      `INSERT INTO vendor_suspensions (vendor_id, reason, starts_at, min_lifted_at, created_by_user_id)
       VALUES ($1, 'Seed', now(), now() + interval '7 days', $2)`,
      [vendorA.id, admin.id],
    );
    try {
      for (const context of [
        { accessMode: 'vendor', vendorId: vendorA.id },
        { accessMode: 'public' },
        { accessMode: 'customer', userId: admin.id },
      ] satisfies AccessContext[]) {
        await withContext(context, async (client) => {
          expect(await count(client, 'SELECT count(*) FROM vendor_suspensions')).toBe(0);
          expect(await failureCode(client, insertOpen, [vendorA.id, 'x', admin.id])).toBe(
            RLS_VIOLATION,
          );
        });
      }
    } finally {
      await ownerPool.query('DELETE FROM vendor_suspensions WHERE vendor_id = $1', [vendorA.id]);
    }
  });

  it('refuses a blank reason, a shorter-than-seven-day minimum, and an early lift', async () => {
    await withContext(
      { accessMode: 'admin', reason: 'platform-admin-schema test' },
      async (client) => {
        expect(await failureCode(client, insertOpen, [vendorA.id, '   ', admin.id])).toBe(
          CHECK_VIOLATION,
        );
        expect(
          await failureCode(
            client,
            `INSERT INTO vendor_suspensions (vendor_id, reason, starts_at, min_lifted_at, created_by_user_id)
           VALUES ($1, 'x', now(), now() + interval '6 days', $2)`,
            [vendorA.id, admin.id],
          ),
        ).toBe(CHECK_VIOLATION);
        expect(
          await failureCode(
            client,
            `INSERT INTO vendor_suspensions
             (vendor_id, reason, starts_at, min_lifted_at, lifted_at, lifted_by_user_id, created_by_user_id)
           VALUES ($1, 'x', now(), now() + interval '7 days', now() + interval '1 day', $2, $2)`,
            [vendorA.id, admin.id],
          ),
        ).toBe(CHECK_VIOLATION);
        expect(
          await failureCode(
            client,
            `INSERT INTO vendor_suspensions
             (vendor_id, reason, starts_at, min_lifted_at, lifted_at, created_by_user_id)
           VALUES ($1, 'x', now() - interval '8 days', now() - interval '1 day', now(), $2)`,
            [vendorA.id, admin.id],
          ),
        ).toBe(CHECK_VIOLATION);
      },
    );
  });

  it('allows one open suspension per vendor, and a new one after the first is lifted', async () => {
    await withContext(
      { accessMode: 'admin', reason: 'platform-admin-schema test' },
      async (client) => {
        await client.query(insertOpen, [vendorA.id, 'Lần một', admin.id]);
        expect(await failureCode(client, insertOpen, [vendorA.id, 'Lần hai', admin.id])).toBe(
          UNIQUE_VIOLATION,
        );
        await client.query(
          `UPDATE vendor_suspensions
            SET starts_at = now() - interval '8 days',
                min_lifted_at = now() - interval '1 day',
                lifted_at = now(), lifted_by_user_id = $2
          WHERE vendor_id = $1`,
          [vendorA.id, admin.id],
        );
        await client.query(insertOpen, [vendorA.id, 'Lần hai', admin.id]);
      },
    );
  });
});
