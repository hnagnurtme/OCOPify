import { randomUUID } from 'node:crypto';

import { Pool, type PoolClient, type QueryResult } from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { getEnv } from '@/config/index.js';
import type { AccessContext } from '@/core/database/request-context.js';

const tableNames = [
  'media_assets',
  'categories',
  'regions',
  'provinces',
  'wards',
  'banks',
] as const;

const ids = {
  user: randomUUID(),
  publicAsset: randomUUID(),
  privateAsset: randomUUID(),
  activeRegion: randomUUID(),
  inactiveRegion: randomUUID(),
  activeProvince: randomUUID(),
  hiddenProvince: randomUUID(),
  activeCategory: randomUUID(),
  inactiveCategory: randomUUID(),
  activeWard: randomUUID(),
  hiddenWard: randomUUID(),
  activeBank: randomUUID(),
  inactiveBank: randomUUID(),
};

const visibilityCases = [
  {
    table: 'media_assets',
    visibleId: ids.publicAsset,
    hiddenId: ids.privateAsset,
  },
  {
    table: 'regions',
    visibleId: ids.activeRegion,
    hiddenId: ids.inactiveRegion,
  },
  {
    table: 'provinces',
    visibleId: ids.activeProvince,
    hiddenId: ids.hiddenProvince,
  },
  {
    table: 'categories',
    visibleId: ids.activeCategory,
    hiddenId: ids.inactiveCategory,
  },
  /*
   * The hidden ward is active itself and hangs off an inactive province, which
   * is the case the policy's EXISTS clause exists for: a province switched off
   * must not leave its wards readable.
   */
  {
    table: 'wards',
    visibleId: ids.activeWard,
    hiddenId: ids.hiddenWard,
  },
  {
    table: 'banks',
    visibleId: ids.activeBank,
    hiddenId: ids.inactiveBank,
  },
] as const;

let appPool: Pool;
let ownerPool: Pool;

const cleanupTasks: (() => Promise<void>)[] = [];

async function withContext<T>(
  context: AccessContext,
  fn: (client: PoolClient) => Promise<T>,
): Promise<T> {
  const client = await appPool.connect();

  try {
    await client.query('BEGIN');

    await client.query(
      `SELECT
        set_config('app.access_mode', $1, true),
        set_config('app.vendor_id', $2, true),
        set_config('app.user_id', $3, true),
        set_config('app.visitor_id', $4, true)`,
      [
        context.accessMode,
        context.accessMode === 'vendor' ? context.vendorId : '',
        context.accessMode === 'customer' ? context.userId : '',
        context.accessMode === 'visitor' ? context.visitorId : '',
      ],
    );

    return await fn(client);
  } finally {
    try {
      await client.query('ROLLBACK');
    } finally {
      client.release();
    }
  }
}

type CatalogTableName = (typeof tableNames)[number];

async function insertValidRow(
  client: PoolClient,
  table: CatalogTableName,
): Promise<QueryResult<{ id: string }>> {
  const key = `test-${randomUUID()}`;

  switch (table) {
    case 'media_assets':
      return client.query<{ id: string }>(
        `INSERT INTO media_assets (
          storage_key, original_file_name, mime_type, size_bytes, created_by_user_id
        ) VALUES ($1, 'test.pdf', 'application/pdf', 100, $2) RETURNING id`,
        [key, ids.user],
      );
    case 'categories':
      return client.query<{ id: string }>(
        `INSERT INTO categories (name, slug)
         VALUES ('Test category', $1) RETURNING id`,
        [key],
      );
    case 'regions':
      return client.query<{ id: string }>(
        `INSERT INTO regions (code, slug, name)
         VALUES ($1, $1, 'Test region') RETURNING id`,
        [key],
      );
    case 'provinces':
      return client.query<{ id: string }>(
        `INSERT INTO provinces (code, name, region_id)
         VALUES ($1, 'Test province', $2) RETURNING id`,
        [key, ids.activeRegion],
      );
    case 'wards':
      return client.query<{ id: string }>(
        `INSERT INTO wards (code, name, province_id)
         VALUES ($1, 'Test ward', $2) RETURNING id`,
        [key, ids.activeProvince],
      );
    case 'banks':
      return client.query<{ id: string }>(
        `INSERT INTO banks (code, name, short_name)
         VALUES ($1, 'Test bank', 'Testbank') RETURNING id`,
        [key],
      );
  }
}

beforeAll(async () => {
  const env = getEnv();

  appPool = new Pool({
    connectionString: env.DATABASE_URL,
    max: 1,
  });
  cleanupTasks.push(() => appPool.end());

  ownerPool = new Pool({
    connectionString: env.MIGRATION_DATABASE_URL,
    max: 1,
  });
  cleanupTasks.push(() => ownerPool.end());

  const role = await appPool.query(`
    SELECT current_user, rolsuper, rolbypassrls
    FROM pg_roles
    WHERE rolname = current_user
  `);

  expect(role.rows).toEqual([
    {
      current_user: 'boilerplate_app',
      rolsuper: false,
      rolbypassrls: false,
    },
  ]);

  const client = await ownerPool.connect();

  try {
    await client.query('BEGIN');

    await client.query(
      `INSERT INTO users (
        id, email, password_hash, full_name, role
      ) VALUES ($1, $2, 'test-only', 'Catalog fixture', 'PLATFORM_ADMIN')`,
      [ids.user, `catalog-${ids.user}@example.test`],
    );

    await client.query(
      `INSERT INTO media_assets (
        id, storage_key, original_file_name, mime_type,
        size_bytes, width, height, visibility, status, created_by_user_id
      ) VALUES
        ($1, $2, 'public.webp', 'image/webp',
         100, 10, 10, 'PUBLIC', 'PUBLISHED', $5),
        ($3, $4, 'private.pdf', 'application/pdf',
         100, NULL, NULL, 'PRIVATE', 'VERIFIED', $5)`,
      [
        ids.publicAsset,
        `test/${ids.publicAsset}`,
        ids.privateAsset,
        `test/${ids.privateAsset}`,
        ids.user,
      ],
    );

    await client.query(
      `INSERT INTO regions (id, code, slug, name, is_active)
       VALUES
         ($1, $2, $2, 'Active region', true),
         ($3, $4, $4, 'Inactive region', false)`,
      [
        ids.activeRegion,
        `region-${ids.activeRegion}`,
        ids.inactiveRegion,
        `region-${ids.inactiveRegion}`,
      ],
    );

    await client.query(
      `INSERT INTO provinces (id, code, name, region_id, is_active)
       VALUES
         ($1, $2, 'Visible province', $3, true),
         ($4, $5, 'Hidden province', $6, true)`,
      [
        ids.activeProvince,
        `province-${ids.activeProvince}`,
        ids.activeRegion,
        ids.hiddenProvince,
        `province-${ids.hiddenProvince}`,
        ids.inactiveRegion,
      ],
    );

    await client.query(
      `INSERT INTO categories (id, name, slug, is_active)
       VALUES
         ($1, 'Active category', $2, true),
         ($3, 'Inactive category', $4, false)`,
      [
        ids.activeCategory,
        `category-${ids.activeCategory}`,
        ids.inactiveCategory,
        `category-${ids.inactiveCategory}`,
      ],
    );

    await client.query(
      `INSERT INTO wards (id, code, name, province_id, is_active)
       VALUES
         ($1, $2, 'Visible ward', $3, true),
         ($4, $5, 'Ward of a hidden province', $6, true)`,
      [
        ids.activeWard,
        `ward-${ids.activeWard}`,
        ids.activeProvince,
        ids.hiddenWard,
        `ward-${ids.hiddenWard}`,
        ids.hiddenProvince,
      ],
    );

    await client.query(
      `INSERT INTO banks (id, code, name, short_name, is_active)
       VALUES
         ($1, $2, 'Visible bank', 'Visible', true),
         ($3, $4, 'Inactive bank', 'Inactive', false)`,
      [ids.activeBank, `bank-${ids.activeBank}`, ids.inactiveBank, `bank-${ids.inactiveBank}`],
    );

    await client.query('COMMIT');
  } catch (error: unknown) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }

  cleanupTasks.push(async () => {
    await ownerPool.query('DELETE FROM banks WHERE id = ANY($1::uuid[])', [
      [ids.activeBank, ids.inactiveBank],
    ]);

    await ownerPool.query('DELETE FROM wards WHERE id = ANY($1::uuid[])', [
      [ids.activeWard, ids.hiddenWard],
    ]);

    await ownerPool.query('DELETE FROM categories WHERE id = ANY($1::uuid[])', [
      [ids.activeCategory, ids.inactiveCategory],
    ]);

    await ownerPool.query('DELETE FROM provinces WHERE id = ANY($1::uuid[])', [
      [ids.activeProvince, ids.hiddenProvince],
    ]);

    await ownerPool.query('DELETE FROM regions WHERE id = ANY($1::uuid[])', [
      [ids.activeRegion, ids.inactiveRegion],
    ]);

    await ownerPool.query('DELETE FROM media_assets WHERE id = ANY($1::uuid[])', [
      [ids.publicAsset, ids.privateAsset],
    ]);

    await ownerPool.query('DELETE FROM users WHERE id = $1', [ids.user]);
  });
});

afterAll(async () => {
  // Remove fixtures before closing the pools.
  const failures: unknown[] = [];

  for (const cleanup of cleanupTasks.reverse()) {
    try {
      await cleanup();
    } catch (error: unknown) {
      failures.push(error);
    }
  }

  if (failures.length > 0) {
    throw new AggregateError(failures, 'Catalog fixture cleanup failed');
  }
});

describe('catalog schema RLS', () => {
  it.each(visibilityCases)(
    'public only sees eligible rows in $table',
    async ({ table, visibleId, hiddenId }) => {
      const result = await withContext({ accessMode: 'public' }, (client) =>
        client.query<{ id: string }>(
          `SELECT id FROM public.${table}
             WHERE id = ANY($1::uuid[])`,
          [[visibleId, hiddenId]],
        ),
      );

      expect(result.rows).toEqual([{ id: visibleId }]);
    },
  );

  it.each(visibilityCases)(
    'admin can read both fixture rows in $table',
    async ({ table, visibleId, hiddenId }) => {
      const result = await withContext(
        { accessMode: 'admin', reason: 'catalog integration' },
        (client) =>
          client.query(
            `SELECT id FROM public.${table}
             WHERE id = ANY($1::uuid[])`,
            [[visibleId, hiddenId]],
          ),
      );

      expect(result.rows).toHaveLength(2);
    },
  );

  it.each(tableNames)('%s has ENABLE/FORCE RLS and exactly one policy', async (table) => {
    const result = await appPool.query(
      `SELECT
           c.relrowsecurity AS enabled,
           c.relforcerowsecurity AS forced,
           (
             SELECT count(*)::integer
             FROM pg_policy p
             WHERE p.polrelid = c.oid
           ) AS policy_count
         FROM pg_class c
         JOIN pg_namespace n ON n.oid = c.relnamespace
         WHERE n.nspname = 'public' AND c.relname = $1`,
      [table],
    );

    expect(result.rows).toEqual([{ enabled: true, forced: true, policy_count: 1 }]);
  });

  it.each(visibilityCases)('public cannot update $table', async ({ table, visibleId }) => {
    await expect(
      withContext({ accessMode: 'public' }, (client) =>
        client.query(
          `UPDATE public.${table}
               SET updated_at = updated_at
               WHERE id = $1`,
          [visibleId],
        ),
      ),
    ).rejects.toMatchObject({ code: '42501' });
  });

  it.each(visibilityCases)('runtime cannot hard-delete $table', async ({ table, visibleId }) => {
    await expect(
      withContext({ accessMode: 'admin', reason: 'check delete grant' }, (client) =>
        client.query(`DELETE FROM public.${table} WHERE id = $1`, [visibleId]),
      ),
    ).rejects.toMatchObject({ code: '42501' });
  });

  it.each(visibilityCases)(
    'missing context cannot read $table',
    async ({ table, visibleId, hiddenId }) => {
      const result = await appPool.query(
        `SELECT id FROM public.${table}
         WHERE id = ANY($1::uuid[])`,
        [[visibleId, hiddenId]],
      );

      expect(result.rows).toEqual([]);
    },
  );
});

describe('catalog constraints and writes', () => {
  it('rejects self-parent categories', async () => {
    await expect(
      withContext({ accessMode: 'admin', reason: 'constraint test' }, (client) =>
        client.query('UPDATE categories SET parent_id = id WHERE id = $1', [ids.activeCategory]),
      ),
    ).rejects.toMatchObject({ code: '23514' });
  });

  it('rejects publishing a private document', async () => {
    await expect(
      withContext({ accessMode: 'admin', reason: 'constraint test' }, (client) =>
        client.query(
          `UPDATE media_assets
             SET status = 'PUBLISHED'
             WHERE id = $1`,
          [ids.privateAsset],
        ),
      ),
    ).rejects.toMatchObject({ code: '23514' });
  });

  it('rejects negative file sizes', async () => {
    await expect(
      withContext({ accessMode: 'admin', reason: 'constraint test' }, (client) =>
        client.query('UPDATE media_assets SET size_bytes = -1 WHERE id = $1', [ids.privateAsset]),
      ),
    ).rejects.toMatchObject({ code: '23514' });
  });

  it('rejects provinces referencing a missing region', async () => {
    await expect(
      withContext({ accessMode: 'admin', reason: 'constraint test' }, (client) =>
        client.query('UPDATE provinces SET region_id = $1 WHERE id = $2', [
          randomUUID(),
          ids.activeProvince,
        ]),
      ),
    ).rejects.toMatchObject({ code: '23503' });
  });
});

describe('catalog context permissions', () => {
  // These policies authorize by transaction context, not by JWT/membership lookup.
  const deniedActors: { label: string; context: AccessContext }[] = [
    { label: 'customer', context: { accessMode: 'customer', userId: ids.user } },
    { label: 'visitor', context: { accessMode: 'visitor', visitorId: randomUUID() } },
  ];

  describe.each(deniedActors)('$label context', ({ context }) => {
    it.each(visibilityCases)(
      'cannot read $table directly',
      async ({ table, visibleId, hiddenId }) => {
        const result = await withContext(context, (client) =>
          client.query(`SELECT id FROM public.${table} WHERE id = ANY($1::uuid[])`, [
            [visibleId, hiddenId],
          ]),
        );
        expect(result.rows).toEqual([]);
      },
    );

    it.each(visibilityCases)('cannot update $table', async ({ table, visibleId }) => {
      const result = await withContext(context, (client) =>
        client.query(
          `UPDATE public.${table} SET updated_at = updated_at WHERE id = $1 RETURNING id`,
          [visibleId],
        ),
      );
      expect(result.rowCount).toBe(0);
      expect(result.rows).toEqual([]);
    });

    it.each(tableNames)('cannot insert into %s', async (table) => {
      await expect(
        withContext(context, (client) => insertValidRow(client, table)),
      ).rejects.toMatchObject({ code: '42501' });
    });
  });

  /*
   * `vendor` is no longer among the denied actors for four of these tables.
   * Migration 0020 gave the administrative map — regions, provinces, categories
   * — a read-only `vendor` branch, because a cooperative filling in the
   * category of its own product has to be able to list the categories, and
   * `validateReferences` reported every one of them as missing without it.
   *
   * Migration 0025 added the fourth: a shop reads its own assets by
   * `vendor_id`, plus whatever the storefront already shows to anyone, so that
   * a platform-uploaded logo stays visible on the shop's own settings screen.
   * The fixture's eligible row is PUBLIC/PUBLISHED, so it falls in that second
   * branch. Writing is still refused — the WITH CHECK branch only accepts a
   * PENDING, PRIVATE row owned by the shop.
   *
   * Migration 0047 added the fifth: a shop's own payout-bank change request
   * has to read an active bank. Writing stays admin-only.
   *
   * Wards stay closed in vendor mode: they are read through the public
   * onboarding endpoints.
   */
  const vendorReadableTables = [
    'regions',
    'provinces',
    'categories',
    'media_assets',
    'banks',
  ] as const;
  const vendorContext: AccessContext = { accessMode: 'vendor', vendorId: randomUUID() };

  describe('vendor context', () => {
    it.each(visibilityCases)('reads only the eligible row in $table', async (visibilityCase) => {
      const { table, visibleId, hiddenId } = visibilityCase;
      const result = await withContext(vendorContext, (client) =>
        client.query<{ id: string }>(`SELECT id FROM public.${table} WHERE id = ANY($1::uuid[])`, [
          [visibleId, hiddenId],
        ]),
      );

      const isReadable = (vendorReadableTables as readonly string[]).includes(table);
      expect(result.rows).toEqual(isReadable ? [{ id: visibleId }] : []);
    });

    /*
     * Two different refusals, both of them a refusal. On a table the vendor can
     * read, WITH CHECK rejects the write outright (42501). On a table it cannot
     * read, the row is invisible, so the UPDATE matches nothing and reports
     * zero rows. Asserting a single shape here would hide which one happened.
     */
    it.each(visibilityCases)('cannot update $table', async (visibilityCase) => {
      const { table, visibleId } = visibilityCase;
      const update = withContext(vendorContext, (client) =>
        client.query(
          `UPDATE public.${table} SET updated_at = updated_at WHERE id = $1 RETURNING id`,
          [visibleId],
        ),
      );

      if ((vendorReadableTables as readonly string[]).includes(table)) {
        await expect(update).rejects.toMatchObject({ code: '42501' });
        return;
      }

      const result = await update;
      expect(result.rowCount).toBe(0);
      expect(result.rows).toEqual([]);
    });

    it.each(tableNames)('cannot insert into %s', async (table) => {
      await expect(
        withContext(vendorContext, (client) => insertValidRow(client, table)),
      ).rejects.toMatchObject({ code: '42501' });
    });

    it('cannot read a row that is switched off', async () => {
      const result = await withContext(vendorContext, (client) =>
        client.query('SELECT id FROM categories WHERE id = $1', [ids.inactiveCategory]),
      );

      expect(result.rows).toEqual([]);
    });
  });

  it.each(tableNames)('public cannot insert into %s', async (table) => {
    await expect(
      withContext({ accessMode: 'public' }, (client) => insertValidRow(client, table)),
    ).rejects.toMatchObject({ code: '42501' });
  });

  it.each(tableNames)('admin can insert into %s', async (table) => {
    const result = await withContext(
      { accessMode: 'admin', reason: 'catalog insert permission test' },
      (client) => insertValidRow(client, table),
    );
    expect(result.rows).toHaveLength(1);
  });
});

describe('catalog public visibility after changes', () => {
  const deletedCases = [
    { table: 'media_assets', id: ids.publicAsset },
    { table: 'categories', id: ids.activeCategory },
  ] as const;

  // Switch context only in policy tests, so mutations and reads roll back together.
  it.each(deletedCases)('hides soft-deleted rows in $table', async ({ table, id }) => {
    await withContext(
      { accessMode: 'admin', reason: 'soft-delete visibility test' },
      async (client) => {
        const updated = await client.query(
          `UPDATE public.${table} SET deleted_at = statement_timestamp()
           WHERE id = $1 RETURNING id`,
          [id],
        );
        expect(updated.rowCount).toBe(1);

        await client.query(`SELECT set_config('app.access_mode', 'public', true)`);
        const result = await client.query(`SELECT id FROM public.${table} WHERE id = $1`, [id]);
        expect(result.rows).toEqual([]);
      },
    );
  });

  it('hides an inactive province even when its region is active', async () => {
    await withContext(
      { accessMode: 'admin', reason: 'province visibility test' },
      async (client) => {
        const updated = await client.query(
          'UPDATE provinces SET is_active = false WHERE id = $1 RETURNING id',
          [ids.activeProvince],
        );
        expect(updated.rowCount).toBe(1);

        await client.query(`SELECT set_config('app.access_mode', 'public', true)`);
        const region = await client.query('SELECT id FROM regions WHERE id = $1', [
          ids.activeRegion,
        ]);
        expect(region.rows).toEqual([{ id: ids.activeRegion }]);
        const province = await client.query('SELECT id FROM provinces WHERE id = $1', [
          ids.activeProvince,
        ]);
        expect(province.rows).toEqual([]);
      },
    );
  });
});

describe('catalog updated_at triggers', () => {
  it.each(visibilityCases)(
    'admin can update $table and its timestamp is refreshed',
    async ({ table, visibleId }) => {
      const result = await withContext(
        { accessMode: 'admin', reason: 'catalog timestamp test' },
        (client) =>
          client.query(
            `UPDATE public.${table} SET updated_at = '2000-01-01T00:00:00Z'
           WHERE id = $1 RETURNING id, updated_at = statement_timestamp() AS refreshed`,
            [visibleId],
          ),
      );
      expect(result.rows).toEqual([{ id: visibleId, refreshed: true }]);
    },
  );
});

describe('catalog additional constraints', () => {
  const uniqueCases = [
    {
      table: 'media_assets',
      column: 'storage_key',
      sourceId: ids.publicAsset,
      targetId: ids.privateAsset,
    },
    {
      table: 'categories',
      column: 'slug',
      sourceId: ids.activeCategory,
      targetId: ids.inactiveCategory,
    },
    { table: 'regions', column: 'code', sourceId: ids.activeRegion, targetId: ids.inactiveRegion },
    { table: 'regions', column: 'slug', sourceId: ids.activeRegion, targetId: ids.inactiveRegion },
    {
      table: 'provinces',
      column: 'code',
      sourceId: ids.activeProvince,
      targetId: ids.hiddenProvince,
    },
  ] as const;

  it.each(uniqueCases)(
    'rejects duplicate $table.$column',
    async ({ table, column, sourceId, targetId }) => {
      await expect(
        withContext({ accessMode: 'admin', reason: 'unique constraint test' }, (client) =>
          client.query(
            `UPDATE public.${table}
             SET ${column} = (SELECT ${column} FROM public.${table} WHERE id = $1)
             WHERE id = $2`,
            [sourceId, targetId],
          ),
        ),
      ).rejects.toMatchObject({ code: '23505' });
    },
  );

  const invalidDimensions = [
    { label: 'missing height', width: 10, height: null },
    { label: 'missing width', width: null, height: 10 },
    { label: 'zero width', width: 0, height: 10 },
    { label: 'zero height', width: 10, height: 0 },
    { label: 'negative width', width: -1, height: 10 },
    { label: 'negative height', width: 10, height: -1 },
  ] as const;

  it.each(invalidDimensions)('rejects $label', async ({ width, height }) => {
    await expect(
      withContext({ accessMode: 'admin', reason: 'dimensions constraint test' }, (client) =>
        client.query('UPDATE media_assets SET width = $1, height = $2 WHERE id = $3', [
          width,
          height,
          ids.privateAsset,
        ]),
      ),
    ).rejects.toMatchObject({ code: '23514', constraint: 'ck_media_assets_dimensions' });
  });
});
