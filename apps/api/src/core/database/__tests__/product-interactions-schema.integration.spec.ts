import { randomUUID } from 'node:crypto';

import { Pool, type PoolClient } from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { getEnv } from '@/config/index.js';

import {
  attempt,
  newIds,
  seedPersonalization,
  setContext,
  type PersonalizationIds,
} from './personalization-test-utils.js';

let pool: Pool;
let ids: PersonalizationIds;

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

interface InteractionInput {
  userId?: string | null;
  sessionId?: string | null;
  productId?: string;
  clientEventId?: string;
  eventType?: string;
  source?: string;
  occurredAt?: string | null;
  receivedAt?: string | null;
}

function insertInteraction(client: PoolClient, input: InteractionInput = {}) {
  return attempt<{ id: string }>(
    client,
    `INSERT INTO product_interactions
       (client_event_id, user_id, browsing_session_id, product_id, event_type, source,
        occurred_at, received_at)
     VALUES ($1, $2, $3, $4, $5, $6,
             COALESCE($7::timestamptz, now()), COALESCE($8::timestamptz, now()))
     RETURNING id`,
    [
      input.clientEventId ?? randomUUID(),
      input.userId ?? null,
      input.sessionId ?? null,
      input.productId ?? ids.productA,
      input.eventType ?? 'PRODUCT_VIEW',
      input.source ?? 'HOME_RECOMMENDATIONS',
      input.occurredAt ?? null,
      input.receivedAt ?? null,
    ],
  );
}

const daysAgo = (days: number) => new Date(Date.now() - days * 86_400_000).toISOString();

beforeAll(async () => {
  ids = newIds();
  pool = new Pool({ connectionString: getEnv().DATABASE_URL, max: 2 });
  const result = await pool.query(`SELECT current_user, rolsuper, rolbypassrls
    FROM pg_roles WHERE rolname = current_user`);
  expect(result.rows).toEqual([
    { current_user: 'boilerplate_app', rolsuper: false, rolbypassrls: false },
  ]);
});

afterAll(async () => {
  await pool.end();
});

describe('Phase 2D schema: product_interactions structure and privileges', () => {
  it('has forced RLS, is owned by boilerplate_owner and has exactly one policy', async () => {
    const result = await pool.query(
      `SELECT c.relrowsecurity, c.relforcerowsecurity,
              pg_get_userbyid(c.relowner) AS owner,
              (SELECT count(*)::int FROM pg_policy p WHERE p.polrelid = c.oid) AS policies
       FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
       WHERE n.nspname = 'public' AND c.relname = 'product_interactions'`,
    );
    expect(result.rows).toEqual([
      { relrowsecurity: true, relforcerowsecurity: true, owner: 'boilerplate_owner', policies: 1 },
    ]);
  });

  it('is append-only for the runtime role and has the planned indexes', async () => {
    const privileges = await pool.query<{
      can_insert: boolean;
      can_select: boolean;
      can_update: boolean;
      can_delete: boolean;
    }>(
      `SELECT has_table_privilege('boilerplate_app', 'public.product_interactions', 'INSERT') AS can_insert,
              has_table_privilege('boilerplate_app', 'public.product_interactions', 'SELECT') AS can_select,
              has_table_privilege('boilerplate_app', 'public.product_interactions', 'UPDATE') AS can_update,
              has_table_privilege('boilerplate_app', 'public.product_interactions', 'DELETE') AS can_delete`,
    );
    expect(privileges.rows).toEqual([
      { can_insert: true, can_select: true, can_update: false, can_delete: false },
    ]);

    const indexes = await pool.query<{ indexname: string }>(
      `SELECT indexname FROM pg_indexes
       WHERE schemaname = 'public' AND tablename = 'product_interactions'`,
    );
    expect(indexes.rows.map((row) => row.indexname)).toEqual(
      expect.arrayContaining([
        'uq_product_interactions_user_event',
        'uq_product_interactions_session_event',
        'idx_product_interactions_user_occurred',
        'idx_product_interactions_session_occurred',
        'idx_product_interactions_product_occurred',
        'idx_product_interactions_received_at',
      ]),
    );
  });
});

describe('Phase 2D schema: product_interactions constraints (admin mode)', () => {
  it('requires exactly one subject: user XOR session', async () => {
    await inFixture(async (client) => {
      expect(await insertInteraction(client, {})).toMatchObject({ ok: false, code: '23514' });
      expect(
        await insertInteraction(client, { userId: ids.userA, sessionId: ids.sessionA }),
      ).toMatchObject({ ok: false, code: '23514' });
      expect((await insertInteraction(client, { userId: ids.userA })).ok).toBe(true);
      expect((await insertInteraction(client, { sessionId: ids.sessionA })).ok).toBe(true);
    });
  });

  it('whitelists event types and sources', async () => {
    await inFixture(async (client) => {
      expect(
        await insertInteraction(client, { userId: ids.userA, eventType: 'PRODUCT_PURCHASE' }),
      ).toMatchObject({ ok: false, code: '23514' });
      expect(
        await insertInteraction(client, { userId: ids.userA, source: 'SOMEWHERE_ELSE' }),
      ).toMatchObject({ ok: false, code: '23514' });
      expect(
        (
          await insertInteraction(client, {
            userId: ids.userA,
            eventType: 'PRODUCT_CLICK',
            source: 'PRODUCT_DETAIL',
          })
        ).ok,
      ).toBe(true);
    });
  });

  it('bounds client time to 7 days back and 5 minutes ahead of server time', async () => {
    await inFixture(async (client) => {
      const tooOld = await insertInteraction(client, {
        userId: ids.userA,
        occurredAt: daysAgo(8),
      });
      expect(tooOld).toMatchObject({ ok: false, code: '23514' });

      const tooNew = await insertInteraction(client, {
        userId: ids.userA,
        occurredAt: new Date(Date.now() + 10 * 60_000).toISOString(),
      });
      expect(tooNew).toMatchObject({ ok: false, code: '23514' });

      const fine = await insertInteraction(client, { userId: ids.userA, occurredAt: daysAgo(6) });
      expect(fine.ok).toBe(true);
    });
  });

  it('rejects a duplicate client event id per subject but allows it across subjects', async () => {
    await inFixture(async (client) => {
      const clientEventId = randomUUID();

      expect((await insertInteraction(client, { userId: ids.userA, clientEventId })).ok).toBe(true);
      expect(await insertInteraction(client, { userId: ids.userA, clientEventId })).toMatchObject({
        ok: false,
        code: '23505',
      });
      // Same id for another user, and for a visitor session, is a different event.
      expect((await insertInteraction(client, { userId: ids.userB, clientEventId })).ok).toBe(true);
      expect((await insertInteraction(client, { sessionId: ids.sessionA, clientEventId })).ok).toBe(
        true,
      );
      expect(
        await insertInteraction(client, { sessionId: ids.sessionA, clientEventId }),
      ).toMatchObject({ ok: false, code: '23505' });
    });
  });

  it('rejects unknown users, sessions and products through real foreign keys', async () => {
    await inFixture(async (client) => {
      expect(await insertInteraction(client, { userId: randomUUID() })).toMatchObject({
        ok: false,
        code: '23503',
      });
      expect(await insertInteraction(client, { sessionId: randomUUID() })).toMatchObject({
        ok: false,
        code: '23503',
      });
      expect(
        await insertInteraction(client, { userId: ids.userA, productId: randomUUID() }),
      ).toMatchObject({ ok: false, code: '23503' });
    });
  });
});

describe('Phase 2D schema: product_interactions RLS', () => {
  it('lets a customer write and read only their own events', async () => {
    await inFixture(async (client) => {
      const a = randomUUID();
      const b = randomUUID();
      await insertInteraction(client, { userId: ids.userA, clientEventId: a });
      await insertInteraction(client, { userId: ids.userB, clientEventId: b });

      await setContext(client, 'customer', ids.userA);
      const seen = await attempt<{ client_event_id: string }>(
        client,
        `SELECT client_event_id FROM product_interactions WHERE client_event_id = ANY($1::uuid[])`,
        [[a, b]],
      );
      expect(seen).toMatchObject({ ok: true, rows: [{ client_event_id: a }] });

      expect((await insertInteraction(client, { userId: ids.userA })).ok).toBe(true);
    });
  });

  it('blocks a customer from forging another user or a session subject', async () => {
    await inFixture(async (client) => {
      await setContext(client, 'customer', ids.userA);
      expect(await insertInteraction(client, { userId: ids.userB })).toMatchObject({
        ok: false,
        code: '42501',
      });
      expect(await insertInteraction(client, { sessionId: ids.sessionA })).toMatchObject({
        ok: false,
        code: '42501',
      });
    });
  });

  it('lets a visitor write and read only through their own live session', async () => {
    await inFixture(async (client) => {
      const a = randomUUID();
      const b = randomUUID();
      await insertInteraction(client, { sessionId: ids.sessionA, clientEventId: a });
      await insertInteraction(client, { sessionId: ids.sessionB, clientEventId: b });

      await setContext(client, 'visitor', ids.sessionA);
      const seen = await attempt<{ client_event_id: string }>(
        client,
        `SELECT client_event_id FROM product_interactions WHERE client_event_id = ANY($1::uuid[])`,
        [[a, b]],
      );
      expect(seen).toMatchObject({ ok: true, rows: [{ client_event_id: a }] });

      expect((await insertInteraction(client, { sessionId: ids.sessionA })).ok).toBe(true);
      // Forged: another visitor's session id, or a user id.
      expect(await insertInteraction(client, { sessionId: ids.sessionB })).toMatchObject({
        ok: false,
        code: '42501',
      });
      expect(await insertInteraction(client, { userId: ids.userA })).toMatchObject({
        ok: false,
        code: '42501',
      });
    });
  });

  it('rejects writes for an expired or revoked session at the database', async () => {
    await inFixture(async (client) => {
      await setContext(client, 'visitor', ids.sessionExpired);
      expect(await insertInteraction(client, { sessionId: ids.sessionExpired })).toMatchObject({
        ok: false,
        code: '42501',
      });

      await setContext(client, 'visitor', ids.sessionRevoked);
      expect(await insertInteraction(client, { sessionId: ids.sessionRevoked })).toMatchObject({
        ok: false,
        code: '42501',
      });
    });
  });

  it('hides history of a session that has since been revoked', async () => {
    await inFixture(async (client) => {
      const eventId = randomUUID();
      await insertInteraction(client, { sessionId: ids.sessionA, clientEventId: eventId });
      await client.query(`UPDATE browsing_sessions SET revoked_at = now() WHERE id = $1`, [
        ids.sessionA,
      ]);

      await setContext(client, 'visitor', ids.sessionA);
      const seen = await attempt(
        client,
        `SELECT 1 FROM product_interactions WHERE client_event_id = $1`,
        [eventId],
      );
      expect(seen).toMatchObject({ ok: true, rows: [] });
    });
  });

  it.each(['public', 'vendor', 'unset'] as const)(
    '%s mode sees nothing and cannot write',
    async (mode) => {
      await inFixture(async (client) => {
        const eventId = randomUUID();
        await insertInteraction(client, { userId: ids.userA, clientEventId: eventId });

        await setContext(client, mode, mode === 'vendor' ? ids.vendor : '');
        const seen = await attempt(
          client,
          `SELECT 1 FROM product_interactions WHERE client_event_id = $1`,
          [eventId],
        );
        expect(seen).toMatchObject({ ok: true, rows: [] });
        expect(await insertInteraction(client, { userId: ids.userA })).toMatchObject({
          ok: false,
          code: '42501',
        });
      });
    },
  );

  it.each(['customer', 'visitor', 'admin'] as const)(
    '%s mode cannot UPDATE or DELETE events',
    async (mode) => {
      await inFixture(async (client) => {
        const eventId = randomUUID();
        await insertInteraction(client, { userId: ids.userA, clientEventId: eventId });

        await setContext(client, mode, mode === 'visitor' ? ids.sessionA : ids.userA);
        expect(
          await attempt(
            client,
            `UPDATE product_interactions SET source = 'HOME_FEATURED' WHERE client_event_id = $1`,
            [eventId],
          ),
        ).toMatchObject({ ok: false, code: '42501' });
        expect(
          await attempt(client, `DELETE FROM product_interactions WHERE client_event_id = $1`, [
            eventId,
          ]),
        ).toMatchObject({ ok: false, code: '42501' });
      });
    },
  );
});

describe('Phase 2D schema: purge_browsing_data', () => {
  it.each(['public', 'customer', 'vendor', 'visitor', 'unset'] as const)(
    'refuses to run in %s mode',
    async (mode) => {
      await inFixture(async (client) => {
        await setContext(client, mode, mode === 'vendor' ? ids.vendor : ids.userA);
        const result = await attempt(client, `SELECT * FROM public.purge_browsing_data(100)`);
        expect(result).toMatchObject({ ok: false, code: '42501' });
      });
    },
  );

  it('rejects an out-of-range batch size', async () => {
    await inFixture(async (client) => {
      for (const size of [0, -1, 10_001]) {
        expect(
          await attempt(client, `SELECT * FROM public.purge_browsing_data($1)`, [size]),
        ).toMatchObject({ ok: false, code: '22023' });
      }
    });
  });

  it('removes old events and unreferenced dead sessions but keeps live data', async () => {
    await inFixture(async (client) => {
      const old = await insertInteraction(client, {
        userId: ids.userA,
        occurredAt: daysAgo(100),
        receivedAt: daysAgo(100),
      });
      const fresh = await insertInteraction(client, { userId: ids.userA });
      // sessionExpired is still referenced by a fresh event, so it must survive.
      const referenced = await insertInteraction(client, { sessionId: ids.sessionExpired });
      if (!old.ok || !fresh.ok || !referenced.ok) throw new Error('fixture insert failed');

      const purge = await attempt<{ deleted_interactions: number; deleted_sessions: number }>(
        client,
        `SELECT * FROM public.purge_browsing_data(10000)`,
      );
      if (!purge.ok) throw new Error(purge.message);
      expect(purge.rows[0]?.deleted_interactions).toBeGreaterThanOrEqual(1);
      expect(purge.rows[0]?.deleted_sessions).toBeGreaterThanOrEqual(1);

      const events = await client.query<{ id: string }>(
        `SELECT id FROM product_interactions WHERE id = ANY($1::uuid[])`,
        [[old.rows[0]?.id, fresh.rows[0]?.id, referenced.rows[0]?.id]],
      );
      const remaining = events.rows.map((row) => row.id);
      expect(remaining).not.toContain(old.rows[0]?.id);
      expect(remaining).toEqual(
        expect.arrayContaining([fresh.rows[0]?.id, referenced.rows[0]?.id]),
      );

      const sessions = await client.query<{ id: string }>(
        `SELECT id FROM browsing_sessions WHERE id = ANY($1::uuid[])`,
        [[ids.sessionA, ids.sessionB, ids.sessionExpired, ids.sessionRevoked]],
      );
      const kept = sessions.rows.map((row) => row.id);
      expect(kept).toEqual(
        expect.arrayContaining([ids.sessionA, ids.sessionB, ids.sessionExpired]),
      );
      expect(kept).not.toContain(ids.sessionRevoked);
    });
  });

  it('returns zeros instead of competing when another purge holds the lock', async () => {
    await inFixture(async (clientA) => {
      await clientA.query(
        `SELECT pg_advisory_xact_lock(hashtextextended('purge_browsing_data', 0))`,
      );

      const clientB = await pool.connect();
      try {
        await clientB.query('BEGIN');
        await setContext(clientB, 'admin');

        const result = await attempt<{ deleted_interactions: string; deleted_sessions: string }>(
          clientB,
          `SELECT * FROM public.purge_browsing_data(10)`,
        );

        expect(result.ok).toBe(true);
        if (result.ok) {
          expect(Number(result.rows[0]?.deleted_interactions)).toBe(0);
          expect(Number(result.rows[0]?.deleted_sessions)).toBe(0);
        }
      } finally {
        try {
          await clientB.query('ROLLBACK');
        } finally {
          clientB.release();
        }
      }
    });
  });
});
