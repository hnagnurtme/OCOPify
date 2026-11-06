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
 * Migration 0019 is the first time `vendor` mode reaches the product tables.
 * Until then the four policies had an `admin` branch and a `public` branch, so
 * a vendor-mode transaction matched nothing and silently read zero rows — the
 * blast radius of getting this wrong is a cooperative editing another
 * cooperative's catalogue, so it is asserted here against the runtime role.
 *
 * Connected as `boilerplate_app`, never as the owner: the owner is not subject
 * to the policies and every assertion below would pass while proving nothing
 * (docs/rules/08-testing.md C2).
 */
const env = getEnv();

interface IdRow {
  id: string;
}

let appPool: Pool;
let ownerPool: Pool;

const suffix = randomUUID();
const region = { id: randomUUID(), code: `R${suffix.slice(0, 6)}` };
const province = { id: randomUUID(), code: `P${suffix.slice(0, 6)}` };
const category = { id: randomUUID(), slug: `cat-${suffix}` };
const vendorA = { id: randomUUID(), slug: `pv-a-${suffix}` };
const vendorB = { id: randomUUID(), slug: `pv-b-${suffix}` };
const productA = { id: randomUUID(), slug: `prod-a-${suffix}` };
const productB = { id: randomUUID(), slug: `prod-b-${suffix}` };
const variantA = { id: randomUUID(), sku: `sku-a-${suffix}` };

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

beforeAll(async () => {
  appPool = new Pool({ connectionString: env.DATABASE_URL, max: 4 });
  ownerPool = new Pool({ connectionString: env.MIGRATION_DATABASE_URL, max: 1 });

  await ownerPool.query(
    `INSERT INTO regions (id, code, slug, name, is_active) VALUES ($1, $2, $3, 'PV Region', true)`,
    [region.id, region.code, `region-${suffix}`],
  );
  await ownerPool.query(
    `INSERT INTO provinces (id, code, name, region_id, is_active)
     VALUES ($1, $2, 'PV Province', $3, true)`,
    [province.id, province.code, region.id],
  );
  await ownerPool.query(
    `INSERT INTO categories (id, name, slug, is_active) VALUES ($1, 'PV Category', $2, true)`,
    [category.id, category.slug],
  );
  await ownerPool.query(
    `INSERT INTO vendors (id, name, slug, is_active) VALUES ($1, 'PV A', $2, true), ($3, 'PV B', $4, true)`,
    [vendorA.id, vendorA.slug, vendorB.id, vendorB.slug],
  );
  await ownerPool.query(
    `INSERT INTO products (id, vendor_id, category_id, origin_province_id, name, slug, status)
     VALUES ($1, $2, $5, $6, 'PV Product A', $3, 'DRAFT'),
            ($4, $7, $5, $6, 'PV Product B', $8, 'DRAFT')`,
    [
      productA.id,
      vendorA.id,
      productA.slug,
      productB.id,
      category.id,
      province.id,
      vendorB.id,
      productB.slug,
    ],
  );
  await ownerPool.query(
    `INSERT INTO product_variants (id, product_id, vendor_id, sku, name, price_minor, stock_quantity)
     VALUES ($1, $2, $3, $4, 'Hũ 250g', 50000, 10)`,
    [variantA.id, productA.id, vendorA.id, variantA.sku],
  );
});

afterAll(async () => {
  await ownerPool.query('DELETE FROM product_variants WHERE id = $1', [variantA.id]);
  await ownerPool.query('DELETE FROM products WHERE id = ANY($1)', [[productA.id, productB.id]]);
  await ownerPool.query('DELETE FROM vendors WHERE id = ANY($1)', [[vendorA.id, vendorB.id]]);
  await ownerPool.query('DELETE FROM categories WHERE id = $1', [category.id]);
  await ownerPool.query('DELETE FROM provinces WHERE id = $1', [province.id]);
  await ownerPool.query('DELETE FROM regions WHERE id = $1', [region.id]);
  await Promise.all([appPool.end(), ownerPool.end()]);
});

describe('product tables under vendor mode', () => {
  it('shows a vendor its own draft and nothing of the other vendor', async () => {
    const rows = await withContext(
      { accessMode: 'vendor', vendorId: vendorA.id },
      async (client) =>
        (
          await client.query<IdRow>('SELECT id FROM products WHERE id = ANY($1)', [
            [productA.id, productB.id],
          ])
        ).rows,
    );

    expect(rows).toEqual([{ id: productA.id }]);
  });

  it('shows a vendor its own variants only', async () => {
    const rows = await withContext(
      { accessMode: 'vendor', vendorId: vendorB.id },
      async (client) =>
        (await client.query<IdRow>('SELECT id FROM product_variants WHERE id = $1', [variantA.id]))
          .rows,
    );

    expect(rows).toEqual([]);
  });

  it('refuses an insert carrying another vendor id', async () => {
    await expect(
      withContext({ accessMode: 'vendor', vendorId: vendorA.id }, (client) =>
        client.query(
          `INSERT INTO products (vendor_id, category_id, origin_province_id, name, slug)
           VALUES ($1, $2, $3, 'Smuggled', $4)`,
          [vendorB.id, category.id, province.id, `smuggled-${randomUUID()}`],
        ),
      ),
    ).rejects.toMatchObject({ code: '42501' });
  });

  it('updates nothing when the target row belongs to another vendor', async () => {
    const rowCount = await withContext(
      { accessMode: 'vendor', vendorId: vendorA.id },
      async (client) =>
        (
          await client.query(`UPDATE products SET summary = 'hijacked' WHERE id = $1`, [
            productB.id,
          ])
        ).rowCount,
    );

    // Not an error: the row is invisible, so there is nothing to update.
    expect(rowCount).toBe(0);
  });

  it('returns no product rows when no access mode is set', async () => {
    const client = await appPool.connect();
    try {
      await client.query('BEGIN');
      const { rows } = await client.query<IdRow>('SELECT id FROM products WHERE id = $1', [
        productA.id,
      ]);
      expect(rows).toEqual([]);
    } finally {
      await client.query('ROLLBACK');
      client.release();
    }
  });
});

describe('trg_products_vendor_status_guard', () => {
  it('allows the one transition a vendor owns', async () => {
    const rows = await withContext(
      { accessMode: 'vendor', vendorId: vendorA.id },
      async (client) =>
        (
          await client.query<{ status: string }>(
            `UPDATE products SET status = 'PENDING_REVIEW' WHERE id = $1 RETURNING status`,
            [productA.id],
          )
        ).rows,
    );

    expect(rows).toEqual([{ status: 'PENDING_REVIEW' }]);
  });

  it('refuses a vendor publishing its own product', async () => {
    await expect(
      withContext({ accessMode: 'vendor', vendorId: vendorA.id }, (client) =>
        client.query(
          `UPDATE products SET status = 'PUBLISHED', published_at = now() WHERE id = $1`,
          [productA.id],
        ),
      ),
    ).rejects.toMatchObject({ code: '42501' });
  });

  it('refuses a vendor featuring its own product', async () => {
    await expect(
      withContext({ accessMode: 'vendor', vendorId: vendorA.id }, (client) =>
        client.query('UPDATE products SET is_featured = true WHERE id = $1', [productA.id]),
      ),
    ).rejects.toMatchObject({ code: '42501' });
  });

  it('leaves admin mode free to publish', async () => {
    const rows = await withContext(
      { accessMode: 'admin', reason: 'test:publish' },
      async (client) =>
        (
          await client.query<{ status: string }>(
            `UPDATE products SET status = 'PUBLISHED', published_at = now() WHERE id = $1 RETURNING status`,
            [productA.id],
          )
        ).rows,
    );

    expect(rows).toEqual([{ status: 'PUBLISHED' }]);
  });
});

describe('trg_products_vendor_status_guard — rejection columns (0033)', () => {
  const reject = `UPDATE products
                     SET rejection_reason_codes = ARRAY['IMAGES_UNCLEAR', 'MISSING_DIMENSIONS'],
                         rejection_note = 'Chụp lại ảnh', rejected_at = now()
                   WHERE id = $1`;
  const clear = `UPDATE products
                    SET rejection_reason_codes = NULL, rejection_note = NULL,
                        rejected_at = NULL, rejected_by_user_id = NULL
                  WHERE id = $1`;

  async function asMode(client: PoolClient, mode: 'admin' | 'vendor'): Promise<void> {
    await client.query(`SELECT set_config('app.access_mode', $1, true)`, [mode]);
    await client.query(`SELECT set_config('app.vendor_id', $1, true)`, [
      mode === 'vendor' ? vendorA.id : '',
    ]);
  }

  it('lets admin mode reject a product, then lets the vendor read why', async () => {
    await withContext({ accessMode: 'admin', reason: 'test:reject' }, async (client) => {
      await client.query(reject, [productA.id]);
      await asMode(client, 'vendor');
      const { rows } = await client.query<{ rejection_reason_codes: string[] }>(
        'SELECT rejection_reason_codes FROM products WHERE id = $1',
        [productA.id],
      );
      expect(rows[0]?.rejection_reason_codes).toEqual(['IMAGES_UNCLEAR', 'MISSING_DIMENSIONS']);
    });
  });

  it('refuses a vendor writing a rejection, even on its own draft', async () => {
    await expect(
      withContext({ accessMode: 'vendor', vendorId: vendorA.id }, (client) =>
        client.query(reject, [productA.id]),
      ),
    ).rejects.toMatchObject({ code: '42501' });
  });

  it('refuses a vendor editing or clearing the rejection while the product stays a draft', async () => {
    await withContext({ accessMode: 'admin', reason: 'test:reject' }, async (client) => {
      await client.query(reject, [productA.id]);
      await asMode(client, 'vendor');
      await expect(
        (async () => {
          await client.query('SAVEPOINT s');
          try {
            await client.query(clear, [productA.id]);
          } catch (error) {
            await client.query('ROLLBACK TO SAVEPOINT s');
            throw error;
          }
        })(),
      ).rejects.toMatchObject({ code: '42501' });
      await expect(
        client.query(`UPDATE products SET rejection_note = 'sửa lại' WHERE id = $1`, [productA.id]),
      ).rejects.toMatchObject({ code: '42501' });
    });
  });

  it('lets a vendor wipe the rejection in the same statement that resubmits the product', async () => {
    await withContext({ accessMode: 'admin', reason: 'test:reject' }, async (client) => {
      await client.query(reject, [productA.id]);
      await asMode(client, 'vendor');
      const { rows } = await client.query<{ status: string; rejection_reason_codes: unknown }>(
        `UPDATE products
            SET status = 'PENDING_REVIEW', rejection_reason_codes = NULL, rejection_note = NULL,
                rejected_at = NULL, rejected_by_user_id = NULL
          WHERE id = $1
          RETURNING status, rejection_reason_codes`,
        [productA.id],
      );
      expect(rows).toEqual([{ status: 'PENDING_REVIEW', rejection_reason_codes: null }]);
    });
  });

  it('enforces the six-code set, at least one code, and the all-or-nothing rule', async () => {
    const bad = async (setClause: string): Promise<unknown> =>
      withContext({ accessMode: 'admin', reason: 'test:check' }, (client) =>
        client.query(`UPDATE products SET ${setClause} WHERE id = $1`, [productA.id]),
      );

    await expect(
      bad(`rejection_reason_codes = ARRAY['NOT_A_CODE'], rejected_at = now()`),
    ).rejects.toMatchObject({ code: '23514' });
    await expect(
      bad(`rejection_reason_codes = ARRAY[]::text[], rejected_at = now()`),
    ).rejects.toMatchObject({ code: '23514' });
    await expect(bad(`rejection_reason_codes = ARRAY['IMAGES_UNCLEAR']`)).rejects.toMatchObject({
      code: '23514',
    });
    await expect(bad(`rejected_at = now()`)).rejects.toMatchObject({ code: '23514' });
    await expect(bad(`rejection_note = 'lẻ loi'`)).rejects.toMatchObject({ code: '23514' });
  });
});

describe('products_reviews moderation (0034)', () => {
  const insertReview = `INSERT INTO products_reviews (id, product_id, reviewer_name, rating, content)
                        VALUES ($1, $2, 'Khách', 5, 'Trà thơm') RETURNING id`;

  async function withReview<T>(fn: (client: PoolClient, reviewId: string) => Promise<T>) {
    return withContext({ accessMode: 'admin', reason: 'test:review' }, async (client) => {
      const reviewId = randomUUID();
      await client.query(insertReview, [reviewId, productA.id]);
      return fn(client, reviewId);
    });
  }

  async function failure(client: PoolClient, statement: string, params: unknown[]) {
    await client.query('SAVEPOINT attempt');
    try {
      await client.query(statement, params);
    } catch (error) {
      await client.query('ROLLBACK TO SAVEPOINT attempt');
      return (error as { code?: string }).code;
    }
    return undefined;
  }

  it('publishes a new review as APPROVED and accepts only APPROVED or HIDDEN', async () => {
    await withReview(async (client, reviewId) => {
      const { rows } = await client.query<{ status: string }>(
        'SELECT status FROM products_reviews WHERE id = $1',
        [reviewId],
      );
      expect(rows[0]?.status).toBe('APPROVED');
      expect(
        await failure(client, `UPDATE products_reviews SET status = 'PENDING' WHERE id = $1`, [
          reviewId,
        ]),
      ).toBe('23514');
    });
  });

  it('refuses to hide a review without a reason, and records who hid it when given one', async () => {
    await withReview(async (client, reviewId) => {
      expect(
        await failure(client, `UPDATE products_reviews SET status = 'HIDDEN' WHERE id = $1`, [
          reviewId,
        ]),
      ).toBe('23514');
      expect(
        await failure(
          client,
          `UPDATE products_reviews SET status = 'HIDDEN', moderation_reason = '  ', moderated_at = now() WHERE id = $1`,
          [reviewId],
        ),
      ).toBe('23514');
      const { rowCount } = await client.query(
        `UPDATE products_reviews
            SET status = 'HIDDEN', moderation_reason = 'Chứa số điện thoại', moderated_at = now()
          WHERE id = $1`,
        [reviewId],
      );
      expect(rowCount).toBe(1);
    });
  });

  it('keeps a hidden review off the public storefront', async () => {
    await withReview(async (client, reviewId) => {
      await client.query(
        `UPDATE products_reviews
            SET status = 'HIDDEN', moderation_reason = 'Spam', moderated_at = now()
          WHERE id = $1`,
        [reviewId],
      );
      await client.query(`SELECT set_config('app.access_mode', 'public', true)`);
      const { rows } = await client.query<{ count: string }>(
        'SELECT count(*) FROM products_reviews WHERE id = $1',
        [reviewId],
      );
      expect(rows[0]?.count).toBe('0');
    });
  });

  it('lets a vendor answer a review but not touch its moderation columns', async () => {
    await withReview(async (client, reviewId) => {
      await client.query(`SELECT set_config('app.access_mode', 'vendor', true)`);
      await client.query(`SELECT set_config('app.vendor_id', $1, true)`, [vendorA.id]);

      const answered = await client.query(
        `UPDATE products_reviews SET vendor_reply = 'Cảm ơn', vendor_reply_at = now() WHERE id = $1`,
        [reviewId],
      );
      expect(answered.rowCount).toBe(1);

      for (const set of [
        `moderation_reason = 'tự sửa'`,
        `moderated_at = now()`,
        `status = 'HIDDEN', moderation_reason = 'tự ẩn', moderated_at = now()`,
      ]) {
        expect(
          await failure(client, `UPDATE products_reviews SET ${set} WHERE id = $1`, [reviewId]),
        ).toBe('42501');
      }
    });
  });
});
