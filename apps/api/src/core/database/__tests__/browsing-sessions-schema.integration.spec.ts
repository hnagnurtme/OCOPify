import { Pool, type PoolClient } from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { getEnv } from '@/config/index.js';

import {
  attempt,
  newIds,
  seedPersonalization,
  setContext,
  sha256Hex,
  type PersonalizationIds,
} from './personalization-test-utils.js';

let pool: Pool;
let ids: PersonalizationIds;

// Seeds and rolls back on the runtime connection; nothing is committed.
async function inFixture(fn: (client: PoolClient) => Promise<void>) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await setContext(client, 'admin');
    await seedPersonalization(client, ids);
    await fn(client);
  } finally {
    try {
      await client.query('ROLLBACK');
    } finally {
      client.release();
    }
  }
}

const insertSession = (client: PoolClient, hash: string, expires: string, created = 'now()') =>
  attempt(
    client,
    `INSERT INTO browsing_sessions (token_hash, created_at, expires_at)
     VALUES ($1, ${created}, ${expires}) RETURNING id`,
    [hash],
  );

beforeAll(async () => {
  ids = newIds();
  pool = new Pool({ connectionString: getEnv().DATABASE_URL, max: 1 });
  const result = await pool.query(`SELECT current_user, rolsuper, rolbypassrls
    FROM pg_roles WHERE rolname = current_user`);
  expect(result.rows).toEqual([
    { current_user: 'boilerplate_app', rolsuper: false, rolbypassrls: false },
  ]);
});

afterAll(async () => {
  await pool.end();
});

describe('Phase 2D schema: browsing_sessions structure and privileges', () => {
  it('has forced RLS, is owned by boilerplate_owner and has exactly one policy', async () => {
    const result = await pool.query(
      `SELECT c.relrowsecurity, c.relforcerowsecurity,
              pg_get_userbyid(c.relowner) AS owner,
              (SELECT count(*)::int FROM pg_policy p WHERE p.polrelid = c.oid) AS policies
       FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
       WHERE n.nspname = 'public' AND c.relname = 'browsing_sessions'`,
    );
    expect(result.rows).toEqual([
      { relrowsecurity: true, relforcerowsecurity: true, owner: 'boilerplate_owner', policies: 1 },
    ]);
  });

  it('keeps required indexes and withholds DELETE from the runtime role', async () => {
    const indexes = await pool.query<{ indexname: string }>(
      `SELECT indexname FROM pg_indexes
       WHERE schemaname = 'public' AND tablename = 'browsing_sessions'`,
    );
    expect(indexes.rows.map((row) => row.indexname)).toEqual(
      expect.arrayContaining([
        'uq_browsing_sessions_token_hash',
        'idx_browsing_sessions_expires_at',
        'idx_browsing_sessions_revoked_at',
      ]),
    );

    const privileges = await pool.query<{ can_update: boolean; can_delete: boolean }>(
      `SELECT has_table_privilege('boilerplate_app', 'public.browsing_sessions', 'UPDATE') AS can_update,
              has_table_privilege('boilerplate_app', 'public.browsing_sessions', 'DELETE') AS can_delete`,
    );
    expect(privileges.rows).toEqual([{ can_update: true, can_delete: false }]);
  });
});

describe('Phase 2D schema: browsing_sessions constraints', () => {
  it('rejects a token hash that is not 64 lowercase hex characters', async () => {
    await inFixture(async (client) => {
      for (const bad of ['short', 'A'.repeat(64), 'g'.repeat(64), 'a'.repeat(63)]) {
        const result = await insertSession(client, bad, "now() + interval '1 day'");
        expect(result).toMatchObject({ ok: false, code: '23514' });
      }
    });
  });

  it('rejects expiry that is not after creation', async () => {
    await inFixture(async (client) => {
      const result = await insertSession(client, sha256Hex('x1'), 'now()');
      expect(result).toMatchObject({ ok: false, code: '23514' });
    });
  });

  it('enforces the absolute 30-day TTL', async () => {
    await inFixture(async (client) => {
      const over = await insertSession(client, sha256Hex('ttl-over'), "now() + interval '31 days'");
      expect(over).toMatchObject({ ok: false, code: '23514' });

      const exact = await insertSession(client, sha256Hex('ttl-ok'), "now() + interval '30 days'");
      expect(exact.ok).toBe(true);
    });
  });

  it('rejects revocation before creation', async () => {
    await inFixture(async (client) => {
      const result = await attempt(
        client,
        `UPDATE browsing_sessions SET revoked_at = created_at - interval '1 second' WHERE id = $1`,
        [ids.sessionA],
      );
      expect(result).toMatchObject({ ok: false, code: '23514' });
    });
  });

  it('rejects a duplicate token hash', async () => {
    await inFixture(async (client) => {
      const hash = sha256Hex('dup');
      expect((await insertSession(client, hash, "now() + interval '1 day'")).ok).toBe(true);
      const duplicate = await insertSession(client, hash, "now() + interval '1 day'");
      expect(duplicate).toMatchObject({ ok: false, code: '23505' });
    });
  });

  it('refreshes updated_at on UPDATE through the trigger', async () => {
    await inFixture(async (client) => {
      const result = await attempt<{ bumped: boolean }>(
        client,
        `UPDATE browsing_sessions SET revoked_at = now() WHERE id = $1
         RETURNING updated_at > created_at AS bumped`,
        [ids.sessionA],
      );
      expect(result).toMatchObject({ ok: true, rows: [{ bumped: true }] });
    });
  });
});

describe('Phase 2D schema: browsing_sessions RLS', () => {
  it('lets admin read and write sessions', async () => {
    await inFixture(async (client) => {
      const read = await attempt<{ count: number }>(
        client,
        `SELECT count(*)::int AS count FROM browsing_sessions WHERE id = ANY($1::uuid[])`,
        [[ids.sessionA, ids.sessionB]],
      );
      expect(read).toMatchObject({ ok: true, rows: [{ count: 2 }] });

      const write = await insertSession(client, sha256Hex('admin'), "now() + interval '1 day'");
      expect(write.ok).toBe(true);
    });
  });

  it.each(['public', 'customer', 'vendor', 'visitor', 'unset'] as const)(
    '%s mode cannot read, insert or revoke sessions',
    async (mode) => {
      await inFixture(async (client) => {
        // The visitor's own session id must not make its own row readable either.
        await setContext(
          client,
          mode,
          mode === 'visitor' ? ids.sessionA : mode === 'vendor' ? ids.vendor : ids.userA,
        );

        const read = await attempt<{ count: number }>(
          client,
          `SELECT count(*)::int AS count FROM browsing_sessions WHERE id = ANY($1::uuid[])`,
          [[ids.sessionA, ids.sessionB]],
        );
        expect(read).toMatchObject({ ok: true, rows: [{ count: 0 }] });

        const insert = await insertSession(
          client,
          sha256Hex(`x-${mode}`),
          "now() + interval '1 day'",
        );
        expect(insert).toMatchObject({ ok: false, code: '42501' });

        const revoke = await attempt(
          client,
          `UPDATE browsing_sessions SET revoked_at = now() WHERE id = $1 RETURNING id`,
          [ids.sessionA],
        );
        expect(revoke).toMatchObject({ ok: true, rows: [] });
      });
    },
  );

  it('does not let any runtime mode hard delete a session', async () => {
    await inFixture(async (client) => {
      const result = await attempt(client, `DELETE FROM browsing_sessions WHERE id = $1`, [
        ids.sessionA,
      ]);
      expect(result).toMatchObject({ ok: false, code: '42501' });
    });
  });
});
