import { randomUUID } from 'node:crypto';

import { Pool, type PoolClient } from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { getEnv } from '@/config/index.js';

const ids = {
  adminUser: randomUUID(),
  vendorActive: randomUUID(),
  vendorInactive: randomUUID(),
  region: randomUUID(),
  province: randomUUID(),
  category: randomUUID(),
  productPublic: randomUUID(),
  productDraft: randomUUID(),
  variantPublic: randomUUID(),
  variantDraft: randomUUID(),
  coverAssetPublic: randomUUID(),
  desktopAssetPublic: randomUUID(),
  mobileAssetPublic: randomUUID(),
  documentAsset: randomUUID(),
  // Stories
  storyPublic: randomUUID(),
  storyDraft: randomUUID(),
  storyWithInactiveVendor: randomUUID(),
  // Banners
  bannerPublic: randomUUID(),
  bannerDraft: randomUUID(),
  bannerExpired: randomUUID(),
  bannerInvalidTarget: randomUUID(),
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

describe('Content (Banners & Stories) RLS & Integration Tests', () => {
  beforeAll(async () => {
    ownerPool = new Pool({ connectionString: getEnv().MIGRATION_DATABASE_URL, max: 1 });
    appPool = new Pool({ connectionString: getEnv().DATABASE_URL, max: 1 });

    // 1. Tạo Users, Vendors, Region, Province, Category
    await ownerPool.query(
      `INSERT INTO users (id, email, password_hash, full_name, role)
       VALUES ($1, $1::uuid::text || '@example.test', 'secret', 'Admin Content Test', 'PLATFORM_ADMIN')`,
      [ids.adminUser],
    );

    await ownerPool.query(
      `INSERT INTO vendors (id, name, slug, is_active, operational_status)
       VALUES ($1, 'HTX Nông nghiệp Hoạt động', 'vendor-active-' || $1::uuid::text, true, 'READY_FOR_SALE'),
              ($2, 'HTX Tạm dừng hoạt động', 'vendor-inactive-' || $2::uuid::text, false, 'OFFLINE')`,
      [ids.vendorActive, ids.vendorInactive],
    );

    await ownerPool.query(
      `INSERT INTO regions (id, code, slug, name, is_active)
       VALUES ($1, 'DBSCL-TEST', 'dbscl-test-' || $1::uuid::text, 'Đồng bằng Sông Cửu Long', true)`,
      [ids.region],
    );

    await ownerPool.query(
      `INSERT INTO provinces (id, code, name, region_id, is_active)
       VALUES ($1, '69-TEST', 'Cà Mau Test', $2, true)`,
      [ids.province, ids.region],
    );

    await ownerPool.query(
      `INSERT INTO categories (id, name, slug, is_active)
       VALUES ($1, 'Đặc sản Cà Mau', 'dac-san-ca-mau-' || $1::uuid::text, true)`,
      [ids.category],
    );

    // 2. Media Assets (PUBLIC/PUBLISHED)
    await ownerPool.query(
      `INSERT INTO media_assets (id, storage_key, original_file_name, mime_type, size_bytes, width, height, visibility, status, created_by_user_id)
       VALUES ($1, 'public/' || $1::uuid::text || '-cover.jpg', 'cover.jpg', 'image/jpeg', 1024, 800, 600, 'PUBLIC', 'PUBLISHED', $4),
              ($2, 'public/' || $2::uuid::text || '-desktop.jpg', 'desktop.jpg', 'image/jpeg', 1024, 1920, 600, 'PUBLIC', 'PUBLISHED', $4),
              ($3, 'public/' || $3::uuid::text || '-mobile.jpg', 'mobile.jpg', 'image/jpeg', 1024, 600, 800, 'PUBLIC', 'PUBLISHED', $4),
              ($5, 'private/' || $5::uuid::text || '-cert.pdf', 'cert.pdf', 'application/pdf', 2048, NULL, NULL, 'PRIVATE', 'VERIFIED', $4)`,
      [
        ids.coverAssetPublic,
        ids.desktopAssetPublic,
        ids.mobileAssetPublic,
        ids.adminUser,
        ids.documentAsset,
      ],
    );

    // 3. Tạo sản phẩm công khai và sản phẩm bản nháp để test Banner CTA Target
    await ownerPool.query(
      `INSERT INTO products (id, vendor_id, category_id, origin_province_id, name, slug, summary, description, status, published_at)
       VALUES ($1, $2, $3, $4, 'Mật ong Rừng U Minh', 'mat-ong-u-minh-' || $1::uuid::text, 'Tóm tắt', 'Mô tả', 'PUBLISHED', NOW()),
              ($5, $2, $3, $4, 'Sản phẩm Nháp', 'san-pham-nhap-' || $5::uuid::text, 'Tóm tắt', 'Mô tả', 'DRAFT', NULL)`,
      [ids.productPublic, ids.vendorActive, ids.category, ids.province, ids.productDraft],
    );

    await ownerPool.query(
      `INSERT INTO product_variants (id, product_id, vendor_id, sku, name, price_minor, currency_code, is_default, is_active)
       VALUES ($1, $2, $3, 'MO-500ML', 'Chai 500ml', 180000, 'VND', true, true),
              ($4, $5, $3, 'NHAP-SKU', 'Biến thể nháp', 100000, 'VND', true, true)`,
      [ids.variantPublic, ids.productPublic, ids.vendorActive, ids.variantDraft, ids.productDraft],
    );

    await ownerPool.query(
      `INSERT INTO product_images (product_id, asset_id, sort_order)
       VALUES ($1, $2, 1)`,
      [ids.productPublic, ids.coverAssetPublic],
    );

    await ownerPool.query(
      `INSERT INTO product_certifications (product_id, vendor_id, star_rating, certificate_number, issuing_authority, issued_at, expires_at, document_asset_id, is_current, status, verified_at, verified_by_user_id)
       VALUES ($1, $2, 4, 'OCOP-69', 'UBND Cà Mau', NOW() - INTERVAL '1 day', NOW() + INTERVAL '1 year', $3, true, 'VERIFIED', NOW(), $4)`,
      [ids.productPublic, ids.vendorActive, ids.documentAsset, ids.adminUser],
    );

    // 4. Stories Fixtures
    await ownerPool.query(
      `INSERT INTO stories (id, title, slug, excerpt, body, cover_asset_id, vendor_id, province_id, is_featured, featured_sort_order, status, published_at)
       VALUES ($1, 'Chuyện Người Giữ Rừng U Minh', 'chuyen-rung-u-minh-' || $1::uuid::text, 'Tóm tắt câu chuyện', 'Nội dung câu chuyện Markdown an toàn', $4, $5, $6, true, 1, 'PUBLISHED', NOW()),
              ($2, 'Chuyện Bản Thảo Chưa Xuất Bản', 'chuyen-ban-thao-' || $2::uuid::text, 'Tóm tắt nháp', 'Nội dung Markdown nháp', $4, $5, $6, false, 0, 'DRAFT', NULL),
              ($3, 'Chuyện Của Vendor Bị Khóa', 'chuyen-vendor-khoa-' || $3::uuid::text, 'Tóm tắt vendor khóa', 'Nội dung Markdown', $4, $7, $6, false, 0, 'PUBLISHED', NOW())`,
      [
        ids.storyPublic,
        ids.storyDraft,
        ids.storyWithInactiveVendor,
        ids.coverAssetPublic,
        ids.vendorActive,
        ids.province,
        ids.vendorInactive,
      ],
    );

    // 5. Banners Fixtures
    // Banner 1: Hợp lệ, đang chạy, target PRODUCT hợp lệ
    // Banner 2: DRAFT
    // Banner 3: Hết hạn (ends_at trong quá khứ)
    // Banner 4: Target PRODUCT nháp (không công khai) -> banner_is_public phải trả false
    const validProductSlug = 'mat-ong-u-minh-' + ids.productPublic;
    const draftProductSlug = 'san-pham-nhap-' + ids.productDraft;

    await ownerPool.query(
      `INSERT INTO banners (id, title, description, desktop_asset_id, mobile_asset_id, placement, cta_label, target_type, target_value, starts_at, ends_at, sort_order, status, published_at)
       VALUES ($1, 'Banner Trang Chủ Hợp Lệ', 'Mô tả banner 1', $5, $6, 'HOME_HERO', 'Xem sản phẩm', 'PRODUCT', $7, NOW() - INTERVAL '1 hour', NOW() + INTERVAL '10 day', 1, 'PUBLISHED', NOW()),
              ($2, 'Banner Bản Thảo', 'Mô tả banner 2', $5, NULL, 'HOME_HERO', NULL, NULL, NULL, NOW(), NOW() + INTERVAL '10 day', 2, 'DRAFT', NULL),
              ($3, 'Banner Hết Hạn', 'Mô tả banner 3', $5, NULL, 'HOME_HERO', NULL, NULL, NULL, NOW() - INTERVAL '20 day', NOW() - INTERVAL '10 day', 3, 'PUBLISHED', NOW() - INTERVAL '20 day'),
              ($4, 'Banner Trỏ Sản Phẩm Nháp', 'Mô tả banner 4', $5, NULL, 'HOME_HERO', 'Xem ngay', 'PRODUCT', $8, NOW() - INTERVAL '1 hour', NOW() + INTERVAL '10 day', 4, 'PUBLISHED', NOW())`,
      [
        ids.bannerPublic,
        ids.bannerDraft,
        ids.bannerExpired,
        ids.bannerInvalidTarget,
        ids.desktopAssetPublic,
        ids.mobileAssetPublic,
        JSON.stringify({ productSlug: validProductSlug }),
        JSON.stringify({ productSlug: draftProductSlug }),
      ],
    );
  });

  afterAll(async () => {
    await ownerPool.query('DELETE FROM banners WHERE id IN ($1, $2, $3, $4)', [
      ids.bannerPublic,
      ids.bannerDraft,
      ids.bannerExpired,
      ids.bannerInvalidTarget,
    ]);
    await ownerPool.query('DELETE FROM stories WHERE id IN ($1, $2, $3)', [
      ids.storyPublic,
      ids.storyDraft,
      ids.storyWithInactiveVendor,
    ]);
    await ownerPool.query('DELETE FROM product_certifications WHERE product_id IN ($1, $2)', [
      ids.productPublic,
      ids.productDraft,
    ]);
    await ownerPool.query('DELETE FROM product_images WHERE product_id IN ($1, $2)', [
      ids.productPublic,
      ids.productDraft,
    ]);
    await ownerPool.query('DELETE FROM product_variants WHERE product_id IN ($1, $2)', [
      ids.productPublic,
      ids.productDraft,
    ]);
    await ownerPool.query('DELETE FROM products WHERE id IN ($1, $2)', [
      ids.productPublic,
      ids.productDraft,
    ]);
    await ownerPool.query('DELETE FROM media_assets WHERE id IN ($1, $2, $3, $4)', [
      ids.coverAssetPublic,
      ids.desktopAssetPublic,
      ids.mobileAssetPublic,
      ids.documentAsset,
    ]);
    await ownerPool.query('DELETE FROM categories WHERE id = $1', [ids.category]);
    await ownerPool.query('DELETE FROM provinces WHERE id = $1', [ids.province]);
    await ownerPool.query('DELETE FROM regions WHERE id = $1', [ids.region]);
    await ownerPool.query('DELETE FROM vendors WHERE id IN ($1, $2)', [
      ids.vendorActive,
      ids.vendorInactive,
    ]);
    await ownerPool.query('DELETE FROM users WHERE id = $1', [ids.adminUser]);

    await ownerPool.end();
    await appPool.end();
  });

  /* ==========================================================================
     Stories RLS
     ========================================================================== */

  it('Storefront RLS: Khách vãng lai chỉ đọc được story PUBLISHED có vendor hoạt động', async () => {
    const client = await appPool.connect();
    try {
      await client.query('BEGIN');
      await setAccessMode(client, 'public');

      const res = await client.query<{ id: string }>(
        'SELECT id FROM stories WHERE id IN ($1, $2, $3)',
        [ids.storyPublic, ids.storyDraft, ids.storyWithInactiveVendor],
      );

      // Chỉ thấy duy nhất storyPublic
      expect(res.rows).toHaveLength(1);
      expect(res.rows[0]?.id).toBe(ids.storyPublic);

      await client.query('ROLLBACK');
    } finally {
      client.release();
    }
  });

  /* ==========================================================================
     Banners RLS
     ========================================================================== */

  it('Storefront RLS: Khách vãng lai chỉ đọc được banner PUBLISHED, còn hạn và có CTA hợp lệ', async () => {
    const client = await appPool.connect();
    try {
      await client.query('BEGIN');
      await setAccessMode(client, 'public');

      const res = await client.query<{ id: string }>(
        'SELECT id FROM banners WHERE id IN ($1, $2, $3, $4)',
        [ids.bannerPublic, ids.bannerDraft, ids.bannerExpired, ids.bannerInvalidTarget],
      );

      // Chỉ thấy duy nhất bannerPublic
      expect(res.rows).toHaveLength(1);
      expect(res.rows[0]?.id).toBe(ids.bannerPublic);

      await client.query('ROLLBACK');
    } finally {
      client.release();
    }
  });

  /* ==========================================================================
     Public Mutation Protection
     ========================================================================== */

  it('Storefront RLS: Khách vãng lai không được phép chèn dữ liệu vào bảng stories hoặc banners', async () => {
    const client = await appPool.connect();
    try {
      await client.query('BEGIN');
      await setAccessMode(client, 'public');

      const storyInsert = client.query(
        `INSERT INTO stories (id, title, slug, excerpt, body, cover_asset_id, status)
         VALUES ($1, 'Hack Story', 'hack-story', 'Excerpt', 'Body', $2, 'PUBLISHED')`,
        [randomUUID(), ids.coverAssetPublic],
      );
      await expect(storyInsert).rejects.toThrow();

      const bannerInsert = client.query(
        `INSERT INTO banners (id, title, desktop_asset_id, placement, starts_at, status)
         VALUES ($1, 'Hack Banner', $2, 'HOME_HERO', NOW(), 'PUBLISHED')`,
        [randomUUID(), ids.desktopAssetPublic],
      );
      await expect(bannerInsert).rejects.toThrow();

      await client.query('ROLLBACK');
    } finally {
      client.release();
    }
  });
});
