import { randomUUID } from 'node:crypto';

import { sql } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { getEnv } from '@/config/index.js';
import { ACCESS_MODE_SETTING } from '@/core/database/request-context.js';
import * as schema from '@/core/database/schema/index.js';
import { VendorsRepository } from '@/modules/vendors/vendors.repository.js';

/**
 * `updateOperation` refuses READY_FOR_SALE on the strength of
 * `VendorsRepository.findOpenSuspension`; this checks that lookup against the
 * real table, as `boilerplate_app` in admin mode (the only mode the policy lets in).
 */
const env = getEnv();
const suffix = randomUUID();
const vendor = { id: randomUUID(), slug: `susp-${suffix}` };
const admin = { id: randomUUID(), email: `susp-${suffix}@example.test` };

let appPool: Pool;
let ownerPool: Pool;

class Rollback extends Error {}

beforeAll(async () => {
  appPool = new Pool({ connectionString: env.DATABASE_URL, max: 2 });
  ownerPool = new Pool({ connectionString: env.MIGRATION_DATABASE_URL, max: 1 });
  await ownerPool.query(
    `INSERT INTO vendors (id, name, slug, is_active) VALUES ($1, 'S', $2, true)`,
    [vendor.id, vendor.slug],
  );
  await ownerPool.query(
    `INSERT INTO users (id, email, password_hash, full_name, role)
     VALUES ($1, $2, 'x', 'Admin', 'PLATFORM_ADMIN')`,
    [admin.id, admin.email],
  );
});

afterAll(async () => {
  await ownerPool.query('DELETE FROM vendors WHERE id = $1', [vendor.id]);
  await ownerPool.query('DELETE FROM users WHERE id = $1', [admin.id]);
  await appPool.end();
  await ownerPool.end();
});

describe('VendorsRepository.findOpenSuspension', () => {
  it('returns only a suspension that is not lifted', async () => {
    const repo = new VendorsRepository();
    const seen: (Date | undefined)[] = [];

    await drizzle(appPool, { schema })
      .transaction(async (tx) => {
        await tx.execute(sql`SELECT set_config(${ACCESS_MODE_SETTING}, 'admin', true)`);
        seen.push((await repo.findOpenSuspension(vendor.id, tx))?.minLiftedAt);

        await tx.insert(schema.vendorSuspensions).values({
          vendorId: vendor.id,
          reason: 'Mở',
          minLiftedAt: new Date(Date.now() + 7 * 24 * 3600 * 1000),
          createdByUserId: admin.id,
        });
        seen.push((await repo.findOpenSuspension(vendor.id, tx))?.minLiftedAt);

        await tx.execute(sql`UPDATE vendor_suspensions
            SET starts_at = now() - interval '8 days',
                min_lifted_at = now() - interval '1 day',
                lifted_at = now(), lifted_by_user_id = ${admin.id}::uuid
          WHERE vendor_id = ${vendor.id}::uuid`);
        seen.push((await repo.findOpenSuspension(vendor.id, tx))?.minLiftedAt);
        throw new Rollback();
      })
      .catch((error: unknown) => {
        if (!(error instanceof Rollback)) throw error;
      });

    expect(seen[0]).toBeUndefined();
    expect(seen[1]).toBeInstanceOf(Date);
    expect(seen[2]).toBeUndefined();
  });
});
