import { randomUUID } from 'node:crypto';

import { Pool, type PoolClient } from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { getEnv } from '@/config/index.js';

const ids = {
  adminUser: randomUUID(),
  vendor: randomUUID(),
  region: randomUUID(),
  province: randomUUID(),
  category: randomUUID(),
  product: randomUUID(),
  variant: randomUUID(),
  imageAsset: randomUUID(),
  documentAsset: randomUUID(),
  activeCampaign: randomUUID(),
  draftCampaign: randomUUID(),
  expiredCampaign: randomUUID(),
  entryActive: randomUUID(),
};

let ownerPool: Pool;
let appPool: Pool;

async function setAccessMode(client: PoolClient, mode: 'public' | 'admin') {
  await client.query(
    `SELECT set_config('app.access_mode', $1, true),
            set_config('app.user_id', $2, true)`,
    [mode, mode === 'admin' ? ids.adminUser : ''],
  );
}

describe('Promotions RLS & Database Constraints Integration', () => {
  beforeAll(async () => {
    // ownerPool dùng để setup/teardown fixture
    ownerPool = new Pool({ connectionString: getEnv().MIGRATION_DATABASE_URL, max: 1 });
    // appPool là role boilerplate_app để kiểm thử RLS thực tế
    appPool = new Pool({ connectionString: getEnv().DATABASE_URL, max: 1 });

    // 1. Tạo dữ liệu mẫu Admin, Vendor, Category, Địa danh, Media Assets
    await ownerPool.query(
      `INSERT INTO users (id, email, password_hash, full_name, role)
       VALUES ($1, $1::uuid::text || '@example.test', 'secret', 'Admin Test', 'PLATFORM_ADMIN')`,
      [ids.adminUser],
    );

    await ownerPool.query(
      `INSERT INTO vendors (id, name, slug, is_active, operational_status)
       VALUES ($1, 'HTX Flash Sale Test', $1::uuid::text, true, 'READY_FOR_SALE')`,
      [ids.vendor],
    );

    await ownerPool.query(
      `INSERT INTO regions (id, code, slug, name, is_active)
       VALUES ($1, $1::uuid::text, $1::uuid::text, 'Miền Bắc', true)`,
      [ids.region],
    );

    await ownerPool.query(
      `INSERT INTO provinces (id, code, name, region_id, is_active)
       VALUES ($1, $1::uuid::text, 'Hà Giang', $2, true)`,
      [ids.province, ids.region],
    );

    await ownerPool.query(
      `INSERT INTO categories (id, name, slug, is_active)
       VALUES ($1, 'Nông sản', $1::uuid::text, true)`,
      [ids.category],
    );

    // Ảnh sản phẩm cần có width, height > 0 để thỏa mãn check constraint ck_media_assets_published_image
    // File PDF chứng nhận để status = 'VERIFIED'
    await ownerPool.query(
      `INSERT INTO media_assets (id, storage_key, original_file_name, mime_type, size_bytes, width, height, visibility, status, created_by_user_id)
       VALUES ($1, 'public/' || $1::uuid::text || '-banner.jpg', 'banner.jpg', 'image/jpeg', 1024, 800, 600, 'PUBLIC', 'PUBLISHED', $3),
              ($2, 'private/' || $2::uuid::text || '-cert.pdf', 'cert.pdf', 'application/pdf', 2048, NULL, NULL, 'PRIVATE', 'VERIFIED', $3)`,
      [ids.imageAsset, ids.documentAsset, ids.adminUser],
    );

    // 2. Tạo sản phẩm hoàn chỉnh và biến thể (is_default = true để đạt chuẩn hiển thị Storefront)
    await ownerPool.query(
      `INSERT INTO products (id, vendor_id, category_id, origin_province_id, name, slug, summary, description, status, published_at)
       VALUES ($1, $2, $3, $4, 'Chè Shan Tuyết Cổ Thụ', $1::uuid::text, 'Chè Shan Tuyết', 'Mô tả', 'PUBLISHED', NOW())`,
      [ids.product, ids.vendor, ids.category, ids.province],
    );

    await ownerPool.query(
      `INSERT INTO product_variants (id, product_id, vendor_id, sku, name, price_minor, currency_code, is_default, is_active)
       VALUES ($1, $2, $3, 'CHE-SHAN-500', 'Hộp 500g', 200000, 'VND', true, true)`,
      [ids.variant, ids.product, ids.vendor],
    );

    await ownerPool.query(
      `INSERT INTO product_images (product_id, asset_id, sort_order)
       VALUES ($1, $2, 1)`,
      [ids.product, ids.imageAsset],
    );

    await ownerPool.query(
      `INSERT INTO product_certifications (product_id, vendor_id, star_rating, certificate_number, issuing_authority, issued_at, expires_at, document_asset_id, is_current, status, verified_at, verified_by_user_id)
       VALUES ($1, $2, 4, 'OCOP-123', 'UBND', NOW() - INTERVAL '1 day', NOW() + INTERVAL '1 year', $3, true, 'VERIFIED', NOW(), $4)`,
      [ids.product, ids.vendor, ids.documentAsset, ids.adminUser],
    );

    // 3. Tạo các chiến dịch Flash Sale: Active (đang chạy), Draft (bản thảo), Expired (đã hết hạn)
    await ownerPool.query(
      `INSERT INTO flash_sales (id, name, slug, starts_at, ends_at, status, published_at)
       VALUES ($1, 'Chiến dịch Đang diễn ra', 'active-fs-' || $1::uuid::text, NOW() - INTERVAL '1 hour', NOW() + INTERVAL '1 hour', 'PUBLISHED', NOW()),
              ($2, 'Chiến dịch Bản thảo', 'draft-fs-' || $2::uuid::text, NOW() + INTERVAL '1 day', NOW() + INTERVAL '2 day', 'DRAFT', NULL),
              ($3, 'Chiến dịch Đã kết thúc', 'expired-fs-' || $3::uuid::text, NOW() - INTERVAL '3 day', NOW() - INTERVAL '2 day', 'PUBLISHED', NOW() - INTERVAL '3 day')`,
      [ids.activeCampaign, ids.draftCampaign, ids.expiredCampaign],
    );

    // 4. Thêm sản phẩm vào chiến dịch Active
    await ownerPool.query(
      `INSERT INTO flash_sale_products (id, flash_sale_id, variant_id, price_minor, currency_code, sort_order)
       VALUES ($1, $2, $3, 150000, 'VND', 1)`,
      [ids.entryActive, ids.activeCampaign, ids.variant],
    );
  });

  afterAll(async () => {
    // Dọn dẹp dữ liệu test bằng ownerPool theo thứ tự quan hệ khóa ngoại
    await ownerPool.query('DELETE FROM flash_sale_products WHERE flash_sale_id IN ($1, $2, $3)', [
      ids.activeCampaign,
      ids.draftCampaign,
      ids.expiredCampaign,
    ]);
    await ownerPool.query('DELETE FROM flash_sales WHERE id IN ($1, $2, $3)', [
      ids.activeCampaign,
      ids.draftCampaign,
      ids.expiredCampaign,
    ]);
    await ownerPool.query('DELETE FROM product_certifications WHERE product_id = $1', [
      ids.product,
    ]);
    await ownerPool.query('DELETE FROM product_images WHERE product_id = $1', [ids.product]);
    await ownerPool.query('DELETE FROM product_variants WHERE product_id = $1', [ids.product]);
    await ownerPool.query('DELETE FROM products WHERE id = $1', [ids.product]);
    await ownerPool.query('DELETE FROM media_assets WHERE id IN ($1, $2)', [
      ids.imageAsset,
      ids.documentAsset,
    ]);
    await ownerPool.query('DELETE FROM categories WHERE id = $1', [ids.category]);
    await ownerPool.query('DELETE FROM provinces WHERE id = $1', [ids.province]);
    await ownerPool.query('DELETE FROM regions WHERE id = $1', [ids.region]);
    await ownerPool.query('DELETE FROM vendors WHERE id = $1', [ids.vendor]);
    await ownerPool.query('DELETE FROM users WHERE id = $1', [ids.adminUser]);

    await ownerPool.end();
    await appPool.end();
  });

  it('Storefront RLS: Khách vãng lai chỉ nhìn thấy chiến dịch Flash Sale đang diễn ra trong khung giờ hợp lệ', async () => {
    const client = await appPool.connect();
    try {
      await client.query('BEGIN');
      await setAccessMode(client, 'public');

      const res = await client.query<{ id: string; name: string }>(
        'SELECT id, name FROM flash_sales WHERE id IN ($1, $2, $3)',
        [ids.activeCampaign, ids.draftCampaign, ids.expiredCampaign],
      );

      // Khách chỉ thấy duy nhất chiến dịch Active, không thấy Draft hay Expired
      expect(res.rows).toHaveLength(1);
      expect(res.rows[0]?.id).toBe(ids.activeCampaign);

      await client.query('ROLLBACK');
    } finally {
      client.release();
    }
  });

  it('Storefront RLS: Khách vãng lai đọc được entry sản phẩm Flash Sale đạt chuẩn', async () => {
    const client = await appPool.connect();
    try {
      await client.query('BEGIN');
      await setAccessMode(client, 'public');

      const res = await client.query<{ id: string; price_minor: string }>(
        'SELECT id, price_minor FROM flash_sale_products WHERE flash_sale_id = $1',
        [ids.activeCampaign],
      );

      expect(res.rows).toHaveLength(1);
      expect(res.rows[0]?.id).toBe(ids.entryActive);
      expect(res.rows[0]?.price_minor).toBe('150000');

      await client.query('ROLLBACK');
    } finally {
      client.release();
    }
  });

  it('Storefront RLS: Khách vãng lai không có quyền chèn dữ liệu vào flash_sales (WITH CHECK chặn)', async () => {
    const client = await appPool.connect();
    try {
      await client.query('BEGIN');
      await setAccessMode(client, 'public');

      const insertPromise = client.query(
        `INSERT INTO flash_sales (id, name, slug, starts_at, ends_at, status)
         VALUES ($1, 'Hack Flash Sale', 'hack-fs', NOW(), NOW() + INTERVAL '1 hour', 'PUBLISHED')`,
        [randomUUID()],
      );

      await expect(insertPromise).rejects.toThrow();

      await client.query('ROLLBACK');
    } finally {
      client.release();
    }
  });

  it('PostgreSQL Exclusion Constraint: Không thể xuất bản hai chiến dịch có khung giờ trùng lặp nhau', async () => {
    const client = await ownerPool.connect();
    const overlappingId = randomUUID();
    try {
      // Cố tình tạo một chiến dịch PUBLISHED khác trùng khung giờ với activeCampaign
      const insertOverlapPromise = client.query(
        `INSERT INTO flash_sales (id, name, slug, starts_at, ends_at, status, published_at)
         VALUES ($1, 'Chiến dịch Trùng lặp', 'overlap-fs-' || $1::uuid::text, NOW() - INTERVAL '30 minutes', NOW() + INTERVAL '30 minutes', 'PUBLISHED', NOW())`,
        [overlappingId],
      );

      await expect(insertOverlapPromise).rejects.toThrow();
    } finally {
      await client.query('DELETE FROM flash_sales WHERE id = $1', [overlappingId]);
      client.release();
    }
  });
});
