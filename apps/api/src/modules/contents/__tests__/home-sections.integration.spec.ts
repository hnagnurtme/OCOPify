import { randomUUID } from 'node:crypto';

import { drizzle } from 'drizzle-orm/node-postgres';
import { Pool, type PoolClient } from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { getEnv } from '@/config/index.js';
import { type Tx } from '@/core/database/drizzle.module.js';
import * as schema from '@/core/database/schema/index.js';
import { HomeSectionsRepository } from '@/modules/contents/home-sections.repository.js';

/**
 * The SQL of `HomeSectionsRepository` against real rows and real RLS.
 *
 * Connected as `boilerplate_app` (never the owner, docs/rules/08-testing.md
 * C2), inside one rolled-back transaction per test, switching
 * `app.access_mode` the way `txManager.runAsAdmin` / `runAsPublic` do. The
 * database may hold other sections, so every assertion is narrowed to this
 * run's ids.
 */
const repo = new HomeSectionsRepository();
let pool: Pool;

interface Fixture {
  vendor: string;
  admin: string;
  publicProduct: string;
  draftProduct: string;
}

async function setMode(client: PoolClient, mode: 'admin' | 'public', userId = ''): Promise<void> {
  await client.query(
    `SELECT set_config('app.access_mode', $1, true), set_config('app.vendor_id', '', true),
            set_config('app.user_id', $2, true)`,
    [mode, userId],
  );
}

async function seed(client: PoolClient): Promise<Fixture> {
  const f: Fixture = {
    vendor: randomUUID(),
    admin: randomUUID(),
    publicProduct: randomUUID(),
    draftProduct: randomUUID(),
  };
  const region = randomUUID();
  const province = randomUUID();
  const category = randomUUID();
  const image = randomUUID();
  const document = randomUUID();

  await client.query(`INSERT INTO vendors (id, name, slug) VALUES ($1, 'HS V', $1::uuid::text)`, [
    f.vendor,
  ]);
  await client.query(
    `INSERT INTO users (id, email, password_hash, full_name, role)
     VALUES ($1, $1::uuid::text || '@example.test', 'test-only', 'HS admin', 'PLATFORM_ADMIN')`,
    [f.admin],
  );
  await client.query(
    `INSERT INTO regions (id, code, slug, name, is_active) VALUES ($1, $1::uuid::text, $1::uuid::text, 'R', true)`,
    [region],
  );
  await client.query(
    `INSERT INTO provinces (id, code, name, region_id, is_active) VALUES ($1, $1::uuid::text, 'P', $2, true)`,
    [province, region],
  );
  await client.query(
    `INSERT INTO categories (id, name, slug, is_active) VALUES ($1, 'C', $1::uuid::text, true)`,
    [category],
  );
  await client.query(
    `INSERT INTO media_assets
       (id, storage_key, original_file_name, mime_type, size_bytes, created_by_user_id,
        visibility, status, width, height) VALUES
       ($1, $1::uuid::text, 'image.webp', 'image/webp', 100, $3, 'PUBLIC', 'PUBLISHED', 10, 10),
       ($2, $2::uuid::text, 'proof.pdf', 'application/pdf', 100, $3, 'PRIVATE', 'VERIFIED', NULL, NULL)`,
    [image, document, f.admin],
  );
  await client.query(
    `INSERT INTO products (id, vendor_id, category_id, origin_province_id, name, slug) VALUES
       ($1, $3, $4, $5, 'Public product', $1::uuid::text),
       ($2, $3, $4, $5, 'Draft product', $2::uuid::text)`,
    [f.publicProduct, f.draftProduct, f.vendor, category, province],
  );
  await client.query(
    `INSERT INTO product_variants (product_id, vendor_id, sku, name, price_minor, is_default, is_active)
     VALUES ($1, $2, $1::uuid::text, 'Default', 50000, true, true)`,
    [f.publicProduct, f.vendor],
  );
  await client.query(`INSERT INTO product_images (product_id, asset_id) VALUES ($1, $2)`, [
    f.publicProduct,
    image,
  ]);
  await client.query(
    `INSERT INTO product_certifications
       (product_id, vendor_id, star_rating, certificate_number, issuing_authority, issued_at, expires_at,
        document_asset_id, status, is_current, verified_by_user_id, verified_at)
     VALUES ($1, $2, 5, 'CERT', 'Authority', now() - interval '1 day', now() + interval '1 year',
             $3, 'VERIFIED', true, $4, now())`,
    [f.publicProduct, f.vendor, document, f.admin],
  );
  await client.query(
    `UPDATE vendors SET is_active = true, operational_status = 'READY_FOR_SALE' WHERE id = $1`,
    [f.vendor],
  );
  await client.query(
    `UPDATE products SET status = 'PUBLISHED', published_at = now() WHERE id = $1`,
    [f.publicProduct],
  );
  return f;
}

async function inFixture(
  fn: (ctx: { client: PoolClient; tx: Tx; f: Fixture }) => Promise<void>,
): Promise<void> {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await setMode(client, 'admin');
    const f = await seed(client);
    await setMode(client, 'admin', f.admin);
    const tx = drizzle(client, { schema, casing: 'snake_case' }) as unknown as Tx;
    await fn({ client, tx, f });
  } finally {
    try {
      await client.query('ROLLBACK');
    } finally {
      client.release();
    }
  }
}

describe('HomeSectionsRepository (integration, RLS)', () => {
  beforeAll(() => {
    pool = new Pool({ connectionString: getEnv().DATABASE_URL, max: 1 });
  });

  afterAll(async () => {
    await pool.end();
  });

  it('creates a hidden section at the end, and only admin mode sees it until it is published', async () => {
    await inFixture(async ({ client, tx }) => {
      const first = await repo.create(
        { title: 'Gợi ý cho bạn', displayType: 'CAROUSEL', maxItems: 15, selectionMode: 'MANUAL' },
        tx,
      );
      const second = await repo.create(
        { title: 'HTX Tiêu Biểu', displayType: 'BRAND_LIST', maxItems: 8, selectionMode: 'MANUAL' },
        tx,
      );

      expect(first.isPublished).toBe(false);
      expect(second.sortOrder).toBe(first.sortOrder + 1);

      const adminIds = (await repo.findAll(tx)).map((row) => row.id);
      expect(adminIds).toEqual(expect.arrayContaining([first.id, second.id]));

      await repo.setPublished(second.id, true, tx);
      await setMode(client, 'public');
      const publicIds = (await repo.findAll(tx)).map((row) => row.id);
      expect(publicIds).toContain(second.id);
      expect(publicIds).not.toContain(first.id);
    });
  });

  it('renumbers positions in the order given and keeps the result sorted', async () => {
    await inFixture(async ({ tx }) => {
      const a = await repo.create(
        { title: 'A', displayType: 'CAROUSEL', maxItems: 5, selectionMode: 'MANUAL' },
        tx,
      );
      const b = await repo.create(
        { title: 'B', displayType: 'FLASH_SALE', maxItems: 5, selectionMode: 'MANUAL' },
        tx,
      );
      const others = (await repo.lockAllIds(tx)).filter((id) => id !== a.id && id !== b.id);

      await repo.reorder([b.id, a.id, ...others], tx);

      const ordered = (await repo.findAll(tx)).filter((row) => row.id === a.id || row.id === b.id);
      expect(ordered.map((row) => [row.id, row.sortOrder])).toEqual([
        [b.id, 0],
        [a.id, 1],
      ]);
    });
  });

  it('flags which products are public, and stores a picked list in order', async () => {
    await inFixture(async ({ tx, f }) => {
      const eligibility = await repo.findProductEligibility(
        [f.publicProduct, f.draftProduct, randomUUID()],
        tx,
      );
      expect(new Map(eligibility.map((row) => [row.id, row.isPublic]))).toEqual(
        new Map([
          [f.publicProduct, true],
          [f.draftProduct, false],
        ]),
      );

      const section = await repo.create(
        { title: 'C', displayType: 'CAROUSEL', maxItems: 5, selectionMode: 'MANUAL' },
        tx,
      );
      await repo.replaceProducts(section.id, [f.draftProduct, f.publicProduct], tx);

      const rows = await repo.findProductsOfSections([section.id], tx);
      expect(rows.map((row) => [row.productId, row.isPublic])).toEqual([
        [f.draftProduct, false],
        [f.publicProduct, true],
      ]);

      await repo.replaceProducts(section.id, [f.publicProduct], tx);
      expect((await repo.findProductsOfSections([section.id], tx)).map((r) => r.productId)).toEqual(
        [f.publicProduct],
      );
    });
  });

  it('public reads drop products that are not public and rows of a hidden section', async () => {
    await inFixture(async ({ client, tx, f }) => {
      const shown = await repo.create(
        { title: 'Shown', displayType: 'CAROUSEL', maxItems: 5, selectionMode: 'MANUAL' },
        tx,
      );
      const hidden = await repo.create(
        { title: 'Hidden', displayType: 'CAROUSEL', maxItems: 5, selectionMode: 'MANUAL' },
        tx,
      );
      await repo.setPublished(shown.id, true, tx);
      await repo.replaceProducts(shown.id, [f.draftProduct, f.publicProduct], tx);
      await repo.replaceProducts(hidden.id, [f.publicProduct], tx);

      await setMode(client, 'public');
      const refs = await repo.findPublicProductRefs([shown.id, hidden.id], tx);

      expect(refs).toEqual([{ sectionId: shown.id, productId: f.publicProduct }]);
    });
  });

  it('deletes a section with its products and records the audit row', async () => {
    await inFixture(async ({ client, tx, f }) => {
      const section = await repo.create(
        { title: 'Gone', displayType: 'CAROUSEL', maxItems: 5, selectionMode: 'MANUAL' },
        tx,
      );
      await repo.replaceProducts(section.id, [f.publicProduct], tx);

      await repo.delete(section.id, tx);
      await repo.auditMutation(f.admin, section.id, 'DELETE_HOME_SECTION', { a: 1 }, null, tx);

      expect(await repo.findById(section.id, tx)).toBeNull();
      expect(await repo.findProductsOfSections([section.id], tx)).toEqual([]);
      const audit = await client.query<{ action: string; resource_type: string }>(
        `SELECT action, resource_type FROM audit_logs WHERE resource_id = $1`,
        [section.id],
      );
      expect(audit.rows).toEqual([{ action: 'DELETE_HOME_SECTION', resource_type: 'HomeSection' }]);
    });
  });
});
