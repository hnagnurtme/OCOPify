import { randomUUID } from 'node:crypto';

import { Pool, type PoolClient } from 'pg';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

import { getEnv } from '@/config/index.js';

const tables = ['flash_sales', 'flash_sale_products'] as const;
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
  await client.query(
    `INSERT INTO product_variants (id, product_id, vendor_id, sku, name, price_minor)
    VALUES ($1, $2, $3, 'fixture-sku', 'Pack', 100000)`,
    [ids.variant, ids.productA, ids.vendorA],
  );
  await client.query(
    `INSERT INTO flash_sales (id, name, slug, starts_at, ends_at)
    VALUES ($1, 'Fixture', $1::uuid::text, '2040-01-01T00:00:00Z', '2040-01-01T02:00:00Z')`,
    [ids.campaign],
  );
}

async function insertRow(client: PoolClient, table: TableName) {
  if (table === 'flash_sales')
    return client.query(
      `INSERT INTO flash_sales
    (id, name, slug, starts_at, ends_at) VALUES ($1, 'Campaign', $1::uuid::text,
    '2040-01-01T01:00:00Z', '2040-01-01T03:00:00Z') RETURNING id`,
      [ids.row],
    );
  return client.query(
    `INSERT INTO flash_sale_products
    (id, flash_sale_id, variant_id, price_minor) VALUES ($1, $2, $3, 50000) RETURNING id`,
    [ids.row, ids.campaign, ids.variant],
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
  ['flash_sales', "name = ' '", '23514'],
  ['flash_sales', "slug = 'BAD SLUG'", '23514'],
  ['flash_sales', "status = 'INVALID'", '23514'],
  ['flash_sales', 'ends_at = starts_at', '23514'],
  ['flash_sales', "ends_at = starts_at - interval '1 second'", '23514'],
  ['flash_sales', "status = 'PUBLISHED'", '23514'],
  ['flash_sales', 'deleted_at = now()', '23514'],
  ['flash_sale_products', 'price_minor = 0', '23514'],
  ['flash_sale_products', 'price_minor = -1', '23514'],
  ['flash_sale_products', 'price_minor = 9007199254740992', '23514'],
  ['flash_sale_products', "currency_code = 'USD'", '23514'],
  ['flash_sale_products', 'sort_order = -1', '23514'],
  ['flash_sale_products', "variant_id = '00000000-0000-0000-0000-000000000000'", '23503'],
  ['flash_sale_products', "flash_sale_id = '00000000-0000-0000-0000-000000000000'", '23503'],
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

async function publish(client: PoolClient, id: string) {
  return client.query(
    `UPDATE flash_sales SET status = 'PUBLISHED', published_at = now()
    WHERE id = $1`,
    [id],
  );
}

describe('Campaign schedules and associations', () => {
  it('allows overlapping drafts but rejects overlapping published campaigns', async () => {
    await expect(
      inFixture(async (client) => {
        await insertRow(client, 'flash_sales');
        await publish(client, ids.campaign);
        await publish(client, ids.row);
      }),
    ).rejects.toMatchObject({ code: '23P01', constraint: 'ex_flash_sales_published_schedule' });
  });
  it('allows adjacent published intervals', async () => {
    await inFixture(async (client) => {
      await insertRow(client, 'flash_sales');
      await client.query(
        `UPDATE flash_sales SET starts_at = '2040-01-01T02:00:00Z'
        WHERE id = $1`,
        [ids.row],
      );
      await publish(client, ids.campaign);
      expect((await publish(client, ids.row)).rowCount).toBe(1);
    });
  });
  it('rejects a schedule update that overlaps another published campaign', async () => {
    await expect(
      inFixture(async (client) => {
        await insertRow(client, 'flash_sales');
        await client.query(
          `UPDATE flash_sales SET starts_at = '2040-01-01T02:00:00Z'
        WHERE id = $1`,
          [ids.row],
        );
        await publish(client, ids.campaign);
        await publish(client, ids.row);
        await client.query(
          `UPDATE flash_sales SET starts_at = '2040-01-01T01:00:00Z'
        WHERE id = $1`,
          [ids.row],
        );
      }),
    ).rejects.toMatchObject({ code: '23P01' });
  });
  it('releases the schedule after archiving a campaign', async () => {
    await inFixture(async (client) => {
      await insertRow(client, 'flash_sales');
      await publish(client, ids.campaign);
      await client.query(
        `UPDATE flash_sales SET status = 'ARCHIVED', deleted_at = now()
        WHERE id = $1`,
        [ids.campaign],
      );
      expect((await publish(client, ids.row)).rowCount).toBe(1);
    });
  });
  it('rejects duplicate slugs', async () => {
    await expect(
      inFixture(async (client) => {
        await insertRow(client, 'flash_sales');
        await client.query('UPDATE flash_sales SET slug = $1 WHERE id = $2', [
          ids.campaign,
          ids.row,
        ]);
      }),
    ).rejects.toMatchObject({ code: '23505', constraint: 'uq_flash_sales_slug' });
  });
  it('rejects duplicate live campaign/variant pairs', async () => {
    await expect(
      inFixture(async (client) => {
        await insertRow(client, 'flash_sale_products');
        await client.query(
          `INSERT INTO flash_sale_products (flash_sale_id, variant_id, price_minor)
        VALUES ($1, $2, 40000)`,
          [ids.campaign, ids.variant],
        );
      }),
    ).rejects.toMatchObject({ code: '23505', constraint: 'uq_flash_sale_products_live_variant' });
  });
  it('can re-add an archived campaign/variant pair', async () => {
    await inFixture(async (client) => {
      await insertRow(client, 'flash_sale_products');
      await client.query('UPDATE flash_sale_products SET deleted_at = now() WHERE id = $1', [
        ids.row,
      ]);
      expect(
        (
          await client.query(
            `INSERT INTO flash_sale_products (flash_sale_id, variant_id, price_minor)
        VALUES ($1, $2, 40000) RETURNING id`,
            [ids.campaign, ids.variant],
          )
        ).rowCount,
      ).toBe(1);
    });
  });
  it('allows the same variant in a different campaign', async () => {
    await inFixture(async (client) => {
      await insertRow(client, 'flash_sale_products');
      await insertRow(client, 'flash_sales');
      expect(
        (
          await client.query(
            `INSERT INTO flash_sale_products (flash_sale_id, variant_id, price_minor)
        VALUES ($1, $2, 40000) RETURNING id`,
            [ids.row, ids.variant],
          )
        ).rowCount,
      ).toBe(1);
    });
  });
});

it('only one concurrent overlapping publication can commit', async () => {
  const env = getEnv();
  const concurrentPool = new Pool({ connectionString: env.DATABASE_URL, max: 2 });
  // Administrative connection is used only to delete committed fixture IDs.
  const cleanupPool = new Pool({ connectionString: env.MIGRATION_DATABASE_URL, max: 1 });
  const firstId = randomUUID();
  const secondId = randomUUID();
  const first = await concurrentPool.connect();
  const second = await concurrentPool.connect();
  let pending: Promise<unknown> | undefined;
  try {
    for (const client of [first, second]) {
      await client.query('BEGIN');
      await client.query("SET LOCAL lock_timeout = '5s'");
      await setContext(client, 'admin');
    }
    const insert = `INSERT INTO flash_sales
      (id, name, slug, starts_at, ends_at, status, published_at)
      VALUES ($1, 'Concurrent fixture', $1::uuid::text,
        '2041-01-01T00:00:00Z', '2041-01-01T01:00:00Z', 'PUBLISHED', now())`;
    await first.query(insert, [firstId]);
    const pid = await second.query<{ pid: number }>('SELECT pg_backend_pid() AS pid');
    const secondPid = pid.rows[0]?.pid;
    expect(secondPid).toBeTypeOf('number');
    // Attach rejection handling immediately while the second connection waits on the first.
    pending = second.query(insert, [secondId]).then(
      () => ({ succeeded: true }),
      (error: unknown) => error,
    );
    await vi.waitFor(
      async () => {
        const result = await first.query<{ blocked: boolean }>(
          'SELECT pg_backend_pid() = ANY(pg_blocking_pids($1)) AS blocked',
          [secondPid],
        );
        expect(result.rows).toEqual([{ blocked: true }]);
      },
      { timeout: 2000, interval: 10 },
    );
    await first.query('COMMIT');
    expect(await pending).toMatchObject({
      code: '23P01',
      constraint: 'ex_flash_sales_published_schedule',
    });
    await first.query('BEGIN');
    await setContext(first, 'admin');
    const result = await first.query('SELECT id FROM flash_sales WHERE id = ANY($1::uuid[])', [
      [firstId, secondId],
    ]);
    expect(result.rows).toEqual([{ id: firstId }]);
  } finally {
    try {
      await first.query('ROLLBACK');
      await pending;
      await second.query('ROLLBACK');
      await cleanupPool.query('DELETE FROM public.flash_sales WHERE id = ANY($1::uuid[])', [
        [firstId, secondId],
      ]);
    } finally {
      first.release();
      second.release();
      await Promise.all([cleanupPool.end(), concurrentPool.end()]);
    }
  }
});
