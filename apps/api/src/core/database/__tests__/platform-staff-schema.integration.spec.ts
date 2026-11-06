import { randomUUID } from 'node:crypto';

import { Pool, type PoolClient } from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { getEnv } from '@/config/index.js';
import {
  ACCESS_MODE_SETTING,
  USER_SETTING,
  VENDOR_SETTING,
  type AccessContext,
} from '@/core/database/request-context.js';

/**
 * Schema added for the platform staff desks (plan/10 Pha 3, migrations 0038+,
 * DR-0047). Policies, CHECKs and guard triggers are asserted as
 * `boilerplate_app` — the owner bypasses policies and guards, so asserting as
 * owner would prove nothing (docs/rules/08-testing.md C2). Fixtures are written
 * as owner in `beforeAll`; each test runs in a transaction that is rolled back.
 */
const env = getEnv();

const suffix = randomUUID();
const vendorA = { id: randomUUID(), slug: `ps-a-${suffix}` };
const vendorB = { id: randomUUID(), slug: `ps-b-${suffix}` };
const admin = { id: randomUUID(), email: `ps-admin-${suffix}@example.test` };
const applicant = { id: randomUUID(), email: `ps-applicant-${suffix}@example.test` };
const applicationId = randomUUID();

let appPool: Pool;
let ownerPool: Pool;

const ADMIN: AccessContext = { accessMode: 'admin', reason: 'platform-staff-schema test' };

async function withContext<T>(
  context: AccessContext,
  fn: (client: PoolClient) => Promise<T>,
): Promise<T> {
  const client = await appPool.connect();
  try {
    await client.query('BEGIN');
    await client.query(
      'SELECT set_config($1, $2, true), set_config($3, $4, true), set_config($5, $6, true)',
      [
        ACCESS_MODE_SETTING,
        context.accessMode,
        VENDOR_SETTING,
        context.accessMode === 'vendor' ? context.vendorId : '',
        USER_SETTING,
        context.accessMode === 'customer' ? context.userId : '',
      ],
    );
    return await fn(client);
  } finally {
    await client.query('ROLLBACK');
    client.release();
  }
}

/** Runs a statement that must fail and returns its Postgres error code. */
async function failureCode(
  client: PoolClient,
  statement: string,
  params: unknown[],
): Promise<string> {
  await client.query('SAVEPOINT attempt');
  try {
    await client.query(statement, params);
  } catch (error) {
    await client.query('ROLLBACK TO SAVEPOINT attempt');
    return (error as { code?: string }).code ?? 'NO_CODE';
  }
  await client.query('RELEASE SAVEPOINT attempt');
  return 'NO_ERROR';
}

const CHECK_VIOLATION = '23514';
const RLS_VIOLATION = '42501';

beforeAll(async () => {
  appPool = new Pool({ connectionString: env.DATABASE_URL, max: 4 });
  ownerPool = new Pool({ connectionString: env.MIGRATION_DATABASE_URL, max: 1 });

  for (const vendor of [vendorA, vendorB]) {
    await ownerPool.query(
      `INSERT INTO vendors (id, name, slug, is_active) VALUES ($1, 'PS vendor', $2, true)`,
      [vendor.id, vendor.slug],
    );
  }
  await ownerPool.query(
    `INSERT INTO users (id, email, password_hash, full_name, role)
     VALUES ($1, $2, 'x', 'Admin', 'PLATFORM_ADMIN'), ($3, $4, 'x', 'Applicant', 'CUSTOMER')`,
    [admin.id, admin.email, applicant.id, applicant.email],
  );
  await ownerPool.query(
    `INSERT INTO vendor_applications (id, applicant_user_id, status, entity_type, legal_name, tax_id,
       hotline, legal_rep_name, legal_rep_cccd, address_province, address_ward, address_detail)
     VALUES ($1, $2, 'SUBMITTED', 'SME', 'PS test', '0101010101', '0900000000', 'Rep',
       '001200000000', 'P', 'W', 'D')`,
    [applicationId, applicant.id],
  );
});

afterAll(async () => {
  await ownerPool.query('DELETE FROM vendor_applications WHERE id = $1', [applicationId]);
  await ownerPool.query('DELETE FROM vendors WHERE id = ANY($1::uuid[])', [
    [vendorA.id, vendorB.id],
  ]);
  await ownerPool.query('DELETE FROM users WHERE id = ANY($1::uuid[])', [[admin.id, applicant.id]]);
  await appPool.end();
  await ownerPool.end();
});

describe('0038 vendor_applications review queue', () => {
  const applicantContext: AccessContext = { accessMode: 'customer', userId: applicant.id };

  it('lets admin mode assign, grade, hold and escalate a file', async () => {
    await withContext(ADMIN, async (client) => {
      const result = await client.query(
        `UPDATE vendor_applications
            SET assigned_reviewer_id = $2, severity = 'CRITICAL', review_hold_status = 'ON_HOLD',
                escalated_at = now(), escalated_to = $2
          WHERE id = $1`,
        [applicationId, admin.id],
      );
      expect(result.rowCount).toBe(1);
    });
  });

  it('refuses every review column to the applicant, while their own fields stay writable', async () => {
    await withContext(applicantContext, async (client) => {
      const own = await client.query(
        `UPDATE vendor_applications SET legal_name = 'PS renamed' WHERE id = $1`,
        [applicationId],
      );
      expect(own.rowCount).toBe(1);

      for (const assignment of [
        `severity = 'HIGH'`,
        `review_hold_status = 'AWAITING_CROSSCHECK'`,
        `assigned_reviewer_id = '${admin.id}'`,
        `escalated_at = now(), escalated_to = '${admin.id}'`,
      ]) {
        expect(
          await failureCode(client, `UPDATE vendor_applications SET ${assignment} WHERE id = $1`, [
            applicationId,
          ]),
        ).toBe(RLS_VIOLATION);
      }
    });
  });

  it('keeps the reason code on REJECTED rows, the closed code list, and escalation pairs', async () => {
    await withContext(ADMIN, async (client) => {
      expect(
        await failureCode(
          client,
          `UPDATE vendor_applications SET rejection_reason_code = 'OTHER' WHERE id = $1`,
          [applicationId],
        ),
      ).toBe(CHECK_VIOLATION);
      expect(
        await failureCode(
          client,
          `UPDATE vendor_applications SET status = 'REJECTED', rejection_reason_code = 'NOT_A_CODE' WHERE id = $1`,
          [applicationId],
        ),
      ).toBe(CHECK_VIOLATION);
      expect(
        await failureCode(
          client,
          `UPDATE vendor_applications SET status = 'REJECTED', rejection_reason_code = 'INVALID_DOCUMENTS' WHERE id = $1`,
          [applicationId],
        ),
      ).toBe('NO_ERROR');
      expect(
        await failureCode(
          client,
          `UPDATE vendor_applications SET escalated_at = now() WHERE id = $1`,
          [applicationId],
        ),
      ).toBe(CHECK_VIOLATION);
      expect(
        await failureCode(
          client,
          `UPDATE vendor_applications SET severity = 'URGENT' WHERE id = $1`,
          [applicationId],
        ),
      ).toBe(CHECK_VIOLATION);
    });
  });
});
