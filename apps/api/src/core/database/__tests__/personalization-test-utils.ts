import { createHash, randomUUID } from 'node:crypto';

import type { PoolClient, QueryResultRow } from 'pg';

export type TestMode = 'admin' | 'public' | 'customer' | 'vendor' | 'visitor' | 'unset';

export interface PersonalizationIds {
  userA: string;
  userB: string;
  vendor: string;
  region: string;
  province: string;
  category: string;
  productA: string;
  productB: string;
  sessionA: string;
  sessionB: string;
  sessionExpired: string;
  sessionRevoked: string;
}

export function newIds(): PersonalizationIds {
  return {
    userA: randomUUID(),
    userB: randomUUID(),
    vendor: randomUUID(),
    region: randomUUID(),
    province: randomUUID(),
    category: randomUUID(),
    productA: randomUUID(),
    productB: randomUUID(),
    sessionA: randomUUID(),
    sessionB: randomUUID(),
    sessionExpired: randomUUID(),
    sessionRevoked: randomUUID(),
  };
}

export function sha256Hex(label: string): string {
  return createHash('sha256').update(label).digest('hex');
}

/** Mirrors TransactionManager: every setting is transaction-local. */
export async function setContext(
  client: PoolClient,
  mode: TestMode,
  subjectId = '',
): Promise<void> {
  await client.query(
    `SELECT set_config('app.access_mode', $1, true),
            set_config('app.vendor_id', $2, true),
            set_config('app.user_id', $3, true),
            set_config('app.visitor_id', $4, true)`,
    [
      mode === 'unset' ? '' : mode,
      mode === 'vendor' ? subjectId : '',
      mode === 'customer' ? subjectId : '',
      mode === 'visitor' ? subjectId : '',
    ],
  );
}

export type Attempt<T> =
  { ok: true; rows: T[] } | { ok: false; code: string | undefined; message: string };

/**
 * Runs one statement behind a savepoint so an expected failure does not abort
 * the surrounding fixture transaction.
 */
export async function attempt<T extends QueryResultRow = QueryResultRow>(
  client: PoolClient,
  text: string,
  values: unknown[] = [],
): Promise<Attempt<T>> {
  await client.query('SAVEPOINT attempt');
  try {
    const result = await client.query<T>(text, values);
    await client.query('RELEASE SAVEPOINT attempt');
    return { ok: true, rows: result.rows };
  } catch (error: unknown) {
    await client.query('ROLLBACK TO SAVEPOINT attempt');
    if (error instanceof Error) {
      const code = 'code' in error && typeof error.code === 'string' ? error.code : undefined;
      return { ok: false, code, message: error.message };
    }
    throw error;
  }
}

/** Seeds the minimum graph. The caller must already be in admin mode. */
export async function seedPersonalization(
  client: PoolClient,
  ids: PersonalizationIds,
): Promise<void> {
  await client.query(
    `INSERT INTO users (id, email, password_hash, full_name, role) VALUES
     ($1, $1::uuid::text || '@example.test', 'test-only', 'User A', 'CUSTOMER'),
     ($2, $2::uuid::text || '@example.test', 'test-only', 'User B', 'CUSTOMER')`,
    [ids.userA, ids.userB],
  );
  await client.query(`INSERT INTO vendors (id, name, slug) VALUES ($1, 'Vendor', $1::uuid::text)`, [
    ids.vendor,
  ]);
  await client.query(
    `INSERT INTO regions (id, code, slug, name) VALUES ($1, $1::uuid::text, $1::uuid::text, 'Region')`,
    [ids.region],
  );
  await client.query(
    `INSERT INTO provinces (id, code, name, region_id) VALUES ($1, $1::uuid::text, 'Province', $2)`,
    [ids.province, ids.region],
  );
  await client.query(
    `INSERT INTO categories (id, name, slug) VALUES ($1, 'Category', $1::uuid::text)`,
    [ids.category],
  );
  await client.query(
    `INSERT INTO products (id, vendor_id, category_id, origin_province_id, name, slug) VALUES
     ($1, $3, $4, $5, 'Product A', $1::uuid::text),
     ($2, $3, $4, $5, 'Product B', $2::uuid::text)`,
    [ids.productA, ids.productB, ids.vendor, ids.category, ids.province],
  );
  await client.query(
    `INSERT INTO browsing_sessions (id, token_hash, expires_at, created_at, revoked_at) VALUES
     ($1, $5, now() + interval '30 days', now(), NULL),
     ($2, $6, now() + interval '30 days', now(), NULL),
     ($3, $7, now() - interval '10 days', now() - interval '40 days', NULL),
     ($4, $8, now() + interval '1 day', now(), now())`,
    [
      ids.sessionA,
      ids.sessionB,
      ids.sessionExpired,
      ids.sessionRevoked,
      sha256Hex(`a-${ids.sessionA}`),
      sha256Hex(`b-${ids.sessionB}`),
      sha256Hex(`e-${ids.sessionExpired}`),
      sha256Hex(`r-${ids.sessionRevoked}`),
    ],
  );
}
