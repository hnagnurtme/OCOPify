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
type ProductTable = (typeof tables)[number];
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

function fixtureScope(table: ProductTable | 'vendors') {
  if (table === 'vendors') return `id IN ('${ids.vendorA}', '${ids.vendorB}')`;
  if (table === 'products') return `vendor_id IN ('${ids.vendorA}', '${ids.vendorB}')`;
  return `product_id IN ('${ids.productA}', '${ids.productB}')`;
}

/*
 * Modes that must see nothing on `table`. DR-0012 gave the four tables a
 * `vendor` branch, so the vendor that owns the fixture rows is excluded; every
 * child row in the fixture belongs to Product A, so vendorB stays denied on
 * them, while on `products` vendorB owns Product B and is covered by the
 * cross-vendor assertion instead.
 */
function deniedModes(table: ProductTable): string[] {
  const base = ['public', 'customer', 'visitor', ''];
  return table === 'products' ? base : [...base, 'vendorB'];
}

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
     visibility, status, width, height, vendor_id) VALUES
    ($1, $1::uuid::text, 'image.webp', 'image/webp', 100, $3, 'PUBLIC', 'PUBLISHED', 10, 10, $4),
    ($2, $2::uuid::text, 'proof.pdf', 'application/pdf', 100, $3, 'PRIVATE', 'VERIFIED', NULL, NULL, NULL)`,
    [ids.image, ids.document, ids.user, ids.vendorA],
  );
  await client.query(
    `INSERT INTO products
    (id, vendor_id, category_id, origin_province_id, name, slug) VALUES
    ($1, $3, $5, $6, 'Product A', $1::uuid::text),
    ($2, $4, $5, $6, 'Product B', $2::uuid::text)`,
    [ids.productA, ids.productB, ids.vendorA, ids.vendorB, ids.category, ids.province],
  );
}

async function insertRow(client: PoolClient, table: ProductTable) {
  const key = randomUUID();
  switch (table) {
    case 'products':
      return client.query(
        `INSERT INTO products (vendor_id, category_id, origin_province_id, name, slug)
        VALUES ($1, $2, $3, 'Product', $4) RETURNING id`,
        [ids.vendorA, ids.category, ids.province, key],
      );
    case 'product_variants':
      return client.query(
        `INSERT INTO product_variants (product_id, vendor_id, sku, name, price_minor)
        VALUES ($1, $2, $3, 'Pack', 50000) RETURNING id`,
        [ids.productA, ids.vendorA, key],
      );
    case 'product_images':
      return client.query(
        `INSERT INTO product_images (product_id, asset_id)
        VALUES ($1, $2) RETURNING id`,
        [ids.productA, ids.image],
      );
    case 'product_certifications':
      return client.query(
        `INSERT INTO product_certifications
        (product_id, vendor_id, star_rating, certificate_number, issuing_authority,
         issued_at, expires_at, document_asset_id)
        VALUES ($1, $2, 5, $3, 'Authority', '2025-01-01T00:00:00Z', '2028-01-01T00:00:00Z', $4) RETURNING id`,
        [ids.productA, ids.vendorA, key, ids.document],
      );
  }
}

// Each test seeds and rolls back on the runtime connection; no committed fixtures or privileged cleanup.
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

describe('Product schema: RLS and privileges', () => {
  it.each(tables)('%s has forced RLS and exactly one runtime policy', async (table) => {
    const result = await pool.query(
      `SELECT c.relrowsecurity, c.relforcerowsecurity,
      pg_get_userbyid(c.relowner) AS owner,
      (SELECT count(*)::int FROM pg_policy p WHERE p.polrelid = c.oid) AS policies
      FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
      WHERE n.nspname = 'public' AND c.relname = $1`,
      [table],
    );
    expect(result.rows).toEqual([
      {
        relrowsecurity: true,
        relforcerowsecurity: true,
        owner: 'boilerplate_owner',
        policies: 1,
      },
    ]);
  });

  describe.each(tables)('%s access', (table) => {
    it('admin can insert, read and update', async () => {
      await inFixture(async (client) => {
        expect((await insertRow(client, table)).rowCount).toBe(1);
        expect(
          (await client.query(`SELECT id FROM ${table} WHERE ${fixtureScope(table)}`)).rows.length,
        ).toBeGreaterThan(0);
        expect(
          (
            await client.query(
              `UPDATE ${table} SET updated_at = updated_at WHERE ${fixtureScope(table)}`,
            )
          ).rowCount,
        ).toBeGreaterThan(0);
      });
    });
    /*
     * Since DR-0012 the four tables carry a `vendor` branch, so the owning
     * vendor is no longer in this list — it is asserted separately below.
     * The fixture's child rows all hang off Product A, which is why vendorB is
     * denied on them and the `products` row list is checked per vendor.
     */
    it.each(deniedModes(table))('%s cannot read or update', async (mode) => {
      await inFixture(async (client) => {
        await insertRow(client, table);
        await setContext(client, mode);
        expect(
          (await client.query(`SELECT id FROM ${table} WHERE ${fixtureScope(table)}`)).rows,
        ).toEqual([]);
        expect(
          (
            await client.query(
              `UPDATE ${table} SET updated_at = updated_at WHERE ${fixtureScope(table)}`,
            )
          ).rowCount,
        ).toBe(0);
      });
    });
    it.each(deniedModes(table))('%s cannot insert', async (mode) => {
      await expect(
        inFixture(async (client) => {
          await setContext(client, mode);
          await insertRow(client, table);
        }),
      ).rejects.toMatchObject({ code: '42501' });
    });
    it('the owning vendor reads and updates its own rows', async () => {
      await inFixture(async (client) => {
        await insertRow(client, table);
        await setContext(client, 'vendorA');
        expect(
          (await client.query(`SELECT id FROM ${table} WHERE ${fixtureScope(table)}`)).rows.length,
        ).toBeGreaterThan(0);
        expect(
          (
            await client.query(
              `UPDATE ${table} SET updated_at = updated_at WHERE ${fixtureScope(table)}`,
            )
          ).rowCount,
        ).toBeGreaterThan(0);
      });
    });
    /*
     * Inserted with no row seeded first: product_images has
     * uq_product_images_live_asset, so a second row for the same asset is a
     * duplicate rather than an authorization failure, and asserting on it
     * would test the wrong constraint.
     */
    it('the owning vendor inserts its own row', async () => {
      await inFixture(async (client) => {
        await setContext(client, 'vendorA');
        expect((await insertRow(client, table)).rowCount).toBe(1);
      });
    });
    it('one vendor never sees the other vendor rows', async () => {
      await inFixture(async (client) => {
        await insertRow(client, table);
        await setContext(client, 'vendorA');
        const mine = (
          await client.query<{ id: string }>(`SELECT id FROM ${table} WHERE ${fixtureScope(table)}`)
        ).rows;
        await setContext(client, 'vendorB');
        const theirs = (
          await client.query<{ id: string }>(`SELECT id FROM ${table} WHERE ${fixtureScope(table)}`)
        ).rows;

        const overlap = mine.filter((row) => theirs.some((other) => other.id === row.id));
        expect(overlap).toEqual([]);
      });
    });
    it('runtime admin cannot hard-delete', async () => {
      await expect(
        inFixture(async (client) => {
          await insertRow(client, table);
          await client.query(`DELETE FROM ${table} WHERE ${fixtureScope(table)}`);
        }),
      ).rejects.toMatchObject({ code: '42501' });
    });
  });
});

const invalidCases = [
  ['products', "status = 'INVALID'", '23514'],
  ['products', "name = ' '", '23514'],
  ['products', "slug = 'Invalid Slug'", '23514'],
  ['products', 'featured_sort_order = -1', '23514'],
  ['products', "status = 'PUBLISHED'", '23514'],
  ['products', 'deleted_at = now()', '23514'],
  ['products', `slug = '${ids.productA}'`, '23505'],
  ['products', `category_id = '${randomUUID()}'`, '23503'],
  ['product_variants', `vendor_id = '${ids.vendorB}'`, '23503'],
  ['product_variants', "sku = ' '", '23514'],
  ['product_variants', 'price_minor = -1', '23514'],
  ['product_variants', 'price_minor = 9007199254740992', '23514'],
  ['product_variants', "currency_code = 'USD'", '23514'],
  ['product_variants', 'is_default = true', '23514'],
  ['product_variants', 'is_active = true, deleted_at = now()', '23514'],
  ['product_images', 'sort_order = -1', '23514'],
  ['product_images', `asset_id = '${randomUUID()}'`, '23503'],
  ['product_images', `product_id = '${randomUUID()}'`, '23503'],
  ['product_certifications', `vendor_id = '${ids.vendorB}'`, '23503'],
  ['product_certifications', 'star_rating = 2', '23514'],
  ['product_certifications', 'star_rating = 6', '23514'],
  ['product_certifications', 'expires_at = issued_at', '23514'],
  ['product_certifications', "expires_at = issued_at - interval '1 day'", '23514'],
  ['product_certifications', "status = 'VERIFIED'", '23514'],
  ['product_certifications', 'is_current = true', '23514'],
  ['product_certifications', `document_asset_id = '${randomUUID()}'`, '23503'],
] as const;

describe('Product schema: integrity', () => {
  it.each(invalidCases)('%s rejects %s', async (table, assignment, code) => {
    await expect(
      inFixture(async (client) => {
        await insertRow(client, table);
        await client.query(`UPDATE ${table} SET ${assignment} WHERE ${fixtureScope(table)}`);
      }),
    ).rejects.toMatchObject({ code });
  });

  it('SKU must be unique within one vendor', async () => {
    await expect(
      inFixture(async (client) => {
        await insertRow(client, 'product_variants');
        await insertRow(client, 'product_variants');
        await client.query(
          `UPDATE product_variants SET sku = 'same-sku' WHERE ${fixtureScope('product_variants')}`,
        );
      }),
    ).rejects.toMatchObject({ code: '23505' });
  });

  it('different vendors can use the same SKU and have their own default variant', async () => {
    await inFixture(async (client) => {
      const result = await client.query(
        `INSERT INTO product_variants
        (product_id, vendor_id, sku, name, price_minor, is_active, is_default) VALUES
        ($1, $3, 'same-sku', 'Pack', 50000, true, true),
        ($2, $4, 'same-sku', 'Pack', 50000, true, true) RETURNING id`,
        [ids.productA, ids.productB, ids.vendorA, ids.vendorB],
      );
      expect(result.rowCount).toBe(2);
    });
  });

  it('rejects two active defaults for one product', async () => {
    await expect(
      inFixture(async (client) => {
        await insertRow(client, 'product_variants');
        await insertRow(client, 'product_variants');
        await client.query(
          `UPDATE product_variants SET is_active = true, is_default = true WHERE ${fixtureScope('product_variants')}`,
        );
      }),
    ).rejects.toMatchObject({ code: '23505' });
  });

  it('rejects duplicate live image links', async () => {
    await expect(
      inFixture(async (client) => {
        await insertRow(client, 'product_images');
        await insertRow(client, 'product_images');
      }),
    ).rejects.toMatchObject({ code: '23505' });
  });

  it('allows linking an image again after archiving the old link', async () => {
    await inFixture(async (client) => {
      await insertRow(client, 'product_images');
      await client.query(
        `UPDATE product_images SET deleted_at = now() WHERE ${fixtureScope('product_images')}`,
      );
      expect((await insertRow(client, 'product_images')).rowCount).toBe(1);
    });
  });

  it('rejects two current certifications', async () => {
    await expect(
      inFixture(async (client) => {
        await insertRow(client, 'product_certifications');
        await insertRow(client, 'product_certifications');
        await client.query(
          `UPDATE product_certifications SET status = 'VERIFIED',
        verified_by_user_id = $1, verified_at = now(), is_current = true WHERE ${fixtureScope('product_certifications')}`,
          [ids.user],
        );
      }),
    ).rejects.toMatchObject({ code: '23505' });
  });

  it('can replace the current certification atomically', async () => {
    await inFixture(async (client) => {
      await insertRow(client, 'product_certifications');
      await client.query(
        `UPDATE product_certifications SET status = 'VERIFIED',
        verified_by_user_id = $1, verified_at = now(), is_current = true WHERE ${fixtureScope('product_certifications')}`,
        [ids.user],
      );
      await client.query(
        `UPDATE product_certifications SET status = 'REVOKED', is_current = false WHERE ${fixtureScope('product_certifications')}`,
      );
      await insertRow(client, 'product_certifications');
      await client.query(
        `UPDATE product_certifications SET status = 'VERIFIED',
        verified_by_user_id = $1, verified_at = now(), is_current = true WHERE status = 'PENDING' AND ${fixtureScope('product_certifications')}`,
        [ids.user],
      );
      expect(
        (
          await client.query(
            `SELECT id FROM product_certifications WHERE is_current AND ${fixtureScope('product_certifications')}`,
          )
        ).rowCount,
      ).toBe(1);
    });
  });

  it.each([...tables, 'vendors'] as const)(
    '%s updates its timestamp automatically',
    async (table) => {
      await inFixture(async (client) => {
        if (table !== 'vendors') await insertRow(client, table);
        const result = await client.query<{ isCurrent: boolean }>(`UPDATE ${table}
        SET updated_at = '2000-01-01T00:00:00Z' WHERE ${fixtureScope(table)}
        RETURNING updated_at = statement_timestamp() AS "isCurrent"`);
        expect(result.rows.length).toBeGreaterThan(0);
        expect(result.rows.every((row) => row.isCurrent)).toBe(true);
      });
    },
  );

  it('keeps legacy vendor creation compatible with nullable profile fields', async () => {
    await inFixture(async (client) => {
      const result = await client.query(
        `SELECT description, logo_asset_id, cover_asset_id,
        province_id, is_featured, featured_sort_order FROM vendors WHERE id = $1`,
        [ids.vendorA],
      );
      expect(result.rows).toEqual([
        {
          description: null,
          logo_asset_id: null,
          cover_asset_id: null,
          province_id: null,
          is_featured: false,
          featured_sort_order: 0,
        },
      ]);
    });
  });
});
