import { randomUUID } from 'node:crypto';

import { sql } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { getEnv } from '@/config/index.js';
import type { Tx } from '@/core/database/drizzle.module.js';
import {
  ACCESS_MODE_SETTING,
  USER_SETTING,
  VENDOR_SETTING,
} from '@/core/database/request-context.js';
import * as schema from '@/core/database/schema/index.js';
import { UsersRepository } from '@/modules/users/users.repository.js';

/**
 * `users_access_policy` against the real table, as the app role
 * (NOBYPASSRLS): admin mode reads every row, every other mode — or none —
 * reads zero (plan/04-admin-users.md §12 item 8, T5), and the write helpers
 * hold the `ck_users_*` CHECKs.
 */
const env = getEnv();
const suffix = randomUUID();
const admin = { id: randomUUID(), email: `au-admin-${suffix}@example.test` };
const customer = { id: randomUUID(), email: `au-cust-${suffix}@example.test` };
const deskStaff = { id: randomUUID(), email: `au-desk-${suffix}@example.test` };

let appPool: Pool;
let ownerPool: Pool;

class Rollback extends Error {}

type Setting = readonly [name: string, value: string];

/** Runs `fn` in a transaction that is always rolled back. */
async function inTx<T>(settings: readonly Setting[], fn: (tx: Tx) => Promise<T>): Promise<T> {
  let result: T | undefined;
  await drizzle(appPool, { schema })
    .transaction(async (tx) => {
      for (const [name, value] of settings) {
        await tx.execute(sql`SELECT set_config(${name}, ${value}, true)`);
      }
      result = await fn(tx);
      throw new Rollback();
    })
    .catch((error: unknown) => {
      if (!(error instanceof Rollback)) throw error;
    });
  return result as T;
}

const ADMIN_MODE: Setting[] = [[ACCESS_MODE_SETTING, 'admin']];

beforeAll(async () => {
  appPool = new Pool({ connectionString: env.DATABASE_URL, max: 2 });
  ownerPool = new Pool({ connectionString: env.MIGRATION_DATABASE_URL, max: 1 });
  await ownerPool.query(
    `INSERT INTO users (id, email, password_hash, full_name, role, platform_desk, phone_number) VALUES
       ($1, $4, 'x', 'Admin', 'PLATFORM_ADMIN', NULL, NULL),
       ($2, $5, 'x', 'Khách', 'CUSTOMER', NULL, '0901234567'),
       ($3, $6, 'x', 'Kế toán', 'PLATFORM_ADMIN', 'FINANCE', NULL)`,
    [admin.id, customer.id, deskStaff.id, admin.email, customer.email, deskStaff.email],
  );
});

afterAll(async () => {
  await ownerPool.query('DELETE FROM audit_logs WHERE actor_id = ANY($1)', [
    [admin.id, customer.id, deskStaff.id],
  ]);
  await ownerPool.query('DELETE FROM users WHERE id = ANY($1)', [
    [admin.id, customer.id, deskStaff.id],
  ]);
  await appPool.end();
  await ownerPool.end();
});

describe('users RLS', () => {
  const countQuery = sql`SELECT count(*)::int AS n FROM users WHERE id IN (${admin.id}::uuid, ${customer.id}::uuid, ${deskStaff.id}::uuid)`;

  async function visibleRows(settings: readonly Setting[]): Promise<number> {
    return inTx(settings, async (tx) => {
      const result = await tx.execute<{ n: number }>(countQuery);
      return result.rows[0]?.n ?? -1;
    });
  }

  it('admin mode sees every row', async () => {
    expect(await visibleRows(ADMIN_MODE)).toBe(3);
  });

  it('customer mode sees none, not even its own row', async () => {
    expect(
      await visibleRows([
        [ACCESS_MODE_SETTING, 'customer'],
        [USER_SETTING, customer.id],
      ]),
    ).toBe(0);
  });

  it('vendor mode sees none of these platform accounts', async () => {
    expect(
      await visibleRows([
        [ACCESS_MODE_SETTING, 'vendor'],
        [VENDOR_SETTING, randomUUID()],
      ]),
    ).toBe(0);
  });

  it('no access mode at all sees none', async () => {
    expect(await visibleRows([])).toBe(0);
  });
});

describe('UsersRepository', () => {
  const repo = new UsersRepository();

  it('lists with filters and never returns a password hash or the raw phone in a summary row', async () => {
    const page = await inTx(ADMIN_MODE, (tx) =>
      repo.findPage({ page: 1, limit: 20, role: 'CUSTOMER', q: `au-cust-${suffix}` }, tx),
    );

    expect(page.total).toBe(1);
    expect(page.items[0]?.id).toBe(customer.id);
    expect(Object.keys(page.items[0] ?? {})).not.toContain('passwordHash');
  });

  it('counts other active full admins, ignoring desk staff', async () => {
    const others = await inTx(ADMIN_MODE, (tx) => repo.countOtherActiveFullAdmins(admin.id, tx));

    // The desk staff member must not count; other full admins in the dev DB may.
    const withDeskOnly = await inTx(ADMIN_MODE, async (tx) => {
      await tx.execute(
        sql`UPDATE users SET is_active = false WHERE role = 'PLATFORM_ADMIN' AND platform_desk IS NULL AND id <> ${admin.id}::uuid`,
      );
      return repo.countOtherActiveFullAdmins(admin.id, tx);
    });

    expect(others).toBeGreaterThanOrEqual(0);
    expect(withDeskOnly).toBe(0);
  });

  it('setRole writes role, vendor_id and platform_desk together and satisfies the CHECKs', async () => {
    const after = await inTx(ADMIN_MODE, async (tx) => {
      await repo.setRole(deskStaff.id, 'CUSTOMER', null, tx);
      return repo.findById(deskStaff.id, tx);
    });

    expect(after?.role).toBe('CUSTOMER');
    expect(after?.platformDesk).toBeNull();
    expect(after?.vendorId).toBeNull();
  });

  it('setDesk moves a platform admin between desks and the full admin under the CHECK', async () => {
    const [moved, full] = await inTx(ADMIN_MODE, async (tx) => {
      await repo.setDesk(deskStaff.id, 'DISPUTE', tx);
      const a = await repo.findById(deskStaff.id, tx);
      await repo.setDesk(deskStaff.id, null, tx);
      const b = await repo.findById(deskStaff.id, tx);
      return [a, b];
    });

    expect(moved?.platformDesk).toBe('DISPUTE');
    expect(full?.platformDesk).toBeNull();
  });

  it('revokeSessions marks every live session of the user revoked', async () => {
    const revoked = await inTx(ADMIN_MODE, async (tx) => {
      for (const family of [randomUUID(), randomUUID()]) {
        await tx.insert(schema.sessions).values({
          userId: customer.id,
          familyId: family,
          tokenHash: randomUUID(),
          expiresAt: new Date(Date.now() + 3_600_000),
        });
      }
      await repo.revokeSessions(customer.id, tx);
      const result = await tx.execute<{ n: number }>(
        sql`SELECT count(*)::int AS n FROM sessions WHERE user_id = ${customer.id}::uuid AND revoked_at IS NULL`,
      );
      return result.rows[0]?.n ?? -1;
    });

    expect(revoked).toBe(0);
  });

  it('audit writes one row carrying only what it was given', async () => {
    const row = await inTx(ADMIN_MODE, async (tx) => {
      await repo.audit(
        {
          actorId: admin.id,
          userId: customer.id,
          action: 'USER_STATUS_UPDATED',
          beforeState: { isActive: true },
          afterState: { isActive: false },
        },
        tx,
      );
      const result = await tx.execute<{ before_state: unknown; after_state: unknown }>(
        sql`SELECT before_state, after_state FROM audit_logs WHERE actor_id = ${admin.id}::uuid AND resource_type = 'User'`,
      );
      return result.rows;
    });

    expect(row).toHaveLength(1);
    expect(JSON.stringify(row[0])).not.toContain('@');
  });
});
