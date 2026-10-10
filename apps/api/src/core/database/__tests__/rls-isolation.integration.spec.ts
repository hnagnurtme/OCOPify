import { randomUUID } from 'node:crypto';

import { Pool, type PoolClient } from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { getEnv } from '@/config/index.js';
import {
  ACCESS_MODE_SETTING,
  VENDOR_SETTING,
  type AccessContext,
} from '@/core/database/request-context.js';

/**
 * These tests connect as the runtime role, never as the owner.
 *
 * Running them as the owner would make every assertion pass while proving
 * nothing: the owner is not subject to the policies (docs/rules/08-testing.md
 * C2). The first test below exists to make that mistake impossible to miss.
 */
const env = getEnv();

interface IdRow {
  id: string;
}

let appPool: Pool;
let ownerPool: Pool;

const vendorA = { id: randomUUID(), slug: `rls-a-${randomUUID()}` };
const vendorB = { id: randomUUID(), slug: `rls-b-${randomUUID()}` };
const userA = { id: randomUUID(), email: `a-${randomUUID()}@example.test` };
const userB = { id: randomUUID(), email: `b-${randomUUID()}@example.test` };

/** Runs `fn` in a rolled-back transaction carrying an explicit access context. */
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
    // Always roll back: a test must not leave rows behind for the next one.
    await client.query('ROLLBACK');
    client.release();
  }
}

/** The failure mode this whole design exists to prevent: no context at all. */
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
    `INSERT INTO vendors (id, name, slug, is_active) VALUES ($1, 'RLS A', $2, true), ($3, 'RLS B', $4, true)`,
    [vendorA.id, vendorA.slug, vendorB.id, vendorB.slug],
  );
  await ownerPool.query(
    `INSERT INTO users (id, email, password_hash, full_name, role, vendor_id)
     VALUES ($1, $2, 'x', 'A Admin', 'VENDOR_ADMIN', $3), ($4, $5, 'x', 'B Admin', 'VENDOR_ADMIN', $6)`,
    [userA.id, userA.email, vendorA.id, userB.id, userB.email, vendorB.id],
  );
});

afterAll(async () => {
  await ownerPool.query('DELETE FROM users WHERE id = ANY($1)', [[userA.id, userB.id]]);
  await ownerPool.query('DELETE FROM vendors WHERE id = ANY($1)', [[vendorA.id, vendorB.id]]);
  await Promise.all([appPool.end(), ownerPool.end()]);
});

describe('database roles', () => {
  it('uses the unprivileged application role', async () => {
    const { rows } = await appPool.query<{
      role_name: string;
      is_superuser: boolean;
      can_bypass_rls: boolean;
      can_create_roles: boolean;
      can_create_databases: boolean;
      is_owner_member: boolean;
      owns_public_tables: boolean;
    }>(`
    SELECT
      current_user AS role_name,
      r.rolsuper AS is_superuser,
      r.rolbypassrls AS can_bypass_rls,
      r.rolcreaterole AS can_create_roles,
      r.rolcreatedb AS can_create_databases,
      pg_has_role(
        current_user,
        'boilerplate_owner',
        'MEMBER'
      ) AS is_owner_member,
      EXISTS (
        SELECT 1
        FROM pg_class c
        JOIN pg_namespace n ON n.oid = c.relnamespace
        WHERE n.nspname = 'public'
          AND c.relkind IN ('r', 'p')
          AND c.relowner = r.oid
      ) AS owns_public_tables
    FROM pg_roles r
    WHERE r.rolname = current_user
  `);

    expect(rows).toEqual([
      {
        role_name: 'boilerplate_app',
        is_superuser: false,
        can_bypass_rls: false,
        can_create_roles: false,
        can_create_databases: false,
        is_owner_member: false,
        owns_public_tables: false,
      },
    ]);
  });
});

it('does not grant hard-delete access on vendors', async () => {
  const { rows } = await appPool.query<{
    can_delete: boolean;
  }>(`
    SELECT has_table_privilege(
      current_user,
      'public.vendors',
      'DELETE'
    ) AS can_delete
  `);

  expect(rows[0]?.can_delete).toBe(false);
});

it('rejects deleting vendors even outside a read-only transaction', async () => {
  await expect(
    withContext({ accessMode: 'public' }, (client) =>
      client.query('DELETE FROM vendors WHERE id = $1', [vendorA.id]),
    ),
  ).rejects.toMatchObject({
    code: '42501',
  });
});

describe('vendor isolation', () => {
  it('a vendor cannot read another vendor users', async () => {
    const rows = await withContext(
      { accessMode: 'vendor', vendorId: vendorA.id },
      async (client) =>
        (
          await client.query<IdRow>('SELECT id FROM users WHERE id = ANY($1)', [
            [userA.id, userB.id],
          ])
        ).rows,
    );

    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ id: userA.id });
  });

  it('a vendor cannot update another vendor users', async () => {
    const rowCount = await withContext(
      { accessMode: 'vendor', vendorId: vendorA.id },
      async (client) =>
        (
          await client.query('UPDATE users SET full_name = $1 WHERE id = $2', [
            'hijacked',
            userB.id,
          ])
        ).rowCount,
    );

    // Not an error — the row is simply invisible, so there is nothing to update.
    expect(rowCount).toBe(0);
  });

  it('a vendor cannot insert a row belonging to another vendor', async () => {
    await expect(
      withContext({ accessMode: 'vendor', vendorId: vendorA.id }, async (client) =>
        client.query(
          `INSERT INTO users (email, password_hash, full_name, role, vendor_id)
           VALUES ($1, 'x', 'Smuggled', 'VENDOR_STAFF', $2)`,
          [`smuggled-${randomUUID()}@example.test`, vendorB.id],
        ),
      ),
    ).rejects.toThrow(/row-level security/iu);
  });
});

describe('public access mode', () => {
  it('reads active vendors', async () => {
    const rows = await withContext(
      { accessMode: 'public' },
      async (client) =>
        (await client.query<IdRow>('SELECT id FROM vendors WHERE id = $1', [vendorA.id])).rows,
    );

    expect(rows).toHaveLength(1);
  });

  it('is read-only: a write is rejected rather than silently dropped', async () => {
    await expect(
      withContext({ accessMode: 'public' }, async (client) =>
        client.query(`INSERT INTO vendors (name, slug) VALUES ('Rogue', $1)`, [
          `rogue-${randomUUID()}`,
        ]),
      ),
    ).rejects.toThrow(/row-level security/iu);
  });

  it('cannot see the users table at all', async () => {
    const rows = await withContext(
      { accessMode: 'public' },
      async (client) =>
        (
          await client.query<IdRow>('SELECT id FROM users WHERE id = ANY($1)', [
            [userA.id, userB.id],
          ])
        ).rows,
    );

    expect(rows).toHaveLength(0);
  });
});

describe('fail-closed', () => {
  it('returns no rows when no access mode was declared', async () => {
    const rows = await withoutContext(
      async (client) =>
        (
          await client.query<IdRow>('SELECT id FROM users WHERE id = ANY($1)', [
            [userA.id, userB.id],
          ])
        ).rows,
    );

    // Zero rows, not an error: the query is legal, it just matches nothing.
    // This is what makes a forgotten context a visible bug in a test rather
    // than an invisible leak in production.
    expect(rows).toHaveLength(0);
  });

  it('returns no rows for an unknown access mode', async () => {
    const rows = await withContext(
      { accessMode: 'nonsense' } as unknown as AccessContext,
      async (client) => (await client.query<IdRow>('SELECT id FROM vendors')).rows,
    );

    expect(rows).toHaveLength(0);
  });
});

describe('coverage', () => {
  /**
   * The scan from docs/02-backend-core-va-drizzle-rls.md 2.6. People forget;
   * this is the backstop that notices. It runs here rather than as a shell step
   * in CI so it also fails on a developer's machine, before the push.
   */
  it('every table with a vendor_id has RLS enabled and forced', async () => {
    const { rows } = await ownerPool.query<{ relname: string }>(`
      SELECT c.relname
      FROM pg_class c
      JOIN pg_namespace n ON n.oid = c.relnamespace
      JOIN pg_attribute a ON a.attrelid = c.oid
      WHERE n.nspname = 'public'
        AND c.relkind = 'r'
        AND a.attname = 'vendor_id'
        AND a.attnum > 0
        AND NOT a.attisdropped
        AND (NOT c.relrowsecurity OR NOT c.relforcerowsecurity)
    `);

    expect(rows.map((row) => row.relname)).toEqual([]);
  });

  it('no table carries more than one policy', async () => {
    // Postgres ORs PERMISSIVE policies together, so a second policy widens
    // access rather than narrowing it — the leak recorded in ADR 0003.
    const { rows } = await ownerPool.query<{ tablename: string; count: string }>(`
      SELECT tablename, count(*)::text AS count
      FROM pg_policies
      WHERE schemaname = 'public'
      GROUP BY tablename
      HAVING count(*) > 1
    `);

    expect(rows).toEqual([]);
  });
});
