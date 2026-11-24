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

/** Catalog rows a certification needs, written in admin mode inside the test's transaction. */
async function seedCertifiedProduct(
  client: PoolClient,
): Promise<{ productId: string; otherProductId: string; documentId: string; certId: string }> {
  const ids = {
    region: randomUUID(),
    province: randomUUID(),
    category: randomUUID(),
    document: randomUUID(),
    product: randomUUID(),
    otherProduct: randomUUID(),
    cert: randomUUID(),
  };
  await client.query(
    `INSERT INTO regions (id, code, slug, name, is_active) VALUES ($1, $1::uuid::text, $1::uuid::text, 'R', true)`,
    [ids.region],
  );
  await client.query(
    `INSERT INTO provinces (id, code, name, region_id, is_active) VALUES ($1, $1::uuid::text, 'P', $2, true)`,
    [ids.province, ids.region],
  );
  await client.query(
    `INSERT INTO categories (id, name, slug, is_active) VALUES ($1, 'C', $1::uuid::text, true)`,
    [ids.category],
  );
  await client.query(
    `INSERT INTO media_assets
       (id, storage_key, original_file_name, mime_type, size_bytes, created_by_user_id, visibility, status)
     VALUES ($1, $1::uuid::text, 'proof.pdf', 'application/pdf', 100, $2, 'PRIVATE', 'VERIFIED')`,
    [ids.document, admin.id],
  );
  await client.query(
    `INSERT INTO products (id, vendor_id, category_id, origin_province_id, name, slug) VALUES
       ($1, $3, $4, $5, 'Cert product', $1::uuid::text),
       ($2, $3, $4, $5, 'Other product', $2::uuid::text)`,
    [ids.product, ids.otherProduct, vendorA.id, ids.category, ids.province],
  );
  await client.query(
    `INSERT INTO product_certifications
       (id, product_id, vendor_id, star_rating, certificate_number, issuing_authority, issued_at,
        expires_at, document_asset_id, status, is_current, verified_by_user_id, verified_at)
     VALUES ($1, $2, $3, 4, 'OLD', 'Authority', now() - interval '3 years', now() + interval '1 month',
             $4, 'VERIFIED', true, $5, now())`,
    [ids.cert, ids.product, vendorA.id, ids.document, admin.id],
  );
  return {
    productId: ids.product,
    otherProductId: ids.otherProduct,
    documentId: ids.document,
    certId: ids.cert,
  };
}

describe('0039 product_certifications renewal', () => {
  const insertRenewal = `INSERT INTO product_certifications
      (product_id, vendor_id, star_rating, certificate_number, issuing_authority, issued_at,
       expires_at, document_asset_id, status, renews_certification_id, review_note)
    VALUES ($1, $2, 5, 'NEW', 'Authority', now(), now() + interval '3 years', $3, $4, $5, $6)`;

  it('accepts a renewal of the same product and a NEED_INFO with a note', async () => {
    await withContext(ADMIN, async (client) => {
      const fixture = await seedCertifiedProduct(client);
      expect(
        await failureCode(client, insertRenewal, [
          fixture.productId,
          vendorA.id,
          fixture.documentId,
          'NEED_INFO',
          fixture.certId,
          'Thiếu quyết định công nhận',
        ]),
      ).toBe('NO_ERROR');
    });
  });

  it('refuses a renewal of another product, NEED_INFO without a note, and two open renewals', async () => {
    await withContext(ADMIN, async (client) => {
      const fixture = await seedCertifiedProduct(client);
      expect(
        await failureCode(client, insertRenewal, [
          fixture.otherProductId,
          vendorA.id,
          fixture.documentId,
          'PENDING',
          fixture.certId,
          null,
        ]),
      ).toBe('23503');
      expect(
        await failureCode(client, insertRenewal, [
          fixture.productId,
          vendorA.id,
          fixture.documentId,
          'NEED_INFO',
          fixture.certId,
          '  ',
        ]),
      ).toBe(CHECK_VIOLATION);
      expect(
        await failureCode(client, insertRenewal, [
          fixture.productId,
          vendorA.id,
          fixture.documentId,
          'PENDING',
          fixture.certId,
          null,
        ]),
      ).toBe('NO_ERROR');
      expect(
        await failureCode(client, insertRenewal, [
          fixture.productId,
          vendorA.id,
          fixture.documentId,
          'PENDING',
          fixture.certId,
          null,
        ]),
      ).toBe('23505');
    });
  });
});

/** Switches the access mode inside the current transaction, as a nested request would. */
async function setMode(client: PoolClient, context: AccessContext): Promise<void> {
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
}

async function countRows(
  client: PoolClient,
  statement: string,
  params: unknown[],
): Promise<number> {
  const result = await client.query<{ n: string }>(statement, params);
  return Number(result.rows[0]?.n ?? '0');
}

/** An order with one delivered sub-order of `vendorId`, bought by `applicant`. Admin mode. */
async function seedSubOrder(
  client: PoolClient,
  vendorId: string,
): Promise<{ orderId: string; subOrderId: string }> {
  const orderId = randomUUID();
  const subOrderId = randomUUID();
  const code = randomUUID().slice(0, 8);
  await client.query(
    `INSERT INTO orders (id, order_code, numeric_order_code, buyer_id, idempotency_key, status,
                         selected_payment_method, grand_total_minor, delivery_address_snapshot, expires_at)
     VALUES ($1, $2, $3, $4, $5, 'CANCELLED', 'COD', 100000, '{}'::jsonb, now())`,
    [orderId, `PS-${code}`, Math.floor(Math.random() * 1_000_000_000), applicant.id, `ps-${code}`],
  );
  await client.query(
    `INSERT INTO sub_orders (id, sub_order_code, order_id, vendor_id, buyer_id, status,
                             raw_subtotal_minor, sub_order_value_minor, payable_minor)
     VALUES ($1, $2, $3, $4, $5, 'DELIVERED', 100000, 100000, 100000)`,
    [subOrderId, `PS-${code}-S1`, orderId, vendorId, applicant.id],
  );
  return { orderId, subOrderId };
}

describe('0040 payout_batches, payout_items, payout_item_sub_orders', () => {
  async function seedBatch(
    client: PoolClient,
  ): Promise<{ batchId: string; itemId: string; subOrderId: string }> {
    const batchId = randomUUID();
    const itemId = randomUUID();
    const { subOrderId } = await seedSubOrder(client, vendorA.id);
    await client.query(
      `INSERT INTO payout_batches (id, batch_code, period_start, period_end, created_by_user_id)
       VALUES ($1, $1::uuid::text, '2026-10-01', '2026-10-15', $2)`,
      [batchId, admin.id],
    );
    await client.query(
      `INSERT INTO payout_items (id, batch_id, vendor_id, order_count, gross_amount_minor,
                                 commission_amount_minor, net_amount_minor)
       VALUES ($1, $2, $3, 1, 100000, 8000, 92000)`,
      [itemId, batchId, vendorA.id],
    );
    await client.query(
      `INSERT INTO payout_item_sub_orders (payout_item_id, sub_order_id, vendor_id, net_amount_minor)
       VALUES ($1, $2, $3, 92000)`,
      [itemId, subOrderId, vendorA.id],
    );
    return { batchId, itemId, subOrderId };
  }

  it('shows a vendor its own lines read-only, and nothing of the batch or another vendor', async () => {
    await withContext(ADMIN, async (client) => {
      const { itemId } = await seedBatch(client);

      await setMode(client, { accessMode: 'vendor', vendorId: vendorA.id });
      expect(
        await countRows(client, 'SELECT count(*) AS n FROM payout_items WHERE id = $1', [itemId]),
      ).toBe(1);
      expect(
        await countRows(
          client,
          'SELECT count(*) AS n FROM payout_item_sub_orders WHERE payout_item_id = $1',
          [itemId],
        ),
      ).toBe(1);
      expect(await countRows(client, 'SELECT count(*) AS n FROM payout_batches', [])).toBe(0);
      expect(
        await failureCode(client, `UPDATE payout_items SET note = 'x' WHERE id = $1`, [itemId]),
      ).toBe(RLS_VIOLATION);
      expect(
        await failureCode(client, 'DELETE FROM payout_item_sub_orders WHERE payout_item_id = $1', [
          itemId,
        ]),
      ).toBe(RLS_VIOLATION);
      expect(await failureCode(client, 'DELETE FROM payout_items WHERE id = $1', [itemId])).toBe(
        RLS_VIOLATION,
      );

      await setMode(client, { accessMode: 'vendor', vendorId: vendorB.id });
      expect(
        await countRows(client, 'SELECT count(*) AS n FROM payout_items WHERE id = $1', [itemId]),
      ).toBe(0);

      await setMode(client, { accessMode: 'customer', userId: applicant.id });
      expect(
        await countRows(client, 'SELECT count(*) AS n FROM payout_items WHERE id = $1', [itemId]),
      ).toBe(0);
    });
  });

  it('refuses a wrong net, an approval without a beneficiary, a foreign sub-order and a second payout', async () => {
    await withContext(ADMIN, async (client) => {
      const { batchId, itemId, subOrderId } = await seedBatch(client);
      expect(
        await failureCode(
          client,
          `UPDATE payout_items SET net_amount_minor = 99999 WHERE id = $1`,
          [itemId],
        ),
      ).toBe(CHECK_VIOLATION);
      expect(
        await failureCode(
          client,
          `UPDATE payout_items SET status = 'APPROVED', approved_at = now(), approved_by_user_id = $2 WHERE id = $1`,
          [itemId, admin.id],
        ),
      ).toBe(CHECK_VIOLATION);
      expect(
        await failureCode(
          client,
          `UPDATE payout_items SET status = 'APPROVED', approved_at = now(), approved_by_user_id = $2,
                  beneficiary_bank_code = 'VCB', beneficiary_account_number = '0011', beneficiary_account_holder = 'HTX'
            WHERE id = $1`,
          [itemId, admin.id],
        ),
      ).toBe('NO_ERROR');
      expect(
        await failureCode(
          client,
          `UPDATE payout_batches SET status = 'APPROVED', approved_at = now(), approved_by_user_id = $2 WHERE id = $1`,
          [batchId, admin.id],
        ),
      ).toBe(CHECK_VIOLATION);

      const foreign = await seedSubOrder(client, vendorB.id);
      expect(
        await failureCode(
          client,
          `INSERT INTO payout_item_sub_orders (payout_item_id, sub_order_id, vendor_id, net_amount_minor)
           VALUES ($1, $2, $3, 1)`,
          [itemId, foreign.subOrderId, vendorA.id],
        ),
      ).toBe('23503');

      const otherBatch = randomUUID();
      const otherItem = randomUUID();
      await client.query(
        `INSERT INTO payout_batches (id, batch_code, period_start, period_end, created_by_user_id)
         VALUES ($1, $1::uuid::text, '2026-10-16', '2026-10-31', $2)`,
        [otherBatch, admin.id],
      );
      await client.query(
        `INSERT INTO payout_items (id, batch_id, vendor_id, gross_amount_minor, net_amount_minor)
         VALUES ($1, $2, $3, 0, 0)`,
        [otherItem, otherBatch, vendorA.id],
      );
      expect(
        await failureCode(
          client,
          `INSERT INTO payout_item_sub_orders (payout_item_id, sub_order_id, vendor_id, net_amount_minor)
           VALUES ($1, $2, $3, 1)`,
          [otherItem, subOrderId, vendorA.id],
        ),
      ).toBe('23505');
    });
  });
});

async function seedShipment(
  client: PoolClient,
  vendorId: string,
): Promise<{ orderId: string; subOrderId: string; shipmentId: string }> {
  const { orderId, subOrderId } = await seedSubOrder(client, vendorId);
  const shipmentId = randomUUID();
  await client.query(
    `INSERT INTO shipments (id, sub_order_id, order_id, vendor_id, carrier_code, tracking_code,
                            shipping_fee_minor, sender_address_snapshot, recipient_address_snapshot)
     VALUES ($1, $2, $3, $4, 'MOCK', $1::uuid::text, 30000, '{}'::jsonb, '{}'::jsonb)`,
    [shipmentId, subOrderId, orderId, vendorId],
  );
  return { orderId, subOrderId, shipmentId };
}

describe('0041 refunds.refund_scope and shipping_adjustments', () => {
  const insertRefund = `INSERT INTO refunds (refund_code, order_id, sub_order_id, buyer_id, vendor_id, amount_minor,
                          reason, refund_scope, prorata_basis_minor, vendor_borne_minor, platform_borne_minor)
                        VALUES ($1::uuid::text, $2, $3, $4, $5, 40000, 'QUALITY_DISPUTE', $6, $7, $8, $9)`;

  it('keeps old refunds FULL and demands a sub-order and a split that adds up on PARTIAL', async () => {
    await withContext(ADMIN, async (client) => {
      const { orderId, subOrderId } = await seedSubOrder(client, vendorA.id);
      const base = [orderId, subOrderId, applicant.id, vendorA.id];
      expect(
        await failureCode(client, insertRefund, [randomUUID(), ...base, 'FULL', null, null, null]),
      ).toBe('NO_ERROR');
      expect(
        await failureCode(client, insertRefund, [
          randomUUID(),
          ...base,
          'PARTIAL',
          100000,
          30000,
          10000,
        ]),
      ).toBe('NO_ERROR');
      expect(
        await failureCode(client, insertRefund, [
          randomUUID(),
          ...base,
          'PARTIAL',
          null,
          null,
          null,
        ]),
      ).toBe(CHECK_VIOLATION);
      expect(
        await failureCode(client, insertRefund, [
          randomUUID(),
          ...base,
          'PARTIAL',
          100000,
          30000,
          5000,
        ]),
      ).toBe(CHECK_VIOLATION);
      expect(
        await failureCode(client, insertRefund, [
          randomUUID(),
          ...base,
          'PARTIAL',
          20000,
          30000,
          10000,
        ]),
      ).toBe(CHECK_VIOLATION);
      expect(
        await failureCode(client, insertRefund, [
          randomUUID(),
          orderId,
          null,
          applicant.id,
          vendorA.id,
          'PARTIAL',
          100000,
          30000,
          10000,
        ]),
      ).toBe(CHECK_VIOLATION);
    });
  });

  const insertAdjustment = `INSERT INTO shipping_adjustments
      (shipment_id, sub_order_id, vendor_id, declared_weight_grams, actual_weight_grams,
       declared_fee_minor, actual_fee_minor, adjustment_minor, created_by_user_id)
    VALUES ($1, $2, $3, 500, 1200, 30000, 42000, $4, $5)`;

  it('shows a vendor its own adjustments read-only and hides them from others', async () => {
    await withContext(ADMIN, async (client) => {
      const shipment = await seedShipment(client, vendorA.id);
      await client.query(insertAdjustment, [
        shipment.shipmentId,
        shipment.subOrderId,
        vendorA.id,
        12000,
        admin.id,
      ]);

      await setMode(client, { accessMode: 'vendor', vendorId: vendorA.id });
      expect(await countRows(client, 'SELECT count(*) AS n FROM shipping_adjustments', [])).toBe(1);
      expect(
        await failureCode(client, `UPDATE shipping_adjustments SET status = 'WAIVED'`, []),
      ).toBe(RLS_VIOLATION);
      expect(await failureCode(client, 'DELETE FROM shipping_adjustments', [])).toBe(RLS_VIOLATION);

      await setMode(client, { accessMode: 'vendor', vendorId: vendorB.id });
      expect(await countRows(client, 'SELECT count(*) AS n FROM shipping_adjustments', [])).toBe(0);
      await setMode(client, { accessMode: 'public' });
      expect(await countRows(client, 'SELECT count(*) AS n FROM shipping_adjustments', [])).toBe(0);
    });
  });

  it('refuses a wrong difference, a shipment of another vendor and a dispute without a note', async () => {
    await withContext(ADMIN, async (client) => {
      const shipment = await seedShipment(client, vendorA.id);
      const foreign = await seedShipment(client, vendorB.id);
      expect(
        await failureCode(client, insertAdjustment, [
          shipment.shipmentId,
          shipment.subOrderId,
          vendorA.id,
          999,
          admin.id,
        ]),
      ).toBe(CHECK_VIOLATION);
      expect(
        await failureCode(client, insertAdjustment, [
          foreign.shipmentId,
          shipment.subOrderId,
          vendorA.id,
          12000,
          admin.id,
        ]),
      ).toBe('23503');
      await client.query(insertAdjustment, [
        shipment.shipmentId,
        shipment.subOrderId,
        vendorA.id,
        12000,
        admin.id,
      ]);
      expect(
        await failureCode(
          client,
          `UPDATE shipping_adjustments SET status = 'DISPUTED' WHERE shipment_id = $1`,
          [shipment.shipmentId],
        ),
      ).toBe(CHECK_VIOLATION);
      expect(
        await failureCode(
          client,
          `UPDATE shipping_adjustments SET status = 'DEDUCTED' WHERE shipment_id = $1`,
          [shipment.shipmentId],
        ),
      ).toBe(CHECK_VIOLATION);
    });
  });
});

describe('0042 tax_exports and tax_validation_issues', () => {
  const insertIssue = `INSERT INTO tax_validation_issues (period_quarter, vendor_id, field, issue_code)
                       VALUES ($1, $2, $3, $4)`;

  it('is admin-only for both tables, vendor included', async () => {
    await withContext(ADMIN, async (client) => {
      await client.query(insertIssue, ['2026-Q3', vendorA.id, 'TAX_ID', 'TAX_ID_CHECKSUM']);
      await client.query(
        `INSERT INTO tax_exports (period_quarter, requested_by_user_id) VALUES ('2026-Q3', $1)`,
        [admin.id],
      );
      for (const context of [
        { accessMode: 'vendor', vendorId: vendorA.id },
        { accessMode: 'customer', userId: applicant.id },
        { accessMode: 'public' },
      ] satisfies AccessContext[]) {
        await setMode(client, context);
        expect(await countRows(client, 'SELECT count(*) AS n FROM tax_validation_issues', [])).toBe(
          0,
        );
        expect(await countRows(client, 'SELECT count(*) AS n FROM tax_exports', [])).toBe(0);
        expect(
          await failureCode(client, insertIssue, ['2026-Q3', vendorA.id, 'CCCD', 'CCCD_LENGTH']),
        ).toBe(RLS_VIOLATION);
      }
    });
  });

  it('refuses a malformed quarter, XML before Q54 is settled, a duplicate open issue and a silent ignore', async () => {
    await withContext(ADMIN, async (client) => {
      expect(await failureCode(client, insertIssue, ['2026-Q5', vendorA.id, 'TAX_ID', 'X'])).toBe(
        CHECK_VIOLATION,
      );
      expect(
        await failureCode(
          client,
          `INSERT INTO tax_exports (period_quarter, format, requested_by_user_id) VALUES ('2026-Q3', 'XML', $1)`,
          [admin.id],
        ),
      ).toBe(CHECK_VIOLATION);
      expect(
        await failureCode(
          client,
          `INSERT INTO tax_exports (period_quarter, status, completed_at, requested_by_user_id)
           VALUES ('2026-Q3', 'COMPLETED', now(), $1)`,
          [admin.id],
        ),
      ).toBe(CHECK_VIOLATION);
      await client.query(insertIssue, [
        '2026-Q3',
        vendorA.id,
        'BANK_ACCOUNT',
        'BANK_HOLDER_MISMATCH',
      ]);
      expect(
        await failureCode(client, insertIssue, [
          '2026-Q3',
          vendorA.id,
          'BANK_ACCOUNT',
          'BANK_HOLDER_MISMATCH',
        ]),
      ).toBe('23505');
      expect(
        await failureCode(
          client,
          `UPDATE tax_validation_issues SET status = 'IGNORED', resolved_at = now(), resolved_by_user_id = $2
            WHERE vendor_id = $1`,
          [vendorA.id, admin.id],
        ),
      ).toBe(CHECK_VIOLATION);
    });
  });
});

describe('0043 disputes, dispute_evidence, rto_assessments, carrier_call_logs', () => {
  const insertDispute = `INSERT INTO disputes (id, dispute_code, sub_order_id, vendor_id, buyer_id, reason_code, claimed_amount_minor)
                         VALUES ($1, $1::uuid::text, $2, $3, $4, 'DAMAGED', 120000)`;

  async function seedDispute(
    client: PoolClient,
  ): Promise<{ disputeId: string; subOrderId: string }> {
    const { subOrderId } = await seedSubOrder(client, vendorA.id);
    const disputeId = randomUUID();
    await client.query(insertDispute, [disputeId, subOrderId, vendorA.id, applicant.id]);
    await client.query(
      `INSERT INTO dispute_evidence (dispute_id, kind, submitted_by_side, external_url)
       VALUES ($1, 'PRODUCT_PHOTO', 'BUYER', 'https://example.test/a.jpg')`,
      [disputeId],
    );
    return { disputeId, subOrderId };
  }

  it('lets the vendor and the buyer read their dispute and its evidence, never write or delete', async () => {
    await withContext(ADMIN, async (client) => {
      const { disputeId } = await seedDispute(client);

      for (const context of [
        { accessMode: 'vendor', vendorId: vendorA.id },
        { accessMode: 'customer', userId: applicant.id },
      ] satisfies AccessContext[]) {
        await setMode(client, context);
        expect(
          await countRows(client, 'SELECT count(*) AS n FROM disputes WHERE id = $1', [disputeId]),
        ).toBe(1);
        expect(
          await countRows(
            client,
            'SELECT count(*) AS n FROM dispute_evidence WHERE dispute_id = $1',
            [disputeId],
          ),
        ).toBe(1);
        expect(
          await failureCode(client, `UPDATE disputes SET description = 'x' WHERE id = $1`, [
            disputeId,
          ]),
        ).toBe(RLS_VIOLATION);
        expect(
          await failureCode(client, 'DELETE FROM dispute_evidence WHERE dispute_id = $1', [
            disputeId,
          ]),
        ).toBe(RLS_VIOLATION);
        expect(await failureCode(client, 'DELETE FROM disputes WHERE id = $1', [disputeId])).toBe(
          RLS_VIOLATION,
        );
      }

      for (const context of [
        { accessMode: 'vendor', vendorId: vendorB.id },
        { accessMode: 'customer', userId: admin.id },
        { accessMode: 'public' },
      ] satisfies AccessContext[]) {
        await setMode(client, context);
        expect(
          await countRows(client, 'SELECT count(*) AS n FROM disputes WHERE id = $1', [disputeId]),
        ).toBe(0);
        expect(
          await countRows(
            client,
            'SELECT count(*) AS n FROM dispute_evidence WHERE dispute_id = $1',
            [disputeId],
          ),
        ).toBe(0);
      }
    });
  });

  it('pins vendor and buyer to the sub-order and enforces the decision rules', async () => {
    await withContext(ADMIN, async (client) => {
      const { subOrderId } = await seedSubOrder(client, vendorA.id);
      expect(
        await failureCode(client, insertDispute, [
          randomUUID(),
          subOrderId,
          vendorB.id,
          applicant.id,
        ]),
      ).toBe('23503');
      expect(
        await failureCode(client, insertDispute, [randomUUID(), subOrderId, vendorA.id, admin.id]),
      ).toBe('23503');

      const disputeId = randomUUID();
      await client.query(insertDispute, [disputeId, subOrderId, vendorA.id, applicant.id]);
      expect(
        await failureCode(client, insertDispute, [
          randomUUID(),
          subOrderId,
          vendorA.id,
          applicant.id,
        ]),
      ).toBe('23505');

      const decide = (assignments: string): Promise<string> =>
        failureCode(client, `UPDATE disputes SET ${assignments} WHERE id = $1`, [disputeId]);
      expect(
        await decide(
          `status = 'REJECTED', decided_at = now(), decided_by_actor = 'USER', decided_by_user_id = '${admin.id}'`,
        ),
      ).toBe(CHECK_VIOLATION);
      expect(
        await decide(
          `status = 'APPROVED_NO_RETURN', decided_at = now(), decided_by_actor = 'USER', decided_by_user_id = '${admin.id}'`,
        ),
      ).toBe(CHECK_VIOLATION);
      expect(
        await decide(
          `status = 'APPROVED_NO_RETURN', approved_amount_minor = 200000, decided_at = now(), decided_by_actor = 'SYSTEM_CRON'`,
        ),
      ).toBe(CHECK_VIOLATION);
      expect(
        await decide(
          `status = 'APPROVED_NO_RETURN', approved_amount_minor = 120000, decided_at = now(), decided_by_actor = 'SYSTEM_CRON', decided_by_user_id = '${admin.id}'`,
        ),
      ).toBe(CHECK_VIOLATION);
      expect(
        await decide(
          `status = 'RETRIEVING', approved_amount_minor = 120000, decided_at = now(), decided_by_actor = 'USER', decided_by_user_id = '${admin.id}'`,
        ),
      ).toBe(CHECK_VIOLATION);
      expect(
        await decide(
          `status = 'APPROVED_NO_RETURN', approved_amount_minor = 120000, decided_at = now(), decided_by_actor = 'SYSTEM_CRON'`,
        ),
      ).toBe('NO_ERROR');

      expect(
        await failureCode(
          client,
          `INSERT INTO dispute_evidence (dispute_id, kind, submitted_by_side, external_url)
           VALUES ($1, 'SELFIE', 'BUYER', 'https://example.test/a.jpg')`,
          [disputeId],
        ),
      ).toBe(CHECK_VIOLATION);
      expect(
        await failureCode(
          client,
          `INSERT INTO dispute_evidence (dispute_id, kind, submitted_by_side, external_url)
           VALUES ($1, 'OTHER', 'BUYER', 'ftp://example.test/a.jpg')`,
          [disputeId],
        ),
      ).toBe(CHECK_VIOLATION);
      // 0050 admits http: the local MinIO serves evidence over http, and the
      // application only lets http through under R2_PUBLIC_DOMAIN.
      expect(
        await failureCode(
          client,
          `INSERT INTO dispute_evidence (dispute_id, kind, submitted_by_side, external_url)
           VALUES ($1, 'OTHER', 'BUYER', 'http://example.test/a.jpg')`,
          [disputeId],
        ),
      ).toBe('NO_ERROR');
    });
  });

  it('keeps RTO assessments readable by their vendor only and call logs staff-only', async () => {
    await withContext(ADMIN, async (client) => {
      const shipment = await seedShipment(client, vendorA.id);
      const assessmentId = randomUUID();
      await client.query(
        `INSERT INTO rto_assessments (id, shipment_id, sub_order_id, vendor_id, delivery_attempts, outbound_fee_minor, return_fee_minor)
         VALUES ($1, $2, $3, $4, 3, 30000, 30000)`,
        [assessmentId, shipment.shipmentId, shipment.subOrderId, vendorA.id],
      );
      await client.query(
        `INSERT INTO carrier_call_logs (shipment_id, rto_assessment_id, carrier_code, called_at, outcome)
         VALUES ($1, $2, 'MOCK', now(), 'NO_ANSWER')`,
        [shipment.shipmentId, assessmentId],
      );
      expect(
        await failureCode(
          client,
          `UPDATE rto_assessments SET status = 'CUSTOMER_FAULT', assessed_at = now(), assessed_by_user_id = $2 WHERE id = $1`,
          [assessmentId, admin.id],
        ),
      ).toBe(CHECK_VIOLATION);

      await setMode(client, { accessMode: 'vendor', vendorId: vendorA.id });
      expect(
        await countRows(client, 'SELECT count(*) AS n FROM rto_assessments WHERE id = $1', [
          assessmentId,
        ]),
      ).toBe(1);
      expect(await countRows(client, 'SELECT count(*) AS n FROM carrier_call_logs', [])).toBe(0);
      expect(
        await failureCode(client, 'DELETE FROM rto_assessments WHERE id = $1', [assessmentId]),
      ).toBe(RLS_VIOLATION);

      await setMode(client, { accessMode: 'vendor', vendorId: vendorB.id });
      expect(
        await countRows(client, 'SELECT count(*) AS n FROM rto_assessments WHERE id = $1', [
          assessmentId,
        ]),
      ).toBe(0);
    });
  });
});
