import { randomUUID } from 'node:crypto';

import { Pool, type PoolClient } from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { getEnv } from '@/config/index.js';

const tables = [
  'products',
  'product_variants',
  'product_images',
  'product_certifications',
] as const;
const ids = {
  vendorA: randomUUID(),
  vendorB: randomUUID(),
  user: randomUUID(),
  region: randomUUID(),
  province: randomUUID(),
  category: randomUUID(),
  image: randomUUID(),
  document: randomUUID(),
  productA: randomUUID(),
  productB: randomUUID(),
};
let pool: Pool;

async function setContext(client: PoolClient, mode: string) {
  await client.query(
    `SELECT set_config('app.access_mode', $1, true),
    set_config('app.vendor_id', $2, true), set_config('app.user_id', $3, true),
    set_config('app.visitor_id', $4, true)`,
    [
      mode.startsWith('vendor') ? 'vendor' : mode,
      mode === 'vendorA' ? ids.vendorA : mode === 'vendorB' ? ids.vendorB : '',
      mode === 'customer' ? ids.user : '',
      mode === 'visitor' ? ids.user : '',
    ],
  );
}

async function seed(client: PoolClient) {
  await client.query(
    `INSERT INTO vendors (id, name, slug) VALUES
    ($1, 'Vendor A', $1::uuid::text), ($2, 'Vendor B', $2::uuid::text)`,
    [ids.vendorA, ids.vendorB],
  );
  await client.query(
    `INSERT INTO users (id, email, password_hash, full_name, role)
    VALUES ($1, $2, 'test-only', 'Product fixture', 'PLATFORM_ADMIN')`,
    [ids.user, `${ids.user}@example.test`],
  );
  await client.query(
    `INSERT INTO regions (id, code, slug, name)
    VALUES ($1, $1::uuid::text, $1::uuid::text, 'Region')`,
    [ids.region],
  );
  await client.query(
    `INSERT INTO provinces (id, code, name, region_id)
    VALUES ($1, $1::uuid::text, 'Province', $2)`,
    [ids.province, ids.region],
  );
  await client.query(
    `INSERT INTO categories (id, name, slug)
    VALUES ($1, 'Category', $1::uuid::text)`,
    [ids.category],
  );
  await client.query(
    `INSERT INTO media_assets
    (id, storage_key, original_file_name, mime_type, size_bytes, created_by_user_id,
     visibility, status, width, height) VALUES
    ($1, $1::uuid::text, 'image.webp', 'image/webp', 100, $3, 'PUBLIC', 'PUBLISHED', 10, 10),
    ($2, $2::uuid::text, 'proof.pdf', 'application/pdf', 100, $3, 'PRIVATE', 'VERIFIED', NULL, NULL)`,
    [ids.image, ids.document, ids.user],
  );
  await client.query(
    `INSERT INTO products
    (id, vendor_id, category_id, origin_province_id, name, slug) VALUES
    ($1, $3, $5, $6, 'Product A', $1::uuid::text),
    ($2, $4, $5, $6, 'Product B', $2::uuid::text)`,
    [ids.productA, ids.productB, ids.vendorA, ids.vendorB, ids.category, ids.province],
  );
}

async function inFixture(fn: (client: PoolClient) => Promise<void>) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await setContext(client, 'admin');
    await seed(client);
    await fn(client);
  } finally {
    try {
      await client.query('ROLLBACK');
    } finally {
      client.release();
    }
  }
}

beforeAll(async () => {
  pool = new Pool({ connectionString: getEnv().DATABASE_URL, max: 1 });
  const result = await pool.query(`SELECT current_user, rolsuper, rolbypassrls
    FROM pg_roles WHERE rolname = current_user`);
  expect(result.rows).toEqual([
    { current_user: 'boilerplate_app', rolsuper: false, rolbypassrls: false },
  ]);
});
afterAll(async () => {
  await pool.end();
});

async function publishFixture(client: PoolClient) {
  await client.query('UPDATE categories SET is_active = true WHERE id = $1', [ids.category]);
  await client.query('UPDATE regions SET is_active = true WHERE id = $1', [ids.region]);
  await client.query('UPDATE provinces SET is_active = true WHERE id = $1', [ids.province]);
  await client.query(
    `UPDATE vendors SET is_active = true, operational_status = 'READY_FOR_SALE' WHERE id = $1`,
    [ids.vendorA],
  );
  await client.query(
    `INSERT INTO product_variants (product_id, vendor_id, sku, name, price_minor, is_default, is_active)
    VALUES ($1, $2, $1::uuid::text, 'Default', 50000, true, true)`,
    [ids.productA, ids.vendorA],
  );
  await client.query(`INSERT INTO product_images (product_id, asset_id) VALUES ($1, $2)`, [
    ids.productA,
    ids.image,
  ]);
  await client.query(
    `INSERT INTO product_certifications
    (product_id, vendor_id, star_rating, certificate_number, issuing_authority, issued_at, expires_at,
     document_asset_id, status, is_current, verified_by_user_id, verified_at)
    VALUES ($1, $2, 5, 'CERT', 'Authority', now() - interval '1 day', now() + interval '1 year',
    $3, 'VERIFIED', true, $4, now())`,
    [ids.productA, ids.vendorA, ids.document, ids.user],
  );
  await client.query(
    `UPDATE products SET status = 'PUBLISHED', published_at = now() WHERE id = $1`,
    [ids.productA],
  );
}

describe('Storefront public eligibility', () => {
  it('allows all four public product relations without recursive RLS', async () => {
    await inFixture(async (client) => {
      await publishFixture(client);
      await setContext(client, 'public');
      for (const table of tables) {
        const column = table === 'products' ? 'id' : 'product_id';
        const result = await client.query(`SELECT id FROM ${table} WHERE ${column} = $1`, [
          ids.productA,
        ]);
        expect(result.rows).toHaveLength(1);
      }
      expect(
        (await client.query('SELECT id FROM products WHERE id = $1', [ids.productB])).rows,
      ).toEqual([]);
      expect(
        (await client.query('SELECT id FROM media_assets WHERE id = $1', [ids.document])).rows,
      ).toEqual([]);
    });
  });

  it.each([
    [
      'vendor suspended',
      "UPDATE vendors SET operational_status = 'OFFLINE' WHERE id = $1",
      ids.vendorA,
    ],
    ['category inactive', 'UPDATE categories SET is_active = false WHERE id = $1', ids.category],
    ['region inactive', 'UPDATE regions SET is_active = false WHERE id = $1', ids.region],
    ['image unpublished', "UPDATE media_assets SET status = 'VERIFIED' WHERE id = $1", ids.image],
    [
      'zero price',
      'UPDATE product_variants SET price_minor = 0 WHERE product_id = $1',
      ids.productA,
    ],
    [
      'expired certification',
      "UPDATE product_certifications SET expires_at = now() - interval '1 hour' WHERE product_id = $1",
      ids.productA,
    ],
  ])('hides a product after %s', async (label, statement, id) => {
    expect(label).toBeTruthy();
    await inFixture(async (client) => {
      await publishFixture(client);
      await client.query(statement, [id]);
      await setContext(client, 'public');
      expect(
        (await client.query('SELECT id FROM products WHERE id = $1', [ids.productA])).rows,
      ).toEqual([]);
    });
  });

  it('hides descendants when an ancestor category is inactive', async () => {
    await inFixture(async (client) => {
      await publishFixture(client);
      const parent = randomUUID();
      await client.query(
        "INSERT INTO categories (id, name, slug, is_active) VALUES ($1, 'Parent', $1::uuid::text, false)",
        [parent],
      );
      await client.query('UPDATE categories SET parent_id = $1 WHERE id = $2', [
        parent,
        ids.category,
      ]);
      await setContext(client, 'public');
      expect(
        (await client.query('SELECT id FROM products WHERE id = $1', [ids.productA])).rows,
      ).toEqual([]);
      expect(
        (await client.query('SELECT id FROM categories WHERE id = $1', [ids.category])).rows,
      ).toEqual([]);
    });
  });

  it('cannot escalate the runtime connection to the helper owner', async () => {
    const result = await pool.query(
      "SELECT pg_has_role(current_user, 'boilerplate_owner', 'MEMBER') AS member",
    );
    expect(result.rows).toEqual([{ member: false }]);
  });

  it('does not make public product updates writable', async () => {
    await expect(
      inFixture(async (client) => {
        await publishFixture(client);
        await setContext(client, 'public');
        await client.query("UPDATE products SET name = 'Untrusted' WHERE id = $1", [ids.productA]);
      }),
    ).rejects.toMatchObject({ code: '42501' });
  });
});
