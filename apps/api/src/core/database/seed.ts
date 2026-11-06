import * as argon2 from 'argon2';
import { sql } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';

import { loadEnvFile, validateEnv } from '@/config/index.js';

import * as schema from './schema/index.js';

const ARGON2_TIME_COST = 2;
const ARGON2_PARALLELISM = 1;
const SEED_PASSWORD = 'Password123!';

/**
 * Development seed. Runs as the migration role because it writes across every
 * vendor — the one thing the runtime role must never be able to do.
 *
 * Idempotent: re-running it must not fail, or `just db-migrate && db-seed`
 * stops being something anyone is willing to type twice.
 */
async function main(): Promise<void> {
  loadEnvFile();
  const env = validateEnv(process.env);

  const pool = new Pool({ connectionString: env.MIGRATION_DATABASE_URL, max: 1 });
  const db = drizzle(pool, { schema, casing: 'snake_case' });

  try {
    const passwordHash = await argon2.hash(SEED_PASSWORD, {
      type: argon2.argon2id,
      memoryCost: env.ARGON2_MEMORY_COST,
      timeCost: ARGON2_TIME_COST,
      parallelism: ARGON2_PARALLELISM,
    });

    const vendorRows = await db
      .insert(schema.vendors)
      .values([
        { name: 'Hợp tác xã Sen Đồng Tháp', slug: 'sen-dong-thap', isActive: true },
        { name: 'Trà Shan Tuyết Hà Giang', slug: 'tra-shan-tuyet', isActive: true },
      ])
      .onConflictDoUpdate({
        target: schema.vendors.slug,
        set: { updatedAt: sql`now()` },
      })
      .returning();

    const [vendorA, vendorB] = vendorRows;
    if (vendorA === undefined || vendorB === undefined) throw new Error('vendor seed failed');

    const userRows = await db
      .insert(schema.users)
      .values(seedUsers(passwordHash, vendorA.id, vendorB.id))
      .onConflictDoUpdate({ target: schema.users.email, set: { passwordHash } })
      .returning();

    /*
     * The membership rows, not just `users.vendor_id`: `activeVendorId` comes
     * from an ACTIVE `vendor_memberships` row and nothing else, so seeding the
     * users alone left every vendor account without a single vendor ability —
     * `/vendor` then bounced back to the storefront right after login.
     */
    const userIdByEmail = new Map(userRows.map((row) => [row.email, row.id]));
    await db
      .insert(schema.vendorMemberships)
      .values(seedMemberships(userIdByEmail, vendorA.id, vendorB.id))
      .onConflictDoUpdate({
        target: [schema.vendorMemberships.userId, schema.vendorMemberships.vendorId],
        set: { status: 'ACTIVE', updatedAt: sql`now()` },
      });

    process.stdout.write(`Seeded. Every account uses the password: ${SEED_PASSWORD}\n`);
  } finally {
    await pool.end();
  }
}

function seedUsers(
  passwordHash: string,
  vendorAId: string,
  vendorBId: string,
): (typeof schema.users.$inferInsert)[] {
  return [
    {
      email: 'admin@example.com',
      fullName: 'Platform Admin',
      role: 'PLATFORM_ADMIN',
      passwordHash,
    },
    // One account per platform desk (DR-0043). Same role, narrower ability.
    {
      email: 'compliance@example.com',
      fullName: 'Ban Kiểm duyệt',
      role: 'PLATFORM_ADMIN',
      platformDesk: 'COMPLIANCE',
      passwordHash,
    },
    {
      email: 'finance@example.com',
      fullName: 'Kế toán Sàn',
      role: 'PLATFORM_ADMIN',
      platformDesk: 'FINANCE',
      passwordHash,
    },
    {
      email: 'dispute@example.com',
      fullName: 'Cán bộ Phân xử',
      role: 'PLATFORM_ADMIN',
      platformDesk: 'DISPUTE',
      passwordHash,
    },
    {
      email: 'vendor-a@example.com',
      fullName: 'Vendor A Admin',
      role: 'VENDOR_ADMIN',
      vendorId: vendorAId,
      passwordHash,
    },
    {
      email: 'staff-a@example.com',
      fullName: 'Vendor A Staff',
      role: 'VENDOR_STAFF',
      vendorId: vendorAId,
      passwordHash,
    },
    {
      email: 'vendor-b@example.com',
      fullName: 'Vendor B Admin',
      role: 'VENDOR_ADMIN',
      vendorId: vendorBId,
      passwordHash,
    },
    {
      email: 'customer@example.com',
      fullName: 'Nguyễn Khách Hàng',
      role: 'CUSTOMER',
      passwordHash,
    },
  ];
}

function seedMemberships(
  userIdByEmail: Map<string, string>,
  vendorAId: string,
  vendorBId: string,
): (typeof schema.vendorMemberships.$inferInsert)[] {
  const rows: { email: string; vendorId: string; role: 'OWNER' | 'ADMIN' | 'STAFF' }[] = [
    { email: 'vendor-a@example.com', vendorId: vendorAId, role: 'OWNER' },
    { email: 'staff-a@example.com', vendorId: vendorAId, role: 'STAFF' },
    { email: 'vendor-b@example.com', vendorId: vendorBId, role: 'OWNER' },
  ];

  return rows.map((row) => {
    const userId = userIdByEmail.get(row.email);
    if (userId === undefined) throw new Error(`membership seed failed: ${row.email}`);

    return { userId, vendorId: row.vendorId, role: row.role, status: 'ACTIVE' as const };
  });
}

main().catch((error: unknown) => {
  process.stderr.write(`Seed failed: ${String(error)}\n`);
  process.exit(1);
});
