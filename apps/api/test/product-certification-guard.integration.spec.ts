import { randomUUID } from 'node:crypto';

import { Pool, type PoolClient } from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { getEnv } from '@/config/index.js';
import {
  ACCESS_MODE_SETTING,
  VENDOR_SETTING,
  type AccessContext,
} from '@/core/database/request-context.js';

/**
 * Migration 0048 (plan/12 step 0, DR-0055): the vendor write paths opened by
 * that batch are only safe once a shop cannot verify its own certification and
 * cannot attach another shop's image. Runs as `boilerplate_app`, never as the
 * owner (docs/rules/08-testing.md C2).
 */
const env = getEnv();

let appPool: Pool;
let ownerPool: Pool;

const suffix = randomUUID();
const region = { id: randomUUID(), code: `G${suffix.slice(0, 6)}` };
const province = { id: randomUUID(), code: `Q${suffix.slice(0, 6)}` };
const category = { id: randomUUID(), slug: `gcat-${suffix}` };
const vendorA = { id: randomUUID(), slug: `cg-a-${suffix}` };
const vendorB = { id: randomUUID(), slug: `cg-b-${suffix}` };
const admin = { id: randomUUID(), email: `cg-admin-${suffix}@example.test` };
const productA = { id: randomUUID(), slug: `cg-prod-a-${suffix}` };
const docA = { id: randomUUID() };
const imageA = { id: randomUUID() };
const imageB = { id: randomUUID() };
const certPending = { id: randomUUID() };
const certNeedInfo = { id: randomUUID() };

async function withContext<T>(
  context: AccessContext,
  fn: (client: PoolClient) => Promise<T>,
): Promise<T> {
  const client = await appPool.connect();
  try {
    await client.query('BEGIN');
    await client.query('SELECT set_config($1, $2, true), set_config($3, $4, true)', [
      ACCESS_MODE_SETTING,
      context.accessMode,
      VENDOR_SETTING,
      context.accessMode === 'vendor' ? context.vendorId : '',
    ]);
    return await fn(client);
  } finally {
    await client.query('ROLLBACK');
    client.release();
  }
}

const asVendorA: AccessContext = { accessMode: 'vendor', vendorId: vendorA.id };

const INSERT_CERT = `INSERT INTO product_certifications
  (id, product_id, vendor_id, star_rating, certificate_number, issuing_authority,
   issued_at, expires_at, document_asset_id, status, is_current, verified_by_user_id, verified_at)
  VALUES ($1, $2, $3, 4, 'QD-1', 'UBND', now() - interval '1 day', now() + interval '300 days',
          $4, $5, $6, $7, $8)`;

async function insertCert(
  client: PoolClient,
  status: string,
  isCurrent: boolean,
  verified: boolean,
): Promise<void> {
  await client.query(INSERT_CERT, [
    randomUUID(),
    productA.id,
    vendorA.id,
    docA.id,
    status,
    isCurrent,
    verified ? admin.id : null,
    verified ? new Date() : null,
  ]);
}

beforeAll(async () => {
  appPool = new Pool({ connectionString: env.DATABASE_URL, max: 4 });
  ownerPool = new Pool({ connectionString: env.MIGRATION_DATABASE_URL, max: 1 });

  await ownerPool.query(
    `INSERT INTO regions (id, code, slug, name, is_active) VALUES ($1, $2, $3, 'CG Region', true)`,
    [region.id, region.code, `cg-region-${suffix}`],
  );
  await ownerPool.query(
    `INSERT INTO provinces (id, code, name, region_id, is_active) VALUES ($1, $2, 'CG Province', $3, true)`,
    [province.id, province.code, region.id],
  );
  await ownerPool.query(
    `INSERT INTO categories (id, name, slug, is_active) VALUES ($1, 'CG Category', $2, true)`,
    [category.id, category.slug],
  );
  await ownerPool.query(
    `INSERT INTO vendors (id, name, slug, is_active) VALUES ($1, 'CG A', $2, true), ($3, 'CG B', $4, true)`,
    [vendorA.id, vendorA.slug, vendorB.id, vendorB.slug],
  );
  await ownerPool.query(
    `INSERT INTO users (id, email, password_hash, full_name, role) VALUES ($1, $2, 'x', 'CG Admin', 'PLATFORM_ADMIN')`,
    [admin.id, admin.email],
  );
  await ownerPool.query(
    `INSERT INTO products (id, vendor_id, category_id, origin_province_id, name, slug, status)
     VALUES ($1, $2, $3, $4, 'CG Product A', $5, 'DRAFT')`,
    [productA.id, vendorA.id, category.id, province.id, productA.slug],
  );
  await ownerPool.query(
    `INSERT INTO media_assets
       (id, storage_key, original_file_name, mime_type, size_bytes, width, height, visibility, status, vendor_id, created_by_user_id)
     VALUES
       ($1, $4, 'doc.pdf', 'application/pdf', 100, NULL, NULL, 'PRIVATE', 'VERIFIED', $7, $9),
       ($2, $5, 'a.jpg', 'image/jpeg', 100, 10, 10, 'PUBLIC', 'PENDING', $7, $9),
       ($3, $6, 'b.jpg', 'image/jpeg', 100, 10, 10, 'PUBLIC', 'PUBLISHED', $8, $9)`,
    [
      docA.id,
      imageA.id,
      imageB.id,
      `vendor-certifications/${vendorA.id}/${docA.id}.pdf`,
      `media/products/${imageA.id}.jpg`,
      `media/products/${imageB.id}.jpg`,
      vendorA.id,
      vendorB.id,
      admin.id,
    ],
  );
  await ownerPool.query(
    `INSERT INTO product_certifications
       (id, product_id, vendor_id, star_rating, certificate_number, issuing_authority,
        issued_at, expires_at, document_asset_id, status, review_note)
     VALUES
       ($1, $3, $4, 4, 'QD-P', 'UBND', now() - interval '1 day', now() + interval '300 days', $5, 'PENDING', NULL),
       ($2, $3, $4, 4, 'QD-N', 'UBND', now() - interval '1 day', now() + interval '300 days', $5, 'NEED_INFO', 'Thiếu tệp')`,
    [certPending.id, certNeedInfo.id, productA.id, vendorA.id, docA.id],
  );
});

afterAll(async () => {
  await ownerPool.query('DELETE FROM product_images WHERE product_id = $1', [productA.id]);
  await ownerPool.query('DELETE FROM product_certifications WHERE product_id = $1', [productA.id]);
  await ownerPool.query('DELETE FROM media_assets WHERE id = ANY($1)', [
    [docA.id, imageA.id, imageB.id],
  ]);
  await ownerPool.query('DELETE FROM products WHERE id = $1', [productA.id]);
  await ownerPool.query('DELETE FROM users WHERE id = $1', [admin.id]);
  await ownerPool.query('DELETE FROM vendors WHERE id = ANY($1)', [[vendorA.id, vendorB.id]]);
  await ownerPool.query('DELETE FROM categories WHERE id = $1', [category.id]);
  await ownerPool.query('DELETE FROM provinces WHERE id = $1', [province.id]);
  await ownerPool.query('DELETE FROM regions WHERE id = $1', [region.id]);
  await Promise.all([appPool.end(), ownerPool.end()]);
});

describe('trg_product_certifications_vendor_guard', () => {
  it('lets a shop declare a plain PENDING certification', async () => {
    await withContext(asVendorA, async (client) => {
      await expect(insertCert(client, 'PENDING', false, false)).resolves.toBeUndefined();
    });
  });

  it('refuses a shop INSERT of a VERIFIED certification', async () => {
    await withContext(asVendorA, async (client) => {
      await expect(insertCert(client, 'VERIFIED', false, true)).rejects.toMatchObject({
        code: '42501',
      });
    });
  });

  it('refuses a shop INSERT of an is_current certification', async () => {
    await withContext(asVendorA, async (client) => {
      await expect(insertCert(client, 'VERIFIED', true, true)).rejects.toMatchObject({
        code: '42501',
      });
    });
  });

  it('refuses PENDING -> VERIFIED by a shop', async () => {
    await withContext(asVendorA, async (client) => {
      await expect(
        client.query(
          `UPDATE product_certifications
             SET status = 'VERIFIED', verified_by_user_id = $2, verified_at = now()
           WHERE id = $1`,
          [certPending.id, admin.id],
        ),
      ).rejects.toMatchObject({ code: '42501' });
    });
  });

  it('refuses a shop setting is_current on its own row', async () => {
    await withContext(asVendorA, async (client) => {
      await expect(
        client.query('UPDATE product_certifications SET is_current = true WHERE id = $1', [
          certPending.id,
        ]),
      ).rejects.toBeDefined();
    });
  });

  it('lets a shop resubmit NEED_INFO -> PENDING with the note cleared', async () => {
    await withContext(asVendorA, async (client) => {
      const result = await client.query(
        `UPDATE product_certifications
           SET status = 'PENDING', review_note = NULL, certificate_number = 'QD-N2'
         WHERE id = $1`,
        [certNeedInfo.id],
      );
      expect(result.rowCount).toBe(1);
    });
  });

  it('refuses NEED_INFO -> VERIFIED by a shop', async () => {
    await withContext(asVendorA, async (client) => {
      await expect(
        client.query(
          `UPDATE product_certifications
             SET status = 'VERIFIED', review_note = NULL, verified_by_user_id = $2, verified_at = now()
           WHERE id = $1`,
          [certNeedInfo.id, admin.id],
        ),
      ).rejects.toMatchObject({ code: '42501' });
    });
  });

  it('does not guard admin mode', async () => {
    await withContext({ accessMode: 'admin', reason: 'test' }, async (client) => {
      const result = await client.query(
        `UPDATE product_certifications
           SET status = 'VERIFIED', is_current = true, verified_by_user_id = $2, verified_at = now()
         WHERE id = $1`,
        [certPending.id, admin.id],
      );
      expect(result.rowCount).toBe(1);
    });
  });
});

describe('product_images_access_policy, vendor branch', () => {
  it('lets a shop attach its own image to its own product', async () => {
    await withContext(asVendorA, async (client) => {
      const result = await client.query(
        'INSERT INTO product_images (product_id, asset_id, sort_order) VALUES ($1, $2, 0)',
        [productA.id, imageA.id],
      );
      expect(result.rowCount).toBe(1);
    });
  });

  it("refuses attaching another shop's published image", async () => {
    await withContext(asVendorA, async (client) => {
      await expect(
        client.query(
          'INSERT INTO product_images (product_id, asset_id, sort_order) VALUES ($1, $2, 0)',
          [productA.id, imageB.id],
        ),
      ).rejects.toMatchObject({ code: '42501' });
    });
  });

  it('lets admin mode attach any asset', async () => {
    await withContext({ accessMode: 'admin', reason: 'test' }, async (client) => {
      const result = await client.query(
        'INSERT INTO product_images (product_id, asset_id, sort_order) VALUES ($1, $2, 0)',
        [productA.id, imageB.id],
      );
      expect(result.rowCount).toBe(1);
    });
  });
});

describe('placeholder category "Chưa phân loại"', () => {
  const read = (context: AccessContext): Promise<number> =>
    withContext(context, async (client) => {
      const result = await client.query("SELECT id FROM categories WHERE slug = 'chua-phan-loai'");
      return result.rowCount ?? 0;
    });

  it('exists and is inactive', async () => {
    const { rows } = await ownerPool.query<{ is_active: boolean }>(
      "SELECT is_active FROM categories WHERE slug = 'chua-phan-loai'",
    );
    expect(rows).toEqual([{ is_active: false }]);
  });

  it('is visible to admin only: hidden from vendor and public mode', async () => {
    expect(await read({ accessMode: 'admin', reason: 'test' })).toBe(1);
    expect(await read(asVendorA)).toBe(0);
    expect(await read({ accessMode: 'public' })).toBe(0);
  });
});
