import { randomUUID } from 'node:crypto';

import { drizzle } from 'drizzle-orm/node-postgres';
import { Pool, type PoolClient } from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { getEnv } from '@/config/index.js';
import type { Tx } from '@/core/database/drizzle.module.js';
import * as schema from '@/core/database/schema/index.js';
import { ProductsPublicRepository } from '@/modules/products/products-public.repository.js';

/**
 * Sold and rating figures of the storefront card, read as `boilerplate_app` in
 * public mode (migration 0055). Everything rolls back.
 */
let pool: Pool;
const repo = new ProductsPublicRepository();

async function setMode(client: PoolClient, mode: 'admin' | 'public'): Promise<void> {
  await client.query(
    `SELECT set_config('app.access_mode', $1, true), set_config('app.vendor_id', '', true),
            set_config('app.user_id', '', true)`,
    [mode],
  );
}

interface Fixture {
  vendorId: string;
  vendorSlug: string;
  buyerId: string;
  /** Published, in this order: popular, liked, untouched. */
  productIds: [string, string, string];
}

async function seedCatalog(client: PoolClient): Promise<Fixture> {
  const [vendorId, buyerId, regionId, provinceId, categoryId, imageId, documentId] = Array.from(
    { length: 7 },
    () => randomUUID(),
  ) as [string, string, string, string, string, string, string];
  const productIds: [string, string, string] = [randomUUID(), randomUUID(), randomUUID()];

  await client.query(
    `INSERT INTO vendors (id, name, slug, is_active, operational_status)
     VALUES ($1, 'Vendor', $1::uuid::text, true, 'READY_FOR_SALE')`,
    [vendorId],
  );
  await client.query(
    `INSERT INTO users (id, email, password_hash, full_name, role)
     VALUES ($1, $2, 'test-only', 'Buyer', 'PLATFORM_ADMIN')`,
    [buyerId, `${buyerId}@example.test`],
  );
  await client.query(
    `INSERT INTO regions (id, code, slug, name, is_active)
     VALUES ($1, $1::uuid::text, $1::uuid::text, 'Region', true)`,
    [regionId],
  );
  await client.query(
    `INSERT INTO provinces (id, code, name, region_id, is_active)
     VALUES ($1, $1::uuid::text, 'Province', $2, true)`,
    [provinceId, regionId],
  );
  await client.query(
    `INSERT INTO categories (id, name, slug, is_active)
     VALUES ($1, 'Category', $1::uuid::text, true)`,
    [categoryId],
  );
  await client.query(
    `INSERT INTO media_assets
       (id, storage_key, original_file_name, mime_type, size_bytes, created_by_user_id,
        visibility, status, width, height)
     VALUES
       ($1, $1::uuid::text, 'image.webp', 'image/webp', 100, $3, 'PUBLIC', 'PUBLISHED', 10, 10),
       ($2, $2::uuid::text, 'proof.pdf', 'application/pdf', 100, $3, 'PRIVATE', 'VERIFIED', NULL, NULL)`,
    [imageId, documentId, buyerId],
  );
  for (const productId of productIds) {
    await client.query(
      `INSERT INTO products (id, vendor_id, category_id, origin_province_id, name, slug)
       VALUES ($1, $2, $3, $4, 'Product', $1::uuid::text)`,
      [productId, vendorId, categoryId, provinceId],
    );
    await client.query(
      `INSERT INTO product_variants
         (id, product_id, vendor_id, sku, name, price_minor, is_default, is_active)
       VALUES ($1, $1, $2, $1::uuid::text, 'Default', 50000, true, true)`,
      [productId, vendorId],
    );
    await client.query('INSERT INTO product_images (product_id, asset_id) VALUES ($1, $2)', [
      productId,
      imageId,
    ]);
    await client.query(
      `INSERT INTO product_certifications
         (product_id, vendor_id, star_rating, certificate_number, issuing_authority, issued_at,
          expires_at, document_asset_id, status, is_current, verified_by_user_id, verified_at)
       VALUES ($1, $2, 5, $1::uuid::text, 'Authority', now() - interval '1 day',
          now() + interval '1 year', $3, 'VERIFIED', true, $4, now())`,
      [productId, vendorId, documentId, buyerId],
    );
    await client.query(
      `UPDATE products SET status = 'PUBLISHED', published_at = now() WHERE id = $1`,
      [productId],
    );
  }
  return { vendorId, vendorSlug: vendorId, buyerId, productIds };
}

async function seedSale(
  client: PoolClient,
  fixture: Fixture,
  sale: { productId: string; quantity: number; status: string; escrowStatus: string },
): Promise<void> {
  const orderId = randomUUID();
  const subOrderId = randomUUID();
  await client.query(
    `INSERT INTO orders
       (id, order_code, numeric_order_code, buyer_id, idempotency_key, selected_payment_method,
        grand_total_minor, delivery_address_snapshot, expires_at)
     VALUES ($1, $1::uuid::text, floor(random() * 1e15)::bigint, $2, $1::uuid::text, 'COD',
        50000, '{}'::jsonb, now())`,
    [orderId, fixture.buyerId],
  );
  await client.query(
    `INSERT INTO sub_orders
       (id, sub_order_code, order_id, vendor_id, buyer_id, status, escrow_status,
        raw_subtotal_minor, sub_order_value_minor, payable_minor)
     VALUES ($1, $1::uuid::text, $2, $3, $4, $5, $6, 50000, 50000, 50000)`,
    [subOrderId, orderId, fixture.vendorId, fixture.buyerId, sale.status, sale.escrowStatus],
  );
  await client.query(
    `INSERT INTO order_items
       (order_id, sub_order_id, vendor_id, buyer_id, product_id, variant_id, product_name_snapshot,
        product_slug_snapshot, variant_name_snapshot, sku_snapshot, unit_label_snapshot,
        unit_price_minor, original_unit_price_minor, quantity, line_total_minor)
     VALUES ($1, $2, $3, $4, $5, $5, 'P', 'p', 'V', 'S', 'U', 50000, 50000, $6, 50000)`,
    [orderId, subOrderId, fixture.vendorId, fixture.buyerId, sale.productId, sale.quantity],
  );
}

async function inFixture(fn: (client: PoolClient, fixture: Fixture) => Promise<void>) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await setMode(client, 'admin');
    const fixture = await seedCatalog(client);
    const [popular, liked] = fixture.productIds;
    for (const sale of [
      { productId: popular, quantity: 3, status: 'COMPLETED', escrowStatus: 'RELEASED' },
      { productId: popular, quantity: 2, status: 'DELIVERED', escrowStatus: 'HOLDING' },
      { productId: popular, quantity: 50, status: 'SHIPPING', escrowStatus: 'HOLDING' },
      { productId: popular, quantity: 60, status: 'CANCELLED', escrowStatus: 'HOLDING' },
      { productId: popular, quantity: 70, status: 'COMPLETED', escrowStatus: 'REFUNDED' },
      { productId: liked, quantity: 1, status: 'COMPLETED', escrowStatus: 'RELEASED' },
    ]) {
      await seedSale(client, fixture, sale);
    }
    await client.query(
      `INSERT INTO products_reviews
         (product_id, reviewer_name, rating, content, status, deleted_at, moderation_reason, moderated_at)
       VALUES ($1, 'A', 2, 'x', 'APPROVED', NULL, NULL, NULL),
              ($1, 'B', 3, 'x', 'APPROVED', NULL, NULL, NULL),
              ($2, 'A', 5, 'x', 'APPROVED', NULL, NULL, NULL),
              ($2, 'B', 4, 'x', 'APPROVED', NULL, NULL, NULL),
              ($2, 'C', 1, 'x', 'HIDDEN', NULL, 'spam', now()),
              ($2, 'D', 1, 'x', 'APPROVED', now(), NULL, NULL)`,
      [popular, liked],
    );
    await setMode(client, 'public');
    await fn(client, fixture);
  } finally {
    await client.query('ROLLBACK');
    client.release();
  }
}

function list(
  client: PoolClient,
  fixture: Fixture,
  sortBy: 'soldCount' | 'ratingAverage',
  sortOrder: 'asc' | 'desc',
) {
  return repo.findPublicProducts(
    { page: 1, limit: 10, sortBy, sortOrder },
    drizzle(client, { schema, casing: 'snake_case' }) as unknown as Tx,
    fixture.vendorSlug,
  );
}

beforeAll(() => {
  pool = new Pool({ connectionString: getEnv().DATABASE_URL, max: 1 });
});
afterAll(async () => {
  await pool.end();
});

describe('Storefront sold and rating figures', () => {
  it('counts only delivered, unrefunded units and visible reviews', async () => {
    await inFixture(async (client, fixture) => {
      const { items } = await list(client, fixture, 'soldCount', 'desc');
      expect(
        items.map(({ product, soldCount, ratingAverage, ratingCount }) => ({
          id: product.id,
          soldCount,
          ratingAverage,
          ratingCount,
        })),
      ).toEqual([
        { id: fixture.productIds[0], soldCount: 5, ratingAverage: 2.5, ratingCount: 2 },
        { id: fixture.productIds[1], soldCount: 1, ratingAverage: 4.5, ratingCount: 2 },
        { id: fixture.productIds[2], soldCount: 0, ratingAverage: null, ratingCount: 0 },
      ]);
    });
  });

  it.each(['asc', 'desc'] as const)('ranks unreviewed products last (%s)', async (sortOrder) => {
    await inFixture(async (client, fixture) => {
      const { items } = await list(client, fixture, 'ratingAverage', sortOrder);
      const [popular, liked, untouched] = fixture.productIds;
      expect(items.map((row) => row.product.id)).toEqual(
        sortOrder === 'desc' ? [liked, popular, untouched] : [popular, liked, untouched],
      );
    });
  });

  it('keeps the order lines themselves closed to public mode', async () => {
    await inFixture(async (client) => {
      const rows = await client.query('SELECT id FROM order_items');
      expect(rows.rows).toEqual([]);
    });
  });
});
