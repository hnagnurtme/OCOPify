import { randomUUID } from 'node:crypto';

import { Pool, type PoolClient } from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { getEnv } from '@/config/index.js';
import {
  ACCESS_MODE_SETTING,
  VENDOR_SETTING,
  type AccessContext,
} from '@/core/database/request-context.js';

const env = getEnv();

interface IdRow {
  id: string;
}

let appPool: Pool;
let ownerPool: Pool;

const vendorA = { id: randomUUID(), slug: `oauth-rls-a-${randomUUID()}` };
const userA = { id: randomUUID(), email: `oauth-rls-${randomUUID()}@example.test` };
const oauthRowId = randomUUID();

async function withContext<T>(
  context: AccessContext,
  fn: (client: PoolClient) => Promise<T>,
): Promise<T> {
  const client = await appPool.connect();
  try {
    await client.query('BEGIN');
    await client.query('SELECT set_config($1, $2, true), set_config($3, $4, true)', [
      ACCESS_MODE_SETTING,
      context.accessMode,
      VENDOR_SETTING,
      context.accessMode === 'vendor' ? context.vendorId : '',
    ]);
    return await fn(client);
  } finally {
    await client.query('ROLLBACK');
    client.release();
  }
}

async function withoutContext<T>(fn: (client: PoolClient) => Promise<T>): Promise<T> {
  const client = await appPool.connect();
  try {
    await client.query('BEGIN');
    return await fn(client);
  } finally {
    await client.query('ROLLBACK');
    client.release();
  }
}

beforeAll(async () => {
  appPool = new Pool({ connectionString: env.DATABASE_URL, max: 4 });
  ownerPool = new Pool({ connectionString: env.MIGRATION_DATABASE_URL, max: 1 });

  await ownerPool.query(
    `INSERT INTO vendors (id, name, slug, is_active) VALUES ($1, 'OAuth RLS Vendor', $2, true)`,
    [vendorA.id, vendorA.slug],
  );
  await ownerPool.query(
    `INSERT INTO users (id, email, password_hash, full_name, role, vendor_id, is_email_verified)
     VALUES ($1, $2, NULL, 'OAuth Vendor User', 'VENDOR_ADMIN', $3, true)`,
    [userA.id, userA.email, vendorA.id],
  );
  await ownerPool.query(
    `INSERT INTO user_oauth_accounts (id, user_id, provider, provider_account_id, provider_email)
     VALUES ($1, $2, 'GOOGLE', $3, $4)`,
    [oauthRowId, userA.id, `sub-${randomUUID()}`, userA.email],
  );
});

afterAll(async () => {
  await ownerPool.query('DELETE FROM users WHERE id = $1', [userA.id]);
  await ownerPool.query('DELETE FROM vendors WHERE id = $1', [vendorA.id]);
  await Promise.all([appPool.end(), ownerPool.end()]);
});

describe('user_oauth_accounts RLS isolation (boilerplate_app)', () => {
  it('has RLS enabled and forced with exactly one policy', async () => {
    const { rows: tableRows } = await ownerPool.query<{
      relrowsecurity: boolean;
      relforcerowsecurity: boolean;
    }>(`
      SELECT relrowsecurity, relforcerowsecurity
      FROM pg_class c
      JOIN pg_namespace n ON n.oid = c.relnamespace
      WHERE n.nspname = 'public' AND c.relname = 'user_oauth_accounts'
    `);
    expect(tableRows).toEqual([{ relrowsecurity: true, relforcerowsecurity: true }]);

    const { rows: policies } = await ownerPool.query<{ policyname: string }>(`
      SELECT policyname FROM pg_policies
      WHERE schemaname = 'public' AND tablename = 'user_oauth_accounts'
    `);
    expect(policies).toHaveLength(1);
  });

  it('allows admin mode to read and write user_oauth_accounts', async () => {
    const rows = await withContext(
      { accessMode: 'admin', reason: 'test:oauth-rls' },
      async (client) => {
        const res = await client.query<IdRow>('SELECT id FROM user_oauth_accounts WHERE id = $1', [
          oauthRowId,
        ]);
        return res.rows;
      },
    );

    expect(rows).toEqual([{ id: oauthRowId }]);
  });

  it('hides all rows and blocks writes in vendor mode', async () => {
    const rows = await withContext(
      { accessMode: 'vendor', vendorId: vendorA.id },
      async (client) =>
        (
          await client.query<IdRow>('SELECT id FROM user_oauth_accounts WHERE id = $1', [
            oauthRowId,
          ])
        ).rows,
    );
    expect(rows).toHaveLength(0);

    await expect(
      withContext({ accessMode: 'vendor', vendorId: vendorA.id }, (client) =>
        client.query(
          `INSERT INTO user_oauth_accounts (user_id, provider, provider_account_id, provider_email)
           VALUES ($1, 'GOOGLE', $2, $3)`,
          [userA.id, `smuggled-${randomUUID()}`, userA.email],
        ),
      ),
    ).rejects.toThrow(/row-level security/iu);
  });

  it('hides all rows and blocks writes in public mode', async () => {
    const rows = await withContext(
      { accessMode: 'public' },
      async (client) =>
        (
          await client.query<IdRow>('SELECT id FROM user_oauth_accounts WHERE id = $1', [
            oauthRowId,
          ])
        ).rows,
    );
    expect(rows).toHaveLength(0);

    await expect(
      withContext({ accessMode: 'public' }, (client) =>
        client.query(
          `INSERT INTO user_oauth_accounts (user_id, provider, provider_account_id, provider_email)
           VALUES ($1, 'GOOGLE', $2, $3)`,
          [userA.id, `public-${randomUUID()}`, userA.email],
        ),
      ),
    ).rejects.toThrow(/row-level security/iu);
  });

  it('fails closed when no access mode is set', async () => {
    const rows = await withoutContext(
      async (client) =>
        (
          await client.query<IdRow>('SELECT id FROM user_oauth_accounts WHERE id = $1', [
            oauthRowId,
          ])
        ).rows,
    );
    expect(rows).toHaveLength(0);
  });
});
