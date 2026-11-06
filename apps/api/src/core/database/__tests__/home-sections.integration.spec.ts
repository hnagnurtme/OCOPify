import { randomUUID } from 'node:crypto';

import { Pool, type PoolClient } from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { getEnv } from '@/config/index.js';

/**
 * Migration 0036: `home_sections` and `home_section_products`. Run as
 * `boilerplate_app` inside one rolled-back transaction per test, switching
 * `app.access_mode` the way the request pipeline would (docs/rules/08-testing.md
 * C2: asserting as the owner would prove nothing).
 *
 * Also records what the storefront does when a vendor goes OFFLINE, which is
 * what a suspension (0031) relies on to hide the vendor's products.
 */
const ids = {
  vendor: randomUUID(),
  user: randomUUID(),
  region: randomUUID(),
  province: randomUUID(),
  category: randomUUID(),
  image: randomUUID(),
  document: randomUUID(),
  product: randomUUID(),
  draftProduct: randomUUID(),
  section: randomUUID(),
  hiddenSection: randomUUID(),
};
const CHECK_VIOLATION = '23514';
const RLS_VIOLATION = '42501';

let pool: Pool;

async function setMode(client: PoolClient, mode: string, vendorId = ''): Promise<void> {
  await client.query(
    `SELECT set_config('app.access_mode', $1, true), set_config('app.vendor_id', $2, true),
            set_config('app.user_id', $3, true)`,
    [mode, vendorId, mode === 'customer' ? ids.user : ''],
  );
}

async function seed(client: PoolClient): Promise<void> {
  await client.query(`INSERT INTO vendors (id, name, slug) VALUES ($1, 'HS V', $1::uuid::text)`, [
    ids.vendor,
  ]);
  await client.query(
    `INSERT INTO users (id, email, password_hash, full_name, role)
     VALUES ($1, $2, 'test-only', 'HS admin', 'PLATFORM_ADMIN')`,
    [ids.user, `${ids.user}@example.test`],
  );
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
       (id, storage_key, original_file_name, mime_type, size_bytes, created_by_user_id,
        visibility, status, width, height) VALUES
       ($1, $1::uuid::text, 'image.webp', 'image/webp', 100, $3, 'PUBLIC', 'PUBLISHED', 10, 10),
       ($2, $2::uuid::text, 'proof.pdf', 'application/pdf', 100, $3, 'PRIVATE', 'VERIFIED', NULL, NULL)`,
    [ids.image, ids.document, ids.user],
  );
  await client.query(
    `INSERT INTO products (id, vendor_id, category_id, origin_province_id, name, slug) VALUES
       ($1, $3, $4, $5, 'Public product', $1::uuid::text),
       ($2, $3, $4, $5, 'Draft product', $2::uuid::text)`,
    [ids.product, ids.draftProduct, ids.vendor, ids.category, ids.province],
  );
  await client.query(
    `INSERT INTO product_variants (product_id, vendor_id, sku, name, price_minor, is_default, is_active)
     VALUES ($1, $2, $1::uuid::text, 'Default', 50000, true, true)`,
    [ids.product, ids.vendor],
  );
  await client.query(`INSERT INTO product_images (product_id, asset_id) VALUES ($1, $2)`, [
    ids.product,
    ids.image,
  ]);
  await client.query(
    `INSERT INTO product_certifications
       (product_id, vendor_id, star_rating, certificate_number, issuing_authority, issued_at, expires_at,
        document_asset_id, status, is_current, verified_by_user_id, verified_at)
     VALUES ($1, $2, 5, 'CERT', 'Authority', now() - interval '1 day', now() + interval '1 year',
             $3, 'VERIFIED', true, $4, now())`,
    [ids.product, ids.vendor, ids.document, ids.user],
  );
  await client.query(
    `UPDATE vendors SET is_active = true, operational_status = 'READY_FOR_SALE' WHERE id = $1`,
    [ids.vendor],
  );
  await client.query(
    `UPDATE products SET status = 'PUBLISHED', published_at = now() WHERE id = $1`,
    [ids.product],
  );
  await client.query(
    `INSERT INTO home_sections (id, title, display_type, max_items, is_published, sort_order) VALUES
       ($1, 'Săn Sale Giá Sốc', 'CAROUSEL', 15, true, 1),
       ($2, 'Đặc sản Tây Bắc', 'CAROUSEL', 8, false, 2)`,
    [ids.section, ids.hiddenSection],
  );
  await client.query(
    `INSERT INTO home_section_products (section_id, product_id, sort_order) VALUES
       ($1, $3, 0), ($1, $4, 1), ($2, $3, 0)`,
    [ids.section, ids.hiddenSection, ids.product, ids.draftProduct],
  );
}

async function inFixture(fn: (client: PoolClient) => Promise<void>): Promise<void> {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await setMode(client, 'admin');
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

async function codeOf(client: PoolClient, statement: string, params: unknown[]): Promise<string> {
  await client.query('SAVEPOINT attempt');
  try {
    await client.query(statement, params);
  } catch (error) {
    await client.query('ROLLBACK TO SAVEPOINT attempt');
    return (error as { code?: string }).code ?? 'NO_CODE';
  }
  return 'NO_ERROR';
}

async function idsOf(client: PoolClient, statement: string, params: unknown[] = []) {
  return (await client.query<{ id: string }>(statement, params)).rows.map((row) => row.id);
}

beforeAll(async () => {
  pool = new Pool({ connectionString: getEnv().DATABASE_URL, max: 1 });
  const { rows } = await pool.query(
    `SELECT current_user, rolsuper, rolbypassrls FROM pg_roles WHERE rolname = current_user`,
  );
  expect(rows).toEqual([{ current_user: 'boilerplate_app', rolsuper: false, rolbypassrls: false }]);
});

afterAll(async () => {
  await pool.end();
});

describe('home_sections RLS', () => {
  it('admin mode sees every section', async () => {
    await inFixture(async (client) => {
      expect(await idsOf(client, 'SELECT id FROM home_sections ORDER BY sort_order')).toEqual([
        ids.section,
        ids.hiddenSection,
      ]);
    });
  });

  it('public mode sees only the published section', async () => {
    await inFixture(async (client) => {
      await setMode(client, 'public');
      expect(await idsOf(client, 'SELECT id FROM home_sections')).toEqual([ids.section]);
    });
  });

  it('vendor, customer and visitor modes see nothing', async () => {
    await inFixture(async (client) => {
      for (const mode of ['vendor', 'customer', 'visitor']) {
        await setMode(client, mode, mode === 'vendor' ? ids.vendor : '');
        expect(await idsOf(client, 'SELECT id FROM home_sections')).toEqual([]);
        expect(await idsOf(client, 'SELECT section_id AS id FROM home_section_products')).toEqual(
          [],
        );
      }
    });
  });

  it('only admin mode writes sections and their products', async () => {
    await inFixture(async (client) => {
      for (const mode of ['public', 'vendor', 'customer']) {
        await setMode(client, mode, mode === 'vendor' ? ids.vendor : '');
        expect(
          await codeOf(
            client,
            `INSERT INTO home_sections (title, display_type, max_items) VALUES ('x', 'CAROUSEL', 5)`,
            [],
          ),
        ).toBe(RLS_VIOLATION);
        expect(
          await codeOf(
            client,
            `INSERT INTO home_section_products (section_id, product_id) VALUES ($1, $2)`,
            [ids.section, ids.draftProduct],
          ),
        ).toBe(RLS_VIOLATION);
        // Public mode can read the published row, so its UPDATE is refused by
        // WITH CHECK; the other modes cannot see the row, so it matches nothing.
        expect(
          await codeOf(client, `UPDATE home_sections SET title = 'hijack' WHERE id = $1`, [
            ids.section,
          ]),
        ).toBe(mode === 'public' ? RLS_VIOLATION : 'NO_ERROR');
      }
      await setMode(client, 'admin');
      const { rows } = await client.query<{ title: string }>(
        'SELECT title FROM home_sections WHERE id = $1',
        [ids.section],
      );
      expect(rows[0]?.title).toBe('Săn Sale Giá Sốc');
    });
  });
});

describe('home_section_products RLS', () => {
  it('public mode sees a product of a published section only while the product is public', async () => {
    await inFixture(async (client) => {
      await setMode(client, 'public');
      const { rows } = await client.query<{ section_id: string; product_id: string }>(
        'SELECT section_id, product_id FROM home_section_products',
      );
      // The draft product of the published section and the hidden section's
      // product are both invisible; only the public product of the published
      // section remains.
      expect(rows).toEqual([{ section_id: ids.section, product_id: ids.product }]);
    });
  });

  it('drops a product from the block as soon as its vendor goes OFFLINE', async () => {
    await inFixture(async (client) => {
      await client.query(`UPDATE vendors SET operational_status = 'OFFLINE' WHERE id = $1`, [
        ids.vendor,
      ]);
      await setMode(client, 'public');
      expect(await idsOf(client, 'SELECT id FROM products WHERE id = $1', [ids.product])).toEqual(
        [],
      );
      expect(await idsOf(client, 'SELECT product_id AS id FROM home_section_products')).toEqual([]);
    });
  });

  it('hides a section product again once the section is unpublished', async () => {
    await inFixture(async (client) => {
      await client.query(`UPDATE home_sections SET is_published = false WHERE id = $1`, [
        ids.section,
      ]);
      await setMode(client, 'public');
      expect(await idsOf(client, 'SELECT product_id AS id FROM home_section_products')).toEqual([]);
    });
  });

  it('deleting a section takes its product rows with it', async () => {
    await inFixture(async (client) => {
      await client.query('DELETE FROM home_sections WHERE id = $1', [ids.section]);
      const { rows } = await client.query<{ count: string }>(
        'SELECT count(*) FROM home_section_products WHERE section_id = $1',
        [ids.section],
      );
      expect(rows[0]?.count).toBe('0');
    });
  });
});

describe('home_sections constraints', () => {
  it('limits display type, selection mode, item cap and title', async () => {
    await inFixture(async (client) => {
      const insert = `INSERT INTO home_sections (title, display_type, max_items, selection_mode)
                      VALUES ($1, $2, $3, $4)`;
      expect(await codeOf(client, insert, ['ok', 'GRID', 5, 'MANUAL'])).toBe(CHECK_VIOLATION);
      expect(await codeOf(client, insert, ['ok', 'FLASH_SALE', 5, 'AUTO'])).toBe(CHECK_VIOLATION);
      expect(await codeOf(client, insert, ['ok', 'BRAND_LIST', 0, 'MANUAL'])).toBe(CHECK_VIOLATION);
      expect(await codeOf(client, insert, ['ok', 'BRAND_LIST', 51, 'MANUAL'])).toBe(
        CHECK_VIOLATION,
      );
      expect(await codeOf(client, insert, ['   ', 'CAROUSEL', 5, 'MANUAL'])).toBe(CHECK_VIOLATION);
      expect(await codeOf(client, insert, ['ok', 'BRAND_LIST', 8, 'MANUAL'])).toBe('NO_ERROR');
    });
  });

  it('keeps one row per product in a section', async () => {
    await inFixture(async (client) => {
      expect(
        await codeOf(
          client,
          `INSERT INTO home_section_products (section_id, product_id) VALUES ($1, $2)`,
          [ids.section, ids.product],
        ),
      ).toBe('23505');
    });
  });
});
