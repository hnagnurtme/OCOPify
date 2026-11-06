import { randomUUID } from 'node:crypto';

import { Pool, type PoolClient } from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { getEnv } from '@/config/index.js';
import { ACCESS_MODE_SETTING } from '@/core/database/request-context.js';

/**
 * `users.platform_desk` (migration 0037, DR-0043). Asserted as `boilerplate_app`
 * in admin mode, the only mode that may write `users` (docs/rules/08-testing.md
 * C2). Each test runs in a transaction that is rolled back.
 */
const env = getEnv();
const CHECK_VIOLATION = '23514';

let appPool: Pool;

async function asAdmin<T>(fn: (client: PoolClient) => Promise<T>): Promise<T> {
  const client = await appPool.connect();
  try {
    await client.query('BEGIN');
    await client.query('SELECT set_config($1, $2, true)', [ACCESS_MODE_SETTING, 'admin']);
    return await fn(client);
  } finally {
    await client.query('ROLLBACK');
    client.release();
  }
}

async function insertUser(
  client: PoolClient,
  role: string,
  platformDesk: string | null,
): Promise<string> {
  await client.query('SAVEPOINT attempt');
  try {
    await client.query(
      `INSERT INTO users (email, password_hash, full_name, role, platform_desk)
       VALUES ($1, 'x', 'Desk test', $2, $3)`,
      [`desk-${randomUUID()}@example.test`, role, platformDesk],
    );
    return 'NO_ERROR';
  } catch (error) {
    await client.query('ROLLBACK TO SAVEPOINT attempt');
    return (error as { code?: string }).code ?? 'NO_CODE';
  }
}

describe('users.platform_desk (0037)', () => {
  beforeAll(() => {
    appPool = new Pool({ connectionString: env.DATABASE_URL });
  });

  afterAll(async () => {
    await appPool.end();
  });

  it('accepts each desk on a PLATFORM_ADMIN, and NULL for the full admin', async () => {
    await asAdmin(async (client) => {
      for (const desk of ['COMPLIANCE', 'FINANCE', 'DISPUTE', null]) {
        expect(await insertUser(client, 'PLATFORM_ADMIN', desk)).toBe('NO_ERROR');
      }
    });
  });

  it('refuses an unknown desk', async () => {
    await asAdmin(async (client) => {
      expect(await insertUser(client, 'PLATFORM_ADMIN', 'MARKETING')).toBe(CHECK_VIOLATION);
    });
  });

  it('refuses a desk on an account that is not PLATFORM_ADMIN', async () => {
    await asAdmin(async (client) => {
      expect(await insertUser(client, 'CUSTOMER', 'FINANCE')).toBe(CHECK_VIOLATION);
    });
  });
});
