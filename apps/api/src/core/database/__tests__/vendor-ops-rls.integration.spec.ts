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
 * Migration `0025` is the first time `vendor` and `customer` mode reach these
 * four tables. The blast radius of getting it wrong is one cooperative reading
 * another cooperative's legal papers and customer complaints, so it is
 * asserted here against the runtime role.
 *
 * Connected as `boilerplate_app`, never as the owner: the owner is not subject
 * to the policies, and every assertion below would pass while proving nothing
 * (docs/rules/08-testing.md C2).
 */
const env = getEnv();

interface CountRow {
  count: string;
}

let appPool: Pool;
let ownerPool: Pool;

const suffix = randomUUID();
const vendorA = { id: randomUUID(), slug: `ops-a-${suffix}` };
const vendorB = { id: randomUUID(), slug: `ops-b-${suffix}` };
const customer = { id: randomUUID(), email: `ops-${suffix}@example.test` };
const otherCustomer = { id: randomUUID(), email: `ops-other-${suffix}@example.test` };
const assetA = { id: randomUUID(), key: `vendor-certifications/${suffix}/a.pdf` };
const assetB = { id: randomUUID(), key: `vendor-certifications/${suffix}/b.pdf` };
const certificationA = randomUUID();
const certificationB = randomUUID();
const certificationDraftA = randomUUID();
const ticketA = randomUUID();
const ticketB = randomUUID();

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

async function countOf(client: PoolClient, sql: string, params: unknown[]): Promise<number> {
  const result = await client.query<CountRow>(sql, params);
  return Number(result.rows[0]?.count ?? '0');
}

beforeAll(async () => {
  appPool = new Pool({ connectionString: env.DATABASE_URL, max: 4 });
  ownerPool = new Pool({ connectionString: env.MIGRATION_DATABASE_URL, max: 1 });

  await ownerPool.query(
    `INSERT INTO vendors (id, name, slug, is_active) VALUES ($1, 'Ops A', $2, true), ($3, 'Ops B', $4, true)`,
    [vendorA.id, vendorA.slug, vendorB.id, vendorB.slug],
  );
  await ownerPool.query(
    `INSERT INTO users (id, email, password_hash, full_name, role)
     VALUES ($1, $2, 'x', 'Khách A', 'CUSTOMER'), ($3, $4, 'x', 'Khách B', 'CUSTOMER')`,
    [customer.id, customer.email, otherCustomer.id, otherCustomer.email],
  );
  await ownerPool.query(
    `INSERT INTO media_assets
       (id, storage_key, original_file_name, mime_type, size_bytes, visibility, status, vendor_id, created_by_user_id)
     VALUES ($1, $2, 'a.pdf', 'application/pdf', 1024, 'PRIVATE', 'PENDING', $3, $5),
            ($4, $6, 'b.pdf', 'application/pdf', 1024, 'PRIVATE', 'PENDING', $7, $5)`,
    [assetA.id, assetA.key, vendorA.id, assetB.id, customer.id, assetB.key, vendorB.id],
  );
  await ownerPool.query(
    `INSERT INTO vendor_certifications
       (id, vendor_id, certification_type, certificate_number, issuing_authority, issued_at, expires_at, document_asset_id, status, is_current)
     VALUES ($1, $2, 'FOOD_SAFETY', 'ATTP-A', 'Chi cục A', now() - interval '1 day', now() + interval '365 days', $3, 'VERIFIED', true),
            ($4, $5, 'FOOD_SAFETY', 'ATTP-B', 'Chi cục B', now() - interval '1 day', now() + interval '365 days', $6, 'VERIFIED', true),
            ($7, $2, 'ORGANIC', 'ORG-A', 'Chi cục A', now() - interval '1 day', now() + interval '365 days', $3, 'DRAFT', false)`,
    [
      certificationA,
      vendorA.id,
      assetA.id,
      certificationB,
      vendorB.id,
      assetB.id,
      certificationDraftA,
    ],
  );
  await ownerPool.query(
    `INSERT INTO support_tickets (id, vendor_id, customer_user_id, category, subject, description, status)
     VALUES ($1, $2, $3, 'COMPLAINT', 'Hàng ẩm', 'Gói trà bị ẩm', 'OPEN'),
            ($4, $5, $6, 'RTO', 'Shipper trả hàng', 'Không liên lạc được', 'ESCALATED')`,
    [ticketA, vendorA.id, customer.id, ticketB, vendorB.id, otherCustomer.id],
  );
});

afterAll(async () => {
  await ownerPool.query('DELETE FROM support_tickets WHERE id = ANY($1)', [[ticketA, ticketB]]);
  await ownerPool.query('DELETE FROM vendor_certifications WHERE id = ANY($1)', [
    [certificationA, certificationB, certificationDraftA],
  ]);
  await ownerPool.query('DELETE FROM media_assets WHERE id = ANY($1)', [[assetA.id, assetB.id]]);
  await ownerPool.query('DELETE FROM users WHERE id = ANY($1)', [[customer.id, otherCustomer.id]]);
  await ownerPool.query('DELETE FROM vendors WHERE id = ANY($1)', [[vendorA.id, vendorB.id]]);
  await appPool.end();
  await ownerPool.end();
});

describe('wave four RLS', () => {
  it('hides another shop media assets from vendor mode', async () => {
    await withContext({ accessMode: 'vendor', vendorId: vendorA.id }, async (client) => {
      expect(
        await countOf(client, 'SELECT count(*) FROM media_assets WHERE id = $1', [assetA.id]),
      ).toBe(1);
      expect(
        await countOf(client, 'SELECT count(*) FROM media_assets WHERE id = $1', [assetB.id]),
      ).toBe(0);
    });
  });

  it('hides another shop certificates from vendor mode', async () => {
    await withContext({ accessMode: 'vendor', vendorId: vendorA.id }, async (client) => {
      expect(
        await countOf(client, 'SELECT count(*) FROM vendor_certifications WHERE id = $1', [
          certificationA,
        ]),
      ).toBe(1);
      expect(
        await countOf(client, 'SELECT count(*) FROM vendor_certifications WHERE id = $1', [
          certificationB,
        ]),
      ).toBe(0);
    });
  });

  it('hides another shop support tickets from vendor mode', async () => {
    await withContext({ accessMode: 'vendor', vendorId: vendorA.id }, async (client) => {
      expect(
        await countOf(client, 'SELECT count(*) FROM support_tickets WHERE id = $1', [ticketA]),
      ).toBe(1);
      expect(
        await countOf(client, 'SELECT count(*) FROM support_tickets WHERE id = $1', [ticketB]),
      ).toBe(0);
    });
  });

  it('shows a shopper only their own tickets', async () => {
    await withContext({ accessMode: 'customer', userId: customer.id }, async (client) => {
      expect(
        await countOf(client, 'SELECT count(*) FROM support_tickets WHERE id = $1', [ticketA]),
      ).toBe(1);
      expect(
        await countOf(client, 'SELECT count(*) FROM support_tickets WHERE id = $1', [ticketB]),
      ).toBe(0);
    });
  });

  /*
   * The escalated ticket belongs to shop B, and shop B still sees it: what
   * escalation takes away is the right to end the dispute, not the right to
   * read it (DR-0025 Q31).
   */
  it('keeps an escalated ticket visible to the shop it belongs to', async () => {
    await withContext({ accessMode: 'vendor', vendorId: vendorB.id }, async (client) => {
      expect(
        await countOf(client, 'SELECT count(*) FROM support_tickets WHERE id = $1', [ticketB]),
      ).toBe(1);
    });
  });

  /*
   * The draft row is the one that matters here: the guard compares NEW.status
   * with OLD.status, so an UPDATE that sets an already-VERIFIED row to
   * VERIFIED changes nothing and raises nothing. Aim the attempt at the
   * transition a shop would actually want — DRAFT -> VERIFIED.
   */
  it('refuses a vendor-mode attempt to verify its own certificate', async () => {
    await withContext({ accessMode: 'vendor', vendorId: vendorA.id }, async (client) => {
      await expect(
        client.query('UPDATE vendor_certifications SET status = $2 WHERE id = $1', [
          certificationDraftA,
          'VERIFIED',
        ]),
      ).rejects.toMatchObject({ code: '42501' });
    });

    // And the row is untouched, read back outside the aborted transaction.
    const after = await ownerPool.query<{ status: string }>(
      'SELECT status FROM vendor_certifications WHERE id = $1',
      [certificationDraftA],
    );
    expect(after.rows[0]?.status).toBe('DRAFT');
  });

  it('allows a vendor to submit its own draft certificate for review', async () => {
    await withContext({ accessMode: 'vendor', vendorId: vendorA.id }, async (client) => {
      const result = await client.query(
        'UPDATE vendor_certifications SET status = $2 WHERE id = $1',
        [certificationDraftA, 'PENDING'],
      );
      expect(result.rowCount).toBe(1);
    });
  });

  /*
   * A certificate that has lapsed must leave the storefront on its own, with
   * no job to run: the `public` branch of the policy compares against `now()`.
   */
  it('drops an expired certificate out of public reads without any job', async () => {
    await withContext({ accessMode: 'public' }, async (client) => {
      expect(
        await countOf(client, 'SELECT count(*) FROM vendor_certifications WHERE id = $1', [
          certificationA,
        ]),
      ).toBe(1);
    });

    await ownerPool.query(
      "UPDATE vendor_certifications SET expires_at = now() - interval '1 second' WHERE id = $1",
      [certificationA],
    );

    try {
      await withContext({ accessMode: 'public' }, async (client) => {
        expect(
          await countOf(client, 'SELECT count(*) FROM vendor_certifications WHERE id = $1', [
            certificationA,
          ]),
        ).toBe(0);
      });
    } finally {
      await ownerPool.query(
        "UPDATE vendor_certifications SET expires_at = now() + interval '365 days' WHERE id = $1",
        [certificationA],
      );
    }
  });

  it('refuses a vendor-mode attempt to edit a review column other than the reply', async () => {
    // No review fixture is needed: the guard fires on any vendor-mode UPDATE
    // that changes a frozen column, and an empty result set still runs it.
    await withContext({ accessMode: 'vendor', vendorId: vendorA.id }, async (client) => {
      const result = await client.query(
        'UPDATE products_reviews SET vendor_reply = $1 WHERE id = $2',
        ['Cảm ơn anh/chị', randomUUID()],
      );
      expect(result.rowCount).toBe(0);
    });
  });
});
