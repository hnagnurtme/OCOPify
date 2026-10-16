import '../src/core/telemetry/tracer.js';

import { randomUUID } from 'node:crypto';

import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { Pool } from 'pg';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { AppModule } from '../src/app.module.js';
import { getEnv } from '../src/config/index.js';
import { AccessTokenService } from '../src/core/auth/access-token.service.js';
import { RedisService } from '../src/core/redis/redis.service.js';
import { STORAGE_PROVIDER } from '../src/integrations/storage/index.js';
import { setupGlobals, setupRouting } from '../src/setup.js';

const ids = {
  adminUser: randomUUID(),
  customerUser: randomUUID(),
  vendorUser: randomUUID(),
  vendor: randomUUID(),
  inactiveVendor: randomUUID(),
  region: randomUUID(),
  province: randomUUID(),
  category: randomUUID(),
  desktopAsset: randomUUID(),
  mobileAsset: randomUUID(),
  coverAsset: randomUUID(),
  privateAsset: randomUUID(),
};

let ownerPool: Pool;
let app: INestApplication;
let adminToken: string;
let customerToken: string;
let vendorToken: string;

describe('Contents (Banners & Stories) HTTP Lifecycle with RLS', () => {
  beforeAll(async () => {
    ownerPool = new Pool({ connectionString: getEnv().MIGRATION_DATABASE_URL, max: 1 });

    // 1. Tạo dữ liệu nền tảng: Users, Vendors, Region, Province, Category, Media Assets
    await ownerPool.query(
      `INSERT INTO users (id, email, password_hash, full_name, role)
       VALUES ($1, $1::uuid::text || '@example.test', 'secret', 'Admin Content Test', 'PLATFORM_ADMIN'),
              ($2, $2::uuid::text || '@example.test', 'secret', 'Customer Content Test', 'CUSTOMER')`,
      [ids.adminUser, ids.customerUser],
    );

    await ownerPool.query(
      `INSERT INTO vendors (id, name, slug, is_active, operational_status)
       VALUES ($1, 'HTX Nông nghiệp HT', 'htx-nong-nghiep-' || $1::uuid::text, true, 'READY_FOR_SALE'),
              ($2, 'HTX Ngừng Hoạt Động', 'htx-ngung-hoat-dong-' || $2::uuid::text, false, 'READY_FOR_SALE')`,
      [ids.vendor, ids.inactiveVendor],
    );

    await ownerPool.query(
      `INSERT INTO users (id, email, password_hash, full_name, role, vendor_id)
       VALUES ($1, $1::uuid::text || '@example.test', 'secret', 'Vendor User Test', 'VENDOR_ADMIN', $2)`,
      [ids.vendorUser, ids.vendor],
    );

    // Xóa rác nếu sót lại
    await ownerPool.query(
      "DELETE FROM banners WHERE desktop_asset_id IN (SELECT id FROM media_assets WHERE storage_key IN ('public/desktop.jpg', 'public/mobile.jpg', 'public/cover.jpg'))",
    );
    await ownerPool.query(
      "DELETE FROM stories WHERE cover_asset_id IN (SELECT id FROM media_assets WHERE storage_key IN ('public/desktop.jpg', 'public/mobile.jpg', 'public/cover.jpg'))",
    );
    await ownerPool.query(
      "DELETE FROM media_assets WHERE storage_key IN ('public/desktop.jpg', 'public/mobile.jpg', 'public/cover.jpg')",
    );
    await ownerPool.query(
      "DELETE FROM stories WHERE province_id IN (SELECT id FROM provinces WHERE code = 'PROV-TEST')",
    );
    await ownerPool.query("DELETE FROM provinces WHERE code = 'PROV-TEST'");
    await ownerPool.query("DELETE FROM regions WHERE code = 'REG-TEST'");

    await ownerPool.query(
      `INSERT INTO regions (id, code, slug, name, is_active)
       VALUES ($1, 'R-' || $1::uuid::text, 'reg-test-' || $1::uuid::text, 'Vùng Thử Nghiệm', true)`,
      [ids.region],
    );

    await ownerPool.query(
      `INSERT INTO provinces (id, code, name, region_id, is_active)
       VALUES ($1, 'P-' || $1::uuid::text, 'Tỉnh Thử Nghiệm', $2, true)`,
      [ids.province, ids.region],
    );

    await ownerPool.query(
      `INSERT INTO categories (id, name, slug, is_active)
       VALUES ($1, 'Đặc sản Vùng miền', 'dac-san-' || $1::uuid::text, true)`,
      [ids.category],
    );

    await ownerPool.query(
      `INSERT INTO media_assets (id, storage_key, original_file_name, mime_type, size_bytes, width, height, visibility, status, created_by_user_id)
       VALUES ($1, 'public/desktop-' || $1::uuid::text || '.jpg', 'desktop.jpg', 'image/jpeg', 1024, 1920, 600, 'PUBLIC', 'PUBLISHED', $5),
              ($2, 'public/mobile-' || $2::uuid::text || '.jpg', 'mobile.jpg', 'image/jpeg', 1024, 600, 800, 'PUBLIC', 'PUBLISHED', $5),
              ($3, 'public/cover-' || $3::uuid::text || '.jpg', 'cover.jpg', 'image/jpeg', 1024, 800, 600, 'PUBLIC', 'PUBLISHED', $5),
              ($4, 'private/secret-' || $4::uuid::text || '.jpg', 'secret.jpg', 'image/jpeg', 1024, 800, 600, 'PRIVATE', 'VERIFIED', $5)`,
      [ids.desktopAsset, ids.mobileAsset, ids.coverAsset, ids.privateAsset, ids.adminUser],
    );

    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(STORAGE_PROVIDER)
      .useValue({ getPublicUrl: (key: string) => `https://images.example.test/${key}` })
      .compile();

    app = moduleRef.createNestApplication({ bufferLogs: true });
    setupGlobals(app);
    setupRouting(app, getEnv());
    await app.get(RedisService).ping();
    await app.init();

    const tokens = app.get(AccessTokenService);
    adminToken = (
      await tokens.issue({
        sub: ids.adminUser,
        email: `${ids.adminUser}@example.test`,
        role: 'PLATFORM_ADMIN',
      })
    ).token;

    customerToken = (
      await tokens.issue({
        sub: ids.customerUser,
        email: `${ids.customerUser}@example.test`,
        role: 'CUSTOMER',
      })
    ).token;

    vendorToken = (
      await tokens.issue({
        sub: ids.vendorUser,
        email: `${ids.vendorUser}@example.test`,
        role: 'VENDOR_ADMIN',
        vendorId: ids.vendor,
      })
    ).token;
  });

  afterAll(async () => {
    if (app) await app.close();
    await ownerPool.query('DELETE FROM audit_logs WHERE actor_id IN ($1, $2, $3)', [
      ids.adminUser,
      ids.customerUser,
      ids.vendorUser,
    ]);
    await ownerPool.query('DELETE FROM banners WHERE desktop_asset_id IN ($1, $2, $3, $4)', [
      ids.desktopAsset,
      ids.mobileAsset,
      ids.coverAsset,
      ids.privateAsset,
    ]);
    await ownerPool.query('DELETE FROM stories WHERE cover_asset_id IN ($1, $2, $3, $4)', [
      ids.desktopAsset,
      ids.mobileAsset,
      ids.coverAsset,
      ids.privateAsset,
    ]);
    await ownerPool.query('DELETE FROM media_assets WHERE id IN ($1, $2, $3, $4)', [
      ids.desktopAsset,
      ids.mobileAsset,
      ids.coverAsset,
      ids.privateAsset,
    ]);
    await ownerPool.query('DELETE FROM categories WHERE id = $1', [ids.category]);
    await ownerPool.query('DELETE FROM provinces WHERE id = $1', [ids.province]);
    await ownerPool.query('DELETE FROM regions WHERE id = $1', [ids.region]);
    await ownerPool.query('DELETE FROM users WHERE id IN ($1, $2, $3)', [
      ids.adminUser,
      ids.customerUser,
      ids.vendorUser,
    ]);
    await ownerPool.query('DELETE FROM vendors WHERE id IN ($1, $2)', [
      ids.vendor,
      ids.inactiveVendor,
    ]);

    await ownerPool.end();
  });

  /* ==========================================================================
     Banner HTTP Flow: Create -> Detail -> Update -> Publish -> Public -> Unpublish
     ========================================================================== */

  it('Banners Lifecycle: Quản trị viên tạo, sửa, xuất bản và gỡ xuất bản banner thành công', async () => {
    const server = app.getHttpServer();

    // 1. Admin Tạo Banner mới (DRAFT)
    const createRes = await request(server)
      .post('/api/v1/admin/banners')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        title: 'Banner Khuyến Mãi Mùa Thu',
        description: 'Mô tả banner kiểm thử HTTP',
        desktopAssetId: ids.desktopAsset,
        mobileAssetId: ids.mobileAsset,
        cta: {
          type: 'CATALOG',
          label: 'Xem ngay',
          regionCode: `R-${ids.region}`,
          provinceCode: `P-${ids.province}`,
        },
        placement: 'HOME_HERO',
        startsAt: new Date(Date.now() - 3600_000).toISOString(),
        endsAt: new Date(Date.now() + 86400_000 * 7).toISOString(),
        sortOrder: 1,
      });

    expect(createRes.status).toBe(201);
    const createdData = createRes.body.data;
    expect(createdData).toBeDefined();
    expect(createdData.id).toBeDefined();
    expect(createdData.status).toBe('DRAFT');
    expect(createdData.title).toBe('Banner Khuyến Mãi Mùa Thu');
    const bannerId = createdData.id as string;

    // 2. Admin Lấy Chi Tiết Banner
    const detailRes = await request(server)
      .get(`/api/v1/admin/banners/${bannerId}`)
      .set('Authorization', `Bearer ${adminToken}`);

    expect(detailRes.status).toBe(200);
    const detailData = detailRes.body.data;
    expect(detailData.id).toBe(bannerId);
    expect(detailData.status).toBe('DRAFT');
    expect(detailData.desktopImage.url).toContain('desktop-');

    // 3. Khách vãng lai xem Storefront -> Banner DRAFT không xuất hiện
    const publicBeforeRes = await request(server).get('/api/v1/banners?placement=HOME_HERO');
    expect(publicBeforeRes.status).toBe(200);
    const publicBeforeData = (publicBeforeRes.body.data ?? []) as { id: string }[];
    const foundBefore = publicBeforeData.some((b) => b.id === bannerId);
    expect(foundBefore).toBe(false);

    // 4. Admin Cập Nhật Banner
    const updateRes = await request(server)
      .patch(`/api/v1/admin/banners/${bannerId}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        title: 'Banner Khuyến Mãi Mùa Thu - Đã Cập Nhật',
        sortOrder: 5,
      });

    expect(updateRes.status).toBe(200);
    const updateData = updateRes.body.data;
    expect(updateData.title).toBe('Banner Khuyến Mãi Mùa Thu - Đã Cập Nhật');
    expect(updateData.sortOrder).toBe(5);

    // 5. Admin Xuất Bản Banner (PUBLISHED)
    const publishRes = await request(server)
      .post(`/api/v1/admin/banners/${bannerId}/publication`)
      .set('Authorization', `Bearer ${adminToken}`);

    expect(publishRes.status).toBe(200);
    const publishData = publishRes.body.data;
    expect(publishData.status).toBe('PUBLISHED');
    expect(publishData.publishedAt).toBeDefined();

    // 6. Khách vãng lai xem Storefront -> Banner ĐÃ xuất hiện
    const publicAfterRes = await request(server).get('/api/v1/banners?placement=HOME_HERO');
    expect(publicAfterRes.status).toBe(200);
    const publicAfterData = (publicAfterRes.body.data ?? []) as { id: string }[];
    const foundAfter = publicAfterData.some((b) => b.id === bannerId);
    expect(foundAfter).toBe(true);

    // 7. Admin Hủy Xuất Bản Banner (về DRAFT)
    const unpublishRes = await request(server)
      .delete(`/api/v1/admin/banners/${bannerId}/publication`)
      .set('Authorization', `Bearer ${adminToken}`);

    expect(unpublishRes.status).toBe(200);
    const unpublishData = unpublishRes.body.data;
    expect(unpublishData.status).toBe('DRAFT');

    // 8. Khách vãng lai xem Storefront -> Banner biến mất
    const publicFinalRes = await request(server).get('/api/v1/banners?placement=HOME_HERO');
    expect(publicFinalRes.status).toBe(200);
    const publicFinalData = (publicFinalRes.body.data ?? []) as { id: string }[];
    const foundFinal = publicFinalData.some((b) => b.id === bannerId);
    expect(foundFinal).toBe(false);
  });

  /* ==========================================================================
     Story HTTP Flow: Create -> Detail -> Update -> Publish -> Public -> Unpublish
     ========================================================================== */

  it('Stories Lifecycle: Quản trị viên tạo, sửa, xuất bản và gỡ xuất bản story thành công', async () => {
    const server = app.getHttpServer();
    const storySlug = `cau-chuyen-mat-ong-${randomUUID()}`;

    // 1. Admin Tạo Story mới (DRAFT)
    const createRes = await request(server)
      .post('/api/v1/admin/stories')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        title: 'Hành trình mật ong hoa rừng',
        slug: storySlug,
        excerpt: 'Đoạn trích giới thiệu câu chuyện OCOP.',
        body: 'Nội dung câu chuyện Markdown an toàn với [liên kết](https://ocop.gov.vn).',
        coverAssetId: ids.coverAsset,
        provinceCode: `P-${ids.province}`,
        isFeatured: true,
        featuredSortOrder: 1,
      });

    expect(createRes.status).toBe(201);
    const createdData = createRes.body.data;
    expect(createdData).toBeDefined();
    expect(createdData.id).toBeDefined();
    expect(createdData.status).toBe('DRAFT');
    expect(createdData.slug).toBe(storySlug);
    const storyId = createdData.id as string;

    // 2. Admin Lấy Chi Tiết Story
    const detailRes = await request(server)
      .get(`/api/v1/admin/stories/${storyId}`)
      .set('Authorization', `Bearer ${adminToken}`);

    expect(detailRes.status).toBe(200);
    const detailData = detailRes.body.data;
    expect(detailData.id).toBe(storyId);
    expect(detailData.status).toBe('DRAFT');
    expect(detailData.readingTimeMinutes).toBeGreaterThanOrEqual(1);

    // 3. Khách vãng lai xem Story công khai -> Bị 404 vì đang DRAFT
    const publicBeforeRes = await request(server).get(`/api/v1/stories/${storySlug}`);
    expect(publicBeforeRes.status).toBe(404);

    // 4. Admin Cập Nhật Story
    const updateRes = await request(server)
      .patch(`/api/v1/admin/stories/${storyId}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        title: 'Hành trình mật ong hoa rừng - Bản cập nhật',
        excerpt: 'Đoạn trích mới cập nhật.',
      });

    expect(updateRes.status).toBe(200);
    const updateData = updateRes.body.data;
    expect(updateData.title).toBe('Hành trình mật ong hoa rừng - Bản cập nhật');

    // 5. Admin Xuất Bản Story (PUBLISHED)
    const publishRes = await request(server)
      .post(`/api/v1/admin/stories/${storyId}/publication`)
      .set('Authorization', `Bearer ${adminToken}`);

    expect(publishRes.status).toBe(200);
    const publishData = publishRes.body.data;
    expect(publishData.status).toBe('PUBLISHED');
    expect(publishData.publishedAt).toBeDefined();

    // 6. Khách vãng lai xem Story công khai -> ĐÃ đọc được (200)
    const publicAfterRes = await request(server).get(`/api/v1/stories/${storySlug}`);
    expect(publicAfterRes.status).toBe(200);
    const publicAfterData = publicAfterRes.body.data;
    expect(publicAfterData.title).toBe('Hành trình mật ong hoa rừng - Bản cập nhật');
    expect(publicAfterData.slug).toBe(storySlug);

    // 7. Admin Hủy Xuất Bản Story (về DRAFT)
    const unpublishRes = await request(server)
      .delete(`/api/v1/admin/stories/${storyId}/publication`)
      .set('Authorization', `Bearer ${adminToken}`);

    expect(unpublishRes.status).toBe(200);
    const unpublishData = unpublishRes.body.data;
    expect(unpublishData.status).toBe('DRAFT');

    // 8. Khách vãng lai xem Story công khai -> Trả về 404
    const publicFinalRes = await request(server).get(`/api/v1/stories/${storySlug}`);
    expect(publicFinalRes.status).toBe(404);
  });

  /* ==========================================================================
     RBAC & Authorization Guard Tests (401 & 403)
     ========================================================================== */
  describe('RBAC & Authorization Guard Tests', () => {
    it('Khách vãng lai (không token) bị chặn 401 khi gọi endpoint quản trị banner và story', async () => {
      const server = app.getHttpServer();

      const getBannersRes = await request(server).get('/api/v1/admin/banners');
      expect(getBannersRes.status).toBe(401);

      const postBannerRes = await request(server).post('/api/v1/admin/banners').send({});
      expect(postBannerRes.status).toBe(401);

      const getStoriesRes = await request(server).get('/api/v1/admin/stories');
      expect(getStoriesRes.status).toBe(401);

      const postStoryRes = await request(server).post('/api/v1/admin/stories').send({});
      expect(postStoryRes.status).toBe(401);
    });

    it('Khách hàng (CUSTOMER) bị chặn 403 khi gọi endpoint quản trị banner và story', async () => {
      const server = app.getHttpServer();

      const getBannersRes = await request(server)
        .get('/api/v1/admin/banners')
        .set('Authorization', `Bearer ${customerToken}`);
      expect(getBannersRes.status).toBe(403);

      const postBannerRes = await request(server)
        .post('/api/v1/admin/banners')
        .set('Authorization', `Bearer ${customerToken}`)
        .send({});
      expect(postBannerRes.status).toBe(403);

      const getStoriesRes = await request(server)
        .get('/api/v1/admin/stories')
        .set('Authorization', `Bearer ${customerToken}`);
      expect(getStoriesRes.status).toBe(403);

      const postStoryRes = await request(server)
        .post('/api/v1/admin/stories')
        .set('Authorization', `Bearer ${customerToken}`)
        .send({});
      expect(postStoryRes.status).toBe(403);
    });

    it('Nhà cung cấp (VENDOR_ADMIN) bị chặn 403 khi tạo banner hoặc story quản trị', async () => {
      const server = app.getHttpServer();

      const postBannerRes = await request(server)
        .post('/api/v1/admin/banners')
        .set('Authorization', `Bearer ${vendorToken}`)
        .send({});
      expect(postBannerRes.status).toBe(403);

      const postStoryRes = await request(server)
        .post('/api/v1/admin/stories')
        .set('Authorization', `Bearer ${vendorToken}`)
        .send({});
      expect(postStoryRes.status).toBe(403);
    });
  });

  /* ==========================================================================
     Media Asset Visibility Validation (422)
     ========================================================================== */
  describe('Media Asset Visibility Enforcement', () => {
    it('Từ chối tạo banner với ảnh có visibility PRIVATE (422)', async () => {
      const server = app.getHttpServer();
      const res = await request(server)
        .post('/api/v1/admin/banners')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          title: 'Banner Dùng Ảnh Riêng Tư',
          description: 'Mô tả',
          desktopAssetId: ids.privateAsset,
          placement: 'HOME_HERO',
          startsAt: new Date(Date.now() - 3600_000).toISOString(),
          sortOrder: 1,
        });

      expect(res.status).toBe(422);
      expect(res.body.code).toBe('INVALID_MEDIA_OPERATION');
    });

    it('Từ chối tạo story với ảnh bìa có visibility PRIVATE (422)', async () => {
      const server = app.getHttpServer();
      const res = await request(server)
        .post('/api/v1/admin/stories')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          title: 'Story Dùng Ảnh Riêng Tư',
          slug: `story-private-${randomUUID()}`,
          excerpt: 'Tóm tắt câu chuyện',
          body: 'Nội dung câu chuyện Markdown',
          coverAssetId: ids.privateAsset,
        });

      expect(res.status).toBe(422);
      expect(res.body.code).toBe('INVALID_MEDIA_OPERATION');
    });
  });

  /* ==========================================================================
     Target Eligibility & Publication State Machine Constraints (409 & 422)
     ========================================================================== */
  describe('CTA Target Eligibility & State Machine Constraints', () => {
    it('Từ chối tạo banner với CTA target không tồn tại (422)', async () => {
      const server = app.getHttpServer();
      const res = await request(server)
        .post('/api/v1/admin/banners')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          title: 'Banner Target Không Tồn Tại',
          desktopAssetId: ids.desktopAsset,
          cta: {
            type: 'PRODUCT',
            label: 'Xem sản phẩm',
            productSlug: 'san-pham-khong-ton-tai-xyz',
          },
          placement: 'HOME_HERO',
          startsAt: new Date(Date.now() - 3600_000).toISOString(),
          sortOrder: 1,
        });

      expect(res.status).toBe(422);
      expect(res.body.code).toBe('BANNER_TARGET_INVALID');
    });

    it('Từ chối xuất bản banner khi đích đến bị vô hiệu hóa sau khi tạo (422) và kiểm tra Conflict (409)', async () => {
      const server = app.getHttpServer();
      const catSlug = `dac-san-${ids.category}`;

      // 1. Tạo banner DRAFT với target Category đang hợp lệ
      const createRes = await request(server)
        .post('/api/v1/admin/banners')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          title: 'Banner Chờ Kiểm Tra Đích Đến',
          desktopAssetId: ids.desktopAsset,
          cta: {
            type: 'CATEGORY',
            label: 'Khám phá danh mục',
            categorySlug: catSlug,
          },
          placement: 'HOME_HERO',
          startsAt: new Date(Date.now() - 3600_000).toISOString(),
          sortOrder: 1,
        });

      expect(createRes.status).toBe(201);
      const bannerId = createRes.body.data.id as string;

      // 2. Vô hiệu hóa Category trong DB
      await ownerPool.query('UPDATE categories SET is_active = false WHERE id = $1', [
        ids.category,
      ]);

      // 3. Admin cố publish -> Bị 422 (BANNER_PUBLICATION_FAILED)
      const publishFailRes = await request(server)
        .post(`/api/v1/admin/banners/${bannerId}/publication`)
        .set('Authorization', `Bearer ${adminToken}`);

      expect(publishFailRes.status).toBe(422);
      expect(publishFailRes.body.code).toBe('BANNER_PUBLICATION_FAILED');

      // 4. Kích hoạt lại Category
      await ownerPool.query('UPDATE categories SET is_active = true WHERE id = $1', [ids.category]);

      // 5. Admin publish lại -> Thành công
      const publishSuccessRes = await request(server)
        .post(`/api/v1/admin/banners/${bannerId}/publication`)
        .set('Authorization', `Bearer ${adminToken}`);

      expect(publishSuccessRes.status).toBe(200);
      expect(publishSuccessRes.body.data.status).toBe('PUBLISHED');

      // 6. Cố publish lại khi đang PUBLISHED -> 409 Conflict (BANNER_INVALID_STATE)
      const republishRes = await request(server)
        .post(`/api/v1/admin/banners/${bannerId}/publication`)
        .set('Authorization', `Bearer ${adminToken}`);

      expect(republishRes.status).toBe(409);
      expect(republishRes.body.code).toBe('BANNER_INVALID_STATE');

      // 7. Unpublish về DRAFT
      const unpublishRes = await request(server)
        .delete(`/api/v1/admin/banners/${bannerId}/publication`)
        .set('Authorization', `Bearer ${adminToken}`);
      expect(unpublishRes.status).toBe(200);

      // 8. Cố unpublish lại khi đang DRAFT -> 409 Conflict
      const reunpublishRes = await request(server)
        .delete(`/api/v1/admin/banners/${bannerId}/publication`)
        .set('Authorization', `Bearer ${adminToken}`);
      expect(reunpublishRes.status).toBe(409);
      expect(reunpublishRes.body.code).toBe('BANNER_INVALID_STATE');
    });

    it('Từ chối xuất bản story khi vendor gắn kèm bị vô hiệu hóa (422) và kiểm tra Conflict (409)', async () => {
      const server = app.getHttpServer();
      const storySlug = `story-vendor-check-${randomUUID()}`;
      const vendorSlug = `htx-nong-nghiep-${ids.vendor}`;

      // 1. Tạo Story DRAFT gắn kèm vendor đang hoạt động
      const createRes = await request(server)
        .post('/api/v1/admin/stories')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          title: 'Câu chuyện kiểm tra vendor',
          slug: storySlug,
          excerpt: 'Tóm tắt',
          body: 'Nội dung câu chuyện Markdown hợp lệ',
          coverAssetId: ids.coverAsset,
          vendorSlug,
        });

      expect(createRes.status).toBe(201);
      const storyId = createRes.body.data.id as string;

      // 2. Vô hiệu hóa vendor trong DB
      await ownerPool.query('UPDATE vendors SET is_active = false WHERE id = $1', [ids.vendor]);

      // 3. Admin cố publish -> Bị 422 (STORY_PUBLICATION_FAILED)
      const publishFailRes = await request(server)
        .post(`/api/v1/admin/stories/${storyId}/publication`)
        .set('Authorization', `Bearer ${adminToken}`);

      expect(publishFailRes.status).toBe(422);
      expect(publishFailRes.body.code).toBe('STORY_PUBLICATION_FAILED');

      // 4. Kích hoạt lại vendor
      await ownerPool.query('UPDATE vendors SET is_active = true WHERE id = $1', [ids.vendor]);

      // 5. Admin publish lại -> Thành công
      const publishSuccessRes = await request(server)
        .post(`/api/v1/admin/stories/${storyId}/publication`)
        .set('Authorization', `Bearer ${adminToken}`);

      expect(publishSuccessRes.status).toBe(200);
      expect(publishSuccessRes.body.data.status).toBe('PUBLISHED');

      // 6. Cố publish lại khi đang PUBLISHED -> 409 Conflict (STORY_INVALID_STATE)
      const republishRes = await request(server)
        .post(`/api/v1/admin/stories/${storyId}/publication`)
        .set('Authorization', `Bearer ${adminToken}`);

      expect(republishRes.status).toBe(409);
      expect(republishRes.body.code).toBe('STORY_INVALID_STATE');
    });
  });

  /* ==========================================================================
     Dynamic Storefront RLS Filtering (Catalog CTA Auto-Hide)
     ========================================================================== */
  describe('Dynamic Storefront RLS Filtering (Catalog CTA Auto-Hide)', () => {
    it('Banner CATALOG tự động ẩn khỏi Storefront khi Category bị vô hiệu hóa và tự hiện lại khi kích hoạt', async () => {
      const server = app.getHttpServer();
      const catSlug = `dac-san-${ids.category}`;

      // 1. Tạo và xuất bản banner với target CATALOG
      const createRes = await request(server)
        .post('/api/v1/admin/banners')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          title: 'Banner Catalog Auto-Hide Test',
          desktopAssetId: ids.desktopAsset,
          cta: {
            type: 'CATALOG',
            label: 'Xem đặc sản',
            categorySlug: catSlug,
          },
          placement: 'HOME_HERO',
          startsAt: new Date(Date.now() - 3600_000).toISOString(),
          sortOrder: 1,
        });

      expect(createRes.status).toBe(201);
      const bannerId = createRes.body.data.id as string;
      await request(server)
        .post(`/api/v1/admin/banners/${bannerId}/publication`)
        .set('Authorization', `Bearer ${adminToken}`);

      // 2. Khách vãng lai xem -> Thấy banner
      const publicBefore = await request(server).get('/api/v1/banners?placement=HOME_HERO');
      const itemsBefore = (publicBefore.body.data ?? []) as { id: string }[];
      expect(itemsBefore.some((b) => b.id === bannerId)).toBe(true);

      // 3. Category bị vô hiệu hóa trong DB
      await ownerPool.query('UPDATE categories SET is_active = false WHERE id = $1', [
        ids.category,
      ]);

      // 4. Khách vãng lai xem lại -> Banner tự động ẩn do RLS (0009_content_catalog_cta_revalidation)
      const publicHidden = await request(server).get('/api/v1/banners?placement=HOME_HERO');
      const itemsHidden = (publicHidden.body.data ?? []) as { id: string }[];
      expect(itemsHidden.some((b) => b.id === bannerId)).toBe(false);

      // 5. Category được kích hoạt lại
      await ownerPool.query('UPDATE categories SET is_active = true WHERE id = $1', [ids.category]);

      // 6. Khách vãng lai xem lại -> Banner hiển thị lại
      const publicReappear = await request(server).get('/api/v1/banners?placement=HOME_HERO');
      const itemsReappear = (publicReappear.body.data ?? []) as { id: string }[];
      expect(itemsReappear.some((b) => b.id === bannerId)).toBe(true);
    });
  });

  /* ==========================================================================
     Public Banners: 10-Item Limit, Sort Order & Date Scheduling
     ========================================================================== */
  describe('Public Banners Query: 10-Item Limit, Sort Order & Date Scheduling', () => {
    it('Chỉ trả về tối đa 10 banner, sắp xếp theo sortOrder tăng dần và lọc banner có startsAt trong tương lai', async () => {
      const server = app.getHttpServer();

      // Dọn dẹp các banner cũ để kiểm tra chính xác số lượng và thứ tự
      await ownerPool.query(
        "DELETE FROM banners WHERE desktop_asset_id = $1 OR placement = 'HOME_HERO'",
        [ids.desktopAsset],
      );

      // 1. Tạo và xuất bản 12 banner với sortOrder từ 1 đến 12
      for (let i = 1; i <= 12; i++) {
        const res = await request(server)
          .post('/api/v1/admin/banners')
          .set('Authorization', `Bearer ${adminToken}`)
          .send({
            title: `Banner Sort ${i}`,
            desktopAssetId: ids.desktopAsset,
            placement: 'HOME_HERO',
            startsAt: new Date(Date.now() - 3600_000).toISOString(),
            sortOrder: i,
          });
        const id = res.body.data.id as string;
        await request(server)
          .post(`/api/v1/admin/banners/${id}/publication`)
          .set('Authorization', `Bearer ${adminToken}`);
      }

      // 2. Tạo thêm 1 banner với startsAt trong tương lai (sau 7 ngày)
      const futureBannerRes = await request(server)
        .post('/api/v1/admin/banners')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          title: 'Banner Tương Lai Chưa Đến Hạn',
          desktopAssetId: ids.desktopAsset,
          placement: 'HOME_HERO',
          startsAt: new Date(Date.now() + 86400_000 * 7).toISOString(),
          sortOrder: 0,
        });
      const futureId = futureBannerRes.body.data.id as string;
      await request(server)
        .post(`/api/v1/admin/banners/${futureId}/publication`)
        .set('Authorization', `Bearer ${adminToken}`);

      // 3. Khách vãng lai gọi Storefront GET /api/v1/banners?placement=HOME_HERO
      const publicRes = await request(server).get('/api/v1/banners?placement=HOME_HERO');
      expect(publicRes.status).toBe(200);
      const items = (publicRes.body.data ?? []) as {
        id: string;
        sortOrder: number;
        title: string;
      }[];

      // Phải có tối đa đúng 10 phần tử
      expect(items.length).toBe(10);

      // Banner có startsAt trong tương lai không được xuất hiện
      expect(items.some((b) => b.id === futureId)).toBe(false);

      // Thứ tự sắp xếp theo sortOrder tăng dần (từ 1 đến 10)
      for (let i = 0; i < items.length - 1; i++) {
        expect(items[i].sortOrder).toBeLessThanOrEqual(items[i + 1].sortOrder);
      }
      expect(items[0].sortOrder).toBe(1);
      expect(items[items.length - 1].sortOrder).toBe(10);
    });
  });
});
