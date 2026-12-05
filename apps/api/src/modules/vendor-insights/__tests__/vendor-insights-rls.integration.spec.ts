import { randomUUID } from 'node:crypto';

import { Pool, type PoolClient } from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { getEnv } from '@/config/index.js';
import {
  ACCESS_MODE_SETTING,
  USER_SETTING,
  VENDOR_SETTING,
  type AccessContext,
} from '@/core/database/request-context.js';

/**
 * Verifies Postgres RLS cross-vendor isolation on `order_items` and
 * `products_reviews` when accessed as `boilerplate_app` (`vendor` mode).
 */
const env = getEnv();

interface CountRow {
  count: string;
}

let appPool: Pool;
let ownerPool: Pool;

const suffix = randomUUID().slice(0, 8);
const vendorA = { id: randomUUID(), slug: `vi-a-${suffix}` };
const vendorB = { id: randomUUID(), slug: `vi-b-${suffix}` };
const buyer = { id: randomUUID(), email: `vi-${suffix}@example.test` };
const categoryId = randomUUID();
const provinceId = randomUUID();
const regionId = randomUUID();
const productA = { id: randomUUID(), slug: `sp-a-${suffix}` };
const productB = { id: randomUUID(), slug: `sp-b-${suffix}` };
const variantA = randomUUID();
const variantB = randomUUID();
const orderId = randomUUID();
const subOrderA = randomUUID();
const subOrderB = randomUUID();
const itemA = randomUUID();
const itemB = randomUUID();
const reviewA = randomUUID();
const reviewB = randomUUID();

async function withContext<T>(
  context: AccessContext,
  fn: (client: PoolClient) => Promise<T>,
): Promise<T> {
  const client = await appPool.connect();
  try {
    await client.query('BEGIN');
    await client.query(
      'SELECT set_config($1, $2, true), set_config($3, $4, true), set_config($5, $6, true)',
      [
        ACCESS_MODE_SETTING,
        context.accessMode,
        VENDOR_SETTING,
        context.accessMode === 'vendor' ? context.vendorId : '',
        USER_SETTING,
        context.accessMode === 'customer' ? context.userId : '',
      ],
    );
    return await fn(client);
  } finally {
    await client.query('ROLLBACK');
    client.release();
  }
}

describe('vendor-insights RLS cross-vendor isolation (boilerplate_app)', () => {
  beforeAll(async () => {
    appPool = new Pool({ connectionString: env.DATABASE_URL, max: 2 });
    ownerPool = new Pool({ connectionString: env.MIGRATION_DATABASE_URL, max: 2 });

    const owner = await ownerPool.connect();
    try {
      await owner.query('BEGIN');
      await owner.query(`SELECT set_config('app.access_mode', 'admin', true)`);

      await owner.query(
        `INSERT INTO regions (id, code, slug, name, is_active) VALUES ($1, $2, $3, 'Miền Bắc', true)`,
        [regionId, `R-${suffix}`, `mien-bac-${suffix}`],
      );
      await owner.query(
        `INSERT INTO provinces (id, code, name, region_id, is_active) VALUES ($1, $2, 'Thái Nguyên', $3, true)`,
        [provinceId, `P-${suffix}`, regionId],
      );
      await owner.query(
        `INSERT INTO categories (id, name, slug, is_active) VALUES ($1, 'Trà đặc sản', $2, true)`,
        [categoryId, `cat-${suffix}`],
      );
      await owner.query(
        `INSERT INTO users (id, email, password_hash, full_name, role) VALUES ($1, $2, 'hash', 'Buyer', 'CUSTOMER')`,
        [buyer.id, buyer.email],
      );
      await owner.query(
        `INSERT INTO vendors (id, name, slug, operational_status, is_active)
         VALUES ($1, 'HTX A', $2, 'READY_FOR_SALE', true), ($3, 'HTX B', $4, 'READY_FOR_SALE', true)`,
        [vendorA.id, vendorA.slug, vendorB.id, vendorB.slug],
      );
      await owner.query(
        `INSERT INTO products (id, vendor_id, category_id, origin_province_id, name, slug, status)
         VALUES ($1, $2, $3, $4, 'Trà A', $5, 'DRAFT'), ($6, $7, $3, $4, 'Trà B', $8, 'DRAFT')`,
        [
          productA.id,
          vendorA.id,
          categoryId,
          provinceId,
          productA.slug,
          productB.id,
          vendorB.id,
          productB.slug,
        ],
      );
      await owner.query(
        `INSERT INTO product_variants (id, product_id, vendor_id, sku, name, price_minor, stock_quantity, is_default, is_active)
         VALUES ($1, $2, $3, 'SKU-A', '500g', 150000, 10, true, true),
                ($4, $5, $6, 'SKU-B', '500g', 200000, 10, true, true)`,
        [variantA, productA.id, vendorA.id, variantB, productB.id, vendorB.id],
      );
      await owner.query(
        `INSERT INTO orders (id, order_code, numeric_order_code, buyer_id, idempotency_key, status, selected_payment_method, grand_total_minor, delivery_address_snapshot, expires_at)
         VALUES ($1, $2, $3, $4, $5, 'COMPLETED', 'COD', 350000, '{}'::jsonb, now() + interval '1 day')`,
        [
          orderId,
          `ORD-${suffix}`,
          Math.floor(Math.random() * 900_000_000) + 100_000_000,
          buyer.id,
          `idem-${suffix}`,
        ],
      );
      await owner.query(
        `INSERT INTO sub_orders (id, sub_order_code, order_id, vendor_id, buyer_id, status, escrow_status, payout_status, raw_subtotal_minor, sub_order_value_minor, payable_minor)
         VALUES ($1, $2, $3, $4, $5, 'COMPLETED', 'RELEASED', 'PAID', 150000, 150000, 150000),
                ($6, $7, $3, $8, $5, 'COMPLETED', 'RELEASED', 'PAID', 200000, 200000, 200000)`,
        [
          subOrderA,
          `SOA-${suffix}`,
          orderId,
          vendorA.id,
          buyer.id,
          subOrderB,
          `SOB-${suffix}`,
          vendorB.id,
        ],
      );
      await owner.query(
        `INSERT INTO order_items (id, order_id, sub_order_id, vendor_id, buyer_id, product_id, variant_id, product_name_snapshot, product_slug_snapshot, variant_name_snapshot, sku_snapshot, unit_label_snapshot, unit_price_minor, original_unit_price_minor, quantity, line_total_minor)
         VALUES ($1, $2, $3, $4, $5, $6, $7, 'Trà A', $8, '500g', 'SKU-A', 'Hộp', 150000, 150000, 1, 150000),
                ($9, $2, $10, $11, $5, $12, $13, 'Trà B', $14, '500g', 'SKU-B', 'Hộp', 200000, 200000, 1, 200000)`,
        [
          itemA,
          orderId,
          subOrderA,
          vendorA.id,
          buyer.id,
          productA.id,
          variantA,
          productA.slug,
          itemB,
          subOrderB,
          vendorB.id,
          productB.id,
          variantB,
          productB.slug,
        ],
      );
      await owner.query(
        `INSERT INTO products_reviews (id, product_id, user_id, reviewer_name, rating, content, status)
         VALUES ($1, $2, $3, 'Khách A', 5, 'Rất ngon', 'APPROVED'),
                ($4, $5, $3, 'Khách B', 4, 'Tốt', 'APPROVED')`,
        [reviewA, productA.id, buyer.id, reviewB, productB.id],
      );

      await owner.query('COMMIT');
    } catch (error) {
      await owner.query('ROLLBACK');
      throw error;
    } finally {
      owner.release();
    }
  });

  afterAll(async () => {
    const owner = await ownerPool.connect();
    try {
      await owner.query('BEGIN');
      await owner.query(`SELECT set_config('app.access_mode', 'admin', true)`);
      await owner.query('DELETE FROM products_reviews WHERE id IN ($1, $2)', [reviewA, reviewB]);
      await owner.query('DELETE FROM orders WHERE id = $1', [orderId]);
      await owner.query('DELETE FROM product_variants WHERE id IN ($1, $2)', [variantA, variantB]);
      await owner.query('DELETE FROM products WHERE id IN ($1, $2)', [productA.id, productB.id]);
      await owner.query('DELETE FROM vendors WHERE id IN ($1, $2)', [vendorA.id, vendorB.id]);
      await owner.query('DELETE FROM users WHERE id = $1', [buyer.id]);
      await owner.query('DELETE FROM categories WHERE id = $1', [categoryId]);
      await owner.query('DELETE FROM provinces WHERE id = $1', [provinceId]);
      await owner.query('DELETE FROM regions WHERE id = $1', [regionId]);
      await owner.query('COMMIT');
    } finally {
      owner.release();
      await appPool.end();
      await ownerPool.end();
    }
  });

  it('isolates order_items and products_reviews strictly to the active vendor', async () => {
    await withContext({ accessMode: 'vendor', vendorId: vendorA.id }, async (client) => {
      const items = await client.query<CountRow>(
        'SELECT COUNT(*)::text AS count FROM order_items WHERE id IN ($1, $2)',
        [itemA, itemB],
      );
      const reviews = await client.query<CountRow>(
        'SELECT COUNT(*)::text AS count FROM products_reviews WHERE id IN ($1, $2)',
        [reviewA, reviewB],
      );

      expect(Number(items.rows[0]?.count ?? '0')).toBe(1);
      expect(Number(reviews.rows[0]?.count ?? '0')).toBe(1);
    });
  });
});
