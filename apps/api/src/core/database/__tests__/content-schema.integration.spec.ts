import { randomUUID } from 'node:crypto';

import { Pool, type PoolClient } from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { getEnv } from '@/config/index.js';

const tables = ['banners', 'stories'] as const;
type TableName = (typeof tables)[number];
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
  variant: randomUUID(),
  campaign: randomUUID(),
  row: randomUUID(),
};
let pool: Pool;
function fixtureScope() {
  return `id = '${ids.row}'`;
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

async function insertRow(client: PoolClient, table: TableName) {
  if (table === 'banners')
    return client.query(
      `INSERT INTO banners
    (id, title, desktop_asset_id, starts_at) VALUES ($1, 'Hero', $2, '2040-01-01T00:00:00Z') RETURNING id`,
      [ids.row, ids.image],
    );
  return client.query(
    `INSERT INTO stories
    (id, title, slug, excerpt, body, cover_asset_id) VALUES
    ($1, 'Story', $1::uuid::text, 'Excerpt', '# Markdown', $2) RETURNING id`,
    [ids.row, ids.image],
  );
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

describe('Phase 2C schema: RLS and privileges', () => {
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
          (await client.query(`SELECT id FROM ${table} WHERE ${fixtureScope()}`)).rows.length,
        ).toBeGreaterThan(0);
        expect(
          (
            await client.query(
              `UPDATE ${table} SET updated_at = updated_at WHERE ${fixtureScope()}`,
            )
          ).rowCount,
        ).toBeGreaterThan(0);
      });
    });
    it.each(['public', 'customer', 'visitor', 'vendorA', 'vendorB', ''])(
      '%s cannot read or update',
      async (mode) => {
        await inFixture(async (client) => {
          await insertRow(client, table);
          await setContext(client, mode);
          expect(
            (await client.query(`SELECT id FROM ${table} WHERE ${fixtureScope()}`)).rows,
          ).toEqual([]);
          expect(
            (
              await client.query(
                `UPDATE ${table} SET updated_at = updated_at WHERE ${fixtureScope()}`,
              )
            ).rowCount,
          ).toBe(0);
        });
      },
    );
    it.each(['public', 'customer', 'visitor', 'vendorA', 'vendorB', ''])(
      '%s cannot insert',
      async (mode) => {
        await expect(
          inFixture(async (client) => {
            await setContext(client, mode);
            await insertRow(client, table);
          }),
        ).rejects.toMatchObject({ code: '42501' });
      },
    );
    it('runtime admin cannot hard-delete', async () => {
      await expect(
        inFixture(async (client) => {
          await insertRow(client, table);
          await client.query(`DELETE FROM ${table} WHERE ${fixtureScope()}`);
        }),
      ).rejects.toMatchObject({ code: '42501' });
    });
  });
});

describe('Updated timestamps', () => {
  it.each(tables)('%s uses statement time on UPDATE', async (table) => {
    await inFixture(async (client) => {
      await insertRow(client, table);
      const result = await client.query(`UPDATE ${table} SET updated_at = '2000-01-01T00:00:00Z'
     WHERE ${fixtureScope()} RETURNING updated_at = statement_timestamp() AS matched`);
      expect(result.rows).toEqual([{ matched: true }]);
    });
  });
});
const invalidCases = [
  ['banners', "title = ' '", '23514'],
  ['banners', "status = 'INVALID'", '23514'],
  ['banners', "status = 'PUBLISHED'", '23514'],
  ['banners', 'deleted_at = now()', '23514'],
  ['stories', "title = ' '", '23514'],
  ['stories', "status = 'INVALID'", '23514'],
  ['stories', "status = 'PUBLISHED'", '23514'],
  ['stories', 'deleted_at = now()', '23514'],
  ['banners', 'sort_order = -1', '23514'],
  ['banners', "placement = 'OTHER'", '23514'],
  ['banners', 'ends_at = starts_at', '23514'],
  ['banners', "ends_at = starts_at - interval '1 second'", '23514'],
  ['banners', 'desktop_asset_id = NULL', '23502'],
  ['banners', "cta_label = 'Open'", '23514'],
  ['banners', "cta_label = '', target_type = 'CATALOG', target_value = '{}'::jsonb", '23514'],
  ['banners', "cta_label = 'Open', target_type = 'URL', target_value = '{}'::jsonb", '23514'],
  ['stories', "slug = 'INVALID SLUG'", '23514'],
  ['stories', "excerpt = ' '", '23514'],
  ['stories', "body = ' '", '23514'],
  ['stories', 'featured_sort_order = -1', '23514'],
  ['banners', "desktop_asset_id = '00000000-0000-0000-0000-000000000000'", '23503'],
  ['banners', "mobile_asset_id = '00000000-0000-0000-0000-000000000000'", '23503'],
  ['stories', "cover_asset_id = '00000000-0000-0000-0000-000000000000'", '23503'],
  ['stories', "vendor_id = '00000000-0000-0000-0000-000000000000'", '23503'],
  ['stories', "province_id = '00000000-0000-0000-0000-000000000000'", '23503'],
  ['banners', "cta_label = 'Open', target_type = 'CATALOG', target_value = '[]'::jsonb", '23514'],
  [
    'banners',
    "cta_label = 'Open', target_type = 'CATALOG', target_value = '\"text\"'::jsonb",
    '23514',
  ],
  ['banners', "cta_label = 'Open', target_type = 'CATALOG', target_value = 'null'::jsonb", '23514'],
] as const;
describe('Database constraints', () => {
  it.each(invalidCases)('%s rejects %s', async (table, assignment, code) => {
    await expect(
      inFixture(async (client) => {
        await insertRow(client, table);
        await client.query(`UPDATE ${table} SET ${assignment} WHERE ${fixtureScope()}`);
      }),
    ).rejects.toMatchObject({ code });
  });
});

describe('Valid content and optional fields', () => {
  it('allows a banner without mobile image, CTA or end date', async () => {
    await inFixture(async (client) => {
      await insertRow(client, 'banners');
      const result = await client.query(
        `SELECT mobile_asset_id, cta_label, target_type,
        target_value, ends_at FROM banners WHERE id = $1`,
        [ids.row],
      );
      expect(result.rows).toEqual([
        {
          mobile_asset_id: null,
          cta_label: null,
          target_type: null,
          target_value: null,
          ends_at: null,
        },
      ]);
    });
  });
  it.each(['PRODUCT', 'VENDOR', 'STORY', 'CATEGORY', 'CATALOG'])(
    'accepts a %s CTA object at the storage boundary',
    async (type) => {
      await inFixture(async (client) => {
        await insertRow(client, 'banners');
        const payloads: Record<string, object> = {
          PRODUCT: { productSlug: 'product' },
          VENDOR: { vendorSlug: 'vendor' },
          STORY: { storySlug: 'story' },
          CATEGORY: { categorySlug: 'category' },
          CATALOG: { ocopStarRating: 5, isFeatured: true },
        };
        expect(
          (
            await client.query(
              `UPDATE banners SET cta_label = 'Open', target_type = $1,
          target_value = $2::jsonb WHERE id = $3`,
              [type, JSON.stringify(payloads[type]), ids.row],
            )
          ).rowCount,
        ).toBe(1);
      });
    },
  );
  it('allows an editorial story without vendor or province', async () => {
    await inFixture(async (client) => {
      await insertRow(client, 'stories');
      expect(
        (await client.query('SELECT vendor_id, province_id FROM stories WHERE id = $1', [ids.row]))
          .rows,
      ).toEqual([{ vendor_id: null, province_id: null }]);
    });
  });
  it('allows valid vendor and province references', async () => {
    await inFixture(async (client) => {
      await insertRow(client, 'stories');
      expect(
        (
          await client.query('UPDATE stories SET vendor_id = $1, province_id = $2 WHERE id = $3', [
            ids.vendorA,
            ids.province,
            ids.row,
          ])
        ).rowCount,
      ).toBe(1);
    });
  });
  it('rejects a duplicate story slug', async () => {
    await expect(
      inFixture(async (client) => {
        await insertRow(client, 'stories');
        await client.query(
          `INSERT INTO stories (title, slug, excerpt, body, cover_asset_id)
        VALUES ('Duplicate', $1, 'Excerpt', 'Body', $2)`,
          [ids.row, ids.image],
        );
      }),
    ).rejects.toMatchObject({ code: '23505', constraint: 'uq_stories_slug' });
  });
  it.each(tables)('%s supports publication and archival', async (table) => {
    await inFixture(async (client) => {
      await insertRow(client, table);
      expect(
        (
          await client.query(`UPDATE ${table} SET status = 'PUBLISHED', published_at = now()
        WHERE ${fixtureScope()}`)
        ).rowCount,
      ).toBe(1);
      expect(
        (
          await client.query(`UPDATE ${table} SET status = 'ARCHIVED', deleted_at = now()
        WHERE ${fixtureScope()}`)
        ).rowCount,
      ).toBe(1);
    });
  });
});
