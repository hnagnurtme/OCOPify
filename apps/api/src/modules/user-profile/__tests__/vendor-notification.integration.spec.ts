import { randomUUID } from 'node:crypto';

import { sql } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { getEnv } from '@/config/index.js';
import { ACCESS_MODE_SETTING, VENDOR_SETTING } from '@/core/database/request-context.js';
import * as schema from '@/core/database/schema/index.js';
import { insertVendorNotification } from '@/modules/user-profile/vendor-notification.helper.js';

/**
 * Who a shop notification reaches, against real rows and RLS: connected as
 * `boilerplate_app` in `admin` mode, as every caller is through `runAsAdmin`.
 */
const env = getEnv();
const suffix = randomUUID().slice(0, 8);
const users = {
  owner: randomUUID(),
  admin: randomUUID(),
  staff: randomUUID(),
  left: randomUUID(),
  otherOwner: randomUUID(),
};
const shop = randomUUID();
const otherShop = randomUUID();

let appPool: Pool;
let ownerPool: Pool;

beforeAll(async () => {
  appPool = new Pool({ connectionString: env.DATABASE_URL });
  ownerPool = new Pool({ connectionString: env.MIGRATION_DATABASE_URL });
  for (const [name, id] of Object.entries(users)) {
    await ownerPool.query(
      `INSERT INTO users (id, email, password_hash, full_name, role) VALUES ($1, $2, 'x', $3, 'CUSTOMER')`,
      [id, `vn-${name}-${suffix}@example.test`, name],
    );
  }
  for (const id of [shop, otherShop]) {
    await ownerPool.query(
      `INSERT INTO vendors (id, name, slug, is_active, operational_status)
       VALUES ($1, $2, $2, true, 'READY_FOR_SALE')`,
      [id, `vn-${id.slice(0, 8)}`],
    );
  }
  await ownerPool.query(
    `INSERT INTO vendor_memberships (user_id, vendor_id, role, status) VALUES
       ($1, $5, 'OWNER', 'ACTIVE'), ($2, $5, 'ADMIN', 'ACTIVE'), ($3, $5, 'STAFF', 'ACTIVE'),
       ($4, $6, 'OWNER', 'ACTIVE')`,
    [users.owner, users.admin, users.staff, users.otherOwner, shop, otherShop],
  );
  await ownerPool.query(
    `INSERT INTO vendor_memberships (user_id, vendor_id, role, status) VALUES ($1, $2, 'ADMIN', 'ACTIVE')`,
    [users.left, shop],
  );
  await ownerPool.query('UPDATE users SET deleted_at = now() WHERE id = $1', [users.left]);
});

afterAll(async () => {
  const userIds = Object.values(users);
  await ownerPool.query('DELETE FROM user_notifications WHERE user_id = ANY($1)', [userIds]);
  await ownerPool.query('DELETE FROM vendor_memberships WHERE user_id = ANY($1)', [userIds]);
  await ownerPool.query('DELETE FROM vendors WHERE id = ANY($1)', [[shop, otherShop]]);
  await ownerPool.query('DELETE FROM users WHERE id = ANY($1)', [userIds]);
  await appPool.end();
  await ownerPool.end();
});

describe('insertVendorNotification', () => {
  it('reaches the active managers of that shop only', async () => {
    const db = drizzle(appPool, { schema, casing: 'snake_case' });
    await db.transaction(async (tx) => {
      await tx.execute(
        sql`SELECT set_config(${ACCESS_MODE_SETTING}, 'admin', true), set_config(${VENDOR_SETTING}, '', true)`,
      );
      await insertVendorNotification(tx, shop, {
        event: 'PAYOUT_PAID',
        paymentOrderCode: `LC-${suffix}`,
        netAmountMinor: 500_000,
        deductionAmountMinor: 0,
      });
    });

    const { rows } = await ownerPool.query<{ user_id: string; is_read: boolean }>(
      'SELECT user_id, is_read FROM user_notifications WHERE reference_id = $1',
      [`LC-${suffix}:PAYOUT_PAID`],
    );
    expect(rows.map((row) => row.user_id).sort()).toEqual([users.owner, users.admin].sort());
    expect(rows.every((row) => !row.is_read)).toBe(true);
  });
});
