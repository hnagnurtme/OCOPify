import * as argon2 from 'argon2';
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

    await db
      .insert(schema.users)
      .values(seedUsers(passwordHash))
      .onConflictDoUpdate({ target: schema.users.email, set: { passwordHash } })
      .returning();

    process.stdout.write(`Seeded. Every account uses the password: ${SEED_PASSWORD}\n`);
  } finally {
    await pool.end();
  }
}

function seedUsers(passwordHash: string): (typeof schema.users.$inferInsert)[] {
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
      email: 'customer@example.com',
      fullName: 'Nguyễn Khách Hàng',
      role: 'CUSTOMER',
      passwordHash,
    },
  ];
}

main().catch((error: unknown) => {
  process.stderr.write(`Seed failed: ${String(error)}\n`);
  process.exit(1);
});
