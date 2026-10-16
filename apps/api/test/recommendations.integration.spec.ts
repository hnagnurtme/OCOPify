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
import { TransactionManager } from '../src/core/database/transaction.manager.js';
import { RedisService } from '../src/core/redis/redis.service.js';
import { STORAGE_PROVIDER } from '../src/integrations/storage/index.js';
import { RecommendationsRepository } from '../src/modules/recommendations/recommendations.repository.js';
import { setupGlobals, setupRouting, setupSecurity } from '../src/setup.js';

function extractCookies(setCookieHeader: string | string[] | undefined): {
  visitorSession?: string;
  csrfToken?: string;
} {
  const headers = Array.isArray(setCookieHeader)
    ? setCookieHeader
    : typeof setCookieHeader === 'string'
      ? [setCookieHeader]
      : [];
  let visitorSession: string | undefined;
  let csrfToken: string | undefined;

  for (const h of headers) {
    const vMatch = /visitor_session=([^;]+)/i.exec(h);
    if (vMatch?.[1]) visitorSession = vMatch[1].trim();
    const cMatch = /csrf_token=([^;]+)/i.exec(h);
    if (cMatch?.[1]) csrfToken = cMatch[1].trim();
  }
  return { visitorSession, csrfToken };
}

describe('Recommendations & Product Interactions Storefront Integration', () => {
  let app: INestApplication;
  let ownerPool: Pool;
  let userAToken: string;
  let userBToken: string;
  let userCToken: string;

  const ids = {
    userA: randomUUID(),
    userB: randomUUID(),
    userC: randomUUID(),
    admin: randomUUID(),
    vendorA: randomUUID(),
    vendorB: randomUUID(),
    regionNorth: randomUUID(),
    regionSouth: randomUUID(),
    provinceHanoi: randomUUID(),
    provinceSaigon: randomUUID(),
    categoryTea: randomUUID(),
    categoryCraft: randomUUID(),
    mediaAsset: randomUUID(),
    product1: randomUUID(), // Tea, Hanoi, 5 stars, featured = true, order = 1
    product2: randomUUID(), // Tea, Hanoi, 4 stars, featured = false
    product3: randomUUID(), // Craft, Saigon, 4 stars, featured = false
    product4: randomUUID(), // Craft, Saigon, 3 stars, featured = false
  };

  async function seedPublicProduct(params: {
    id: string;
    vendorId: string;
    categoryId: string;
    provinceId: string;
    name: string;
    slug: string;
    isFeatured?: boolean;
    featuredSortOrder?: number;
    ocopStarRating?: 3 | 4 | 5;
    mediaAssetId: string;
    publishedAt?: Date;
    priceMinor?: number;
  }) {
    const variantId = randomUUID();
    const certId = randomUUID();
    const imageId = randomUUID();
    const now = new Date();
    const past = new Date(now.getTime() - 30 * 86_400_000);
    const future = new Date(now.getTime() + 365 * 86_400_000);

    await ownerPool.query(
      `INSERT INTO products (id, vendor_id, category_id, origin_province_id, name, slug, status, is_featured, featured_sort_order, published_at)
       VALUES ($1, $2, $3, $4, $5, $6, 'PUBLISHED', $7, $8, $9)`,
      [
        params.id,
        params.vendorId,
        params.categoryId,
        params.provinceId,
        params.name,
        params.slug,
        params.isFeatured ?? false,
        params.featuredSortOrder ?? 0,
        params.publishedAt ?? now,
      ],
    );

    await ownerPool.query(
      `INSERT INTO product_variants (id, product_id, vendor_id, sku, name, is_default, is_active, price_minor, currency_code)
       VALUES ($1, $2, $3, $4, 'Default Variant', true, true, $5, 'VND')`,
      [variantId, params.id, params.vendorId, randomUUID(), params.priceMinor ?? 100_000],
    );

    await ownerPool.query(
      `INSERT INTO product_certifications (id, product_id, vendor_id, certificate_number, issuing_authority, star_rating, issued_at, expires_at, status, is_current, document_asset_id, verified_by_user_id, verified_at)
       VALUES ($1, $2, $3, $4, 'UBND', $5, $6, $7, 'VERIFIED', true, $8, $9, $10)`,
      [
        certId,
        params.id,
        params.vendorId,
        `CERT-${randomUUID().slice(0, 8)}`,
        params.ocopStarRating ?? 4,
        past,
        future,
        params.mediaAssetId,
        params.verifiedByUserId ?? ids.admin,
        past,
      ],
    );

    await ownerPool.query(
      `INSERT INTO product_images (id, product_id, asset_id, sort_order)
       VALUES ($1, $2, $3, 0)`,
      [imageId, params.id, params.mediaAssetId],
    );
  }

  beforeAll(async () => {
    ownerPool = new Pool({ connectionString: getEnv().MIGRATION_DATABASE_URL, max: 2 });

    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    })
      .overrideProvider(STORAGE_PROVIDER)
      .useValue({
        getPublicUrl: (key: string) => `https://images.example.test/${key}`,
      })
      .compile();

    app = moduleRef.createNestApplication({ bufferLogs: true });
    setupSecurity(app, getEnv());
    setupGlobals(app);
    setupRouting(app, getEnv());

    await app.get(RedisService).ping();
    await app.init();

    // 1. Users
    await ownerPool.query(
      `INSERT INTO users (id, email, password_hash, full_name, role) VALUES
       ($1, $1::uuid::text || '@example.test', 'hash', 'User A', 'CUSTOMER'),
       ($2, $2::uuid::text || '@example.test', 'hash', 'User B', 'CUSTOMER'),
       ($3, $3::uuid::text || '@example.test', 'hash', 'User C', 'CUSTOMER'),
       ($4, $4::uuid::text || '@example.test', 'hash', 'Admin', 'PLATFORM_ADMIN')`,
      [ids.userA, ids.userB, ids.userC, ids.admin],
    );

    // 2. Vendors
    await ownerPool.query(
      `INSERT INTO vendors (id, name, slug, is_active, operational_status) VALUES
       ($1, 'Vendor North', $1::uuid::text, true, 'READY_FOR_SALE'),
       ($2, 'Vendor South', $2::uuid::text, true, 'READY_FOR_SALE')`,
      [ids.vendorA, ids.vendorB],
    );

    /*
     * 3. Regions & Provinces
     *
     * Codes are derived from the fixture ids rather than written out: `code` is
     * unique on both tables, the database is shared with `db:seed-master`, and
     * the seed carries real codes — `'HN'` and `'REG_N'` collided with it and
     * took the whole suite down in beforeAll.
     */
    await ownerPool.query(
      `INSERT INTO regions (id, code, slug, name, is_active) VALUES
       ($1, 'RN-' || $1::uuid::text, $1::uuid::text, 'Miền Bắc', true),
       ($2, 'RS-' || $2::uuid::text, $2::uuid::text, 'Miền Nam', true)`,
      [ids.regionNorth, ids.regionSouth],
    );

    await ownerPool.query(
      `INSERT INTO provinces (id, code, name, region_id, is_active) VALUES
       ($1, 'HN-' || $1::uuid::text, 'Hà Nội', $2, true),
       ($3, 'SG-' || $3::uuid::text, 'TP. Hồ Chí Minh', $4, true)`,
      [ids.provinceHanoi, ids.regionNorth, ids.provinceSaigon, ids.regionSouth],
    );

    // 4. Categories
    await ownerPool.query(
      `INSERT INTO categories (id, slug, name, is_active) VALUES
       ($1, $1::uuid::text, 'Trà & Cà phê', true),
       ($2, $2::uuid::text, 'Thủ công mỹ nghệ', true)`,
      [ids.categoryTea, ids.categoryCraft],
    );

    // 5. Media asset for thumbnail
    await ownerPool.query(
      `INSERT INTO media_assets (id, storage_key, original_file_name, mime_type, size_bytes, visibility, status, created_by_user_id, width, height)
       VALUES ($1, $1::uuid::text, 'thumb.webp', 'image/webp', 1000, 'PUBLIC', 'PUBLISHED', $2, 100, 100)`,
      [ids.mediaAsset, ids.admin],
    );

    // 6. Public products
    await seedPublicProduct({
      id: ids.product1,
      vendorId: ids.vendorA,
      categoryId: ids.categoryTea,
      provinceId: ids.provinceHanoi,
      name: 'Trà Shan Tuyết Cổ Thụ',
      slug: 'tra-shan-tuyet',
      isFeatured: true,
      featuredSortOrder: 1,
      ocopStarRating: 5,
      mediaAssetId: ids.mediaAsset,
      publishedAt: new Date(Date.now() - 5 * 86_400_000),
    });

    await seedPublicProduct({
      id: ids.product2,
      vendorId: ids.vendorA,
      categoryId: ids.categoryTea,
      provinceId: ids.provinceHanoi,
      name: 'Trà Sen Tây Hồ',
      slug: 'tra-sen-tay-ho',
      isFeatured: false,
      ocopStarRating: 4,
      mediaAssetId: ids.mediaAsset,
      publishedAt: new Date(Date.now() - 10 * 86_400_000),
    });

    await seedPublicProduct({
      id: ids.product3,
      vendorId: ids.vendorB,
      categoryId: ids.categoryCraft,
      provinceId: ids.provinceSaigon,
      name: 'Gốm Sứ Mỹ Nghệ',
      slug: 'gom-su-my-nghe',
      isFeatured: false,
      ocopStarRating: 4,
      mediaAssetId: ids.mediaAsset,
      publishedAt: new Date(Date.now() - 15 * 86_400_000),
    });

    await seedPublicProduct({
      id: ids.product4,
      vendorId: ids.vendorB,
      categoryId: ids.categoryCraft,
      provinceId: ids.provinceSaigon,
      name: 'Nón Lá Thêu Tay',
      slug: 'non-la-theu-tay',
      isFeatured: false,
      ocopStarRating: 3,
      mediaAssetId: ids.mediaAsset,
      publishedAt: new Date(Date.now() - 20 * 86_400_000),
    });

    // 7. JWT access tokens
    const accessTokens = app.get(AccessTokenService);
    userAToken = (
      await accessTokens.issue({
        sub: ids.userA,
        email: `${ids.userA}@example.test`,
        role: 'CUSTOMER',
      })
    ).token;

    userBToken = (
      await accessTokens.issue({
        sub: ids.userB,
        email: `${ids.userB}@example.test`,
        role: 'CUSTOMER',
      })
    ).token;

    userCToken = (
      await accessTokens.issue({
        sub: ids.userC,
        email: `${ids.userC}@example.test`,
        role: 'CUSTOMER',
      })
    ).token;
  });

  afterAll(async () => {
    if (ownerPool) {
      await ownerPool.query('DELETE FROM product_interactions WHERE user_id = ANY($1::uuid[])', [
        [ids.userA, ids.userB, ids.userC],
      ]);
      await ownerPool.query('DELETE FROM product_images WHERE product_id = ANY($1::uuid[])', [
        [ids.product1, ids.product2, ids.product3, ids.product4],
      ]);
      await ownerPool.query(
        'DELETE FROM product_certifications WHERE product_id = ANY($1::uuid[])',
        [[ids.product1, ids.product2, ids.product3, ids.product4]],
      );
      await ownerPool.query('DELETE FROM product_variants WHERE product_id = ANY($1::uuid[])', [
        [ids.product1, ids.product2, ids.product3, ids.product4],
      ]);
      await ownerPool.query('DELETE FROM products WHERE id = ANY($1::uuid[])', [
        [ids.product1, ids.product2, ids.product3, ids.product4],
      ]);
      await ownerPool.query('DELETE FROM media_assets WHERE id = $1', [ids.mediaAsset]);
      await ownerPool.query('DELETE FROM categories WHERE id = ANY($1::uuid[])', [
        [ids.categoryTea, ids.categoryCraft],
      ]);
      await ownerPool.query('DELETE FROM provinces WHERE id = ANY($1::uuid[])', [
        [ids.provinceHanoi, ids.provinceSaigon],
      ]);
      await ownerPool.query('DELETE FROM regions WHERE id = ANY($1::uuid[])', [
        [ids.regionNorth, ids.regionSouth],
      ]);
      await ownerPool.query('DELETE FROM vendors WHERE id = ANY($1::uuid[])', [
        [ids.vendorA, ids.vendorB],
      ]);
      await ownerPool.query('DELETE FROM users WHERE id = ANY($1::uuid[])', [
        [ids.userA, ids.userB, ids.userC, ids.admin],
      ]);
      await ownerPool.end();
    }
    if (app) {
      await app.close();
    }
  });

  describe('POST /api/v1/recommendations/interactions', () => {
    it('cho phép USER đăng nhập ghi nhận tương tác qua Bearer token (200 OK)', async () => {
      const clientEventId = randomUUID();
      const res = await request(app.getHttpServer())
        .post('/api/v1/recommendations/interactions')
        .auth(userAToken, { type: 'bearer' })
        .send({
          events: [
            {
              clientEventId,
              productId: ids.product1,
              eventType: 'PRODUCT_CLICK',
              occurredAt: new Date().toISOString(),
              source: 'HOME_RECOMMENDATIONS',
            },
            {
              clientEventId: randomUUID(),
              productId: ids.product2,
              eventType: 'PRODUCT_VIEW',
              occurredAt: new Date().toISOString(),
              source: 'PRODUCT_DETAIL',
            },
          ],
        });

      expect(res.status).toBe(200);
      expect(res.body.data).toEqual({ recordedCount: 2 });

      // Đối soát trực tiếp trong DB
      const dbRows = await ownerPool.query(
        `SELECT client_event_id, user_id, browsing_session_id, event_type
         FROM product_interactions WHERE client_event_id = $1`,
        [clientEventId],
      );
      expect(dbRows.rows[0]?.user_id).toBe(ids.userA);
      expect(dbRows.rows[0]?.browsing_session_id).toBeNull();
      expect(dbRows.rows[0]?.event_type).toBe('PRODUCT_CLICK');
    });

    it('cho phép VISITOR ghi nhận tương tác khi có visitor cookie và CSRF token (200 OK)', async () => {
      // 1. Tạo browsing session
      const createSessionRes = await request(app.getHttpServer()).post('/api/v1/browsing-sessions');
      expect(createSessionRes.status).toBe(201);
      const sessionId = createSessionRes.body.data.id;
      const { visitorSession, csrfToken } = extractCookies(createSessionRes.headers['set-cookie']);

      const clientEventId = randomUUID();
      const res = await request(app.getHttpServer())
        .post('/api/v1/recommendations/interactions')
        .set('Cookie', [`visitor_session=${visitorSession}`, `csrf_token=${csrfToken}`])
        .set('x-csrf-token', csrfToken ?? '')
        .send({
          events: [
            {
              clientEventId,
              productId: ids.product3,
              eventType: 'PRODUCT_CLICK',
              occurredAt: new Date().toISOString(),
              source: 'HOME_FEATURED',
            },
          ],
        });

      expect(res.status).toBe(200);
      expect(res.body.data).toEqual({ recordedCount: 1 });

      const dbRows = await ownerPool.query(
        `SELECT user_id, browsing_session_id FROM product_interactions WHERE client_event_id = $1`,
        [clientEventId],
      );
      expect(dbRows.rows[0]?.user_id).toBeNull();
      expect(dbRows.rows[0]?.browsing_session_id).toBe(sessionId);

      // Dọn dẹp interaction và session
      await ownerPool.query('DELETE FROM product_interactions WHERE client_event_id = $1', [
        clientEventId,
      ]);
      await ownerPool.query('DELETE FROM browsing_sessions WHERE id = $1', [sessionId]);
    });

    it('từ chối request của VISITOR khi thiếu header x-csrf-token (403 Forbidden)', async () => {
      const createSessionRes = await request(app.getHttpServer()).post('/api/v1/browsing-sessions');
      const { visitorSession, csrfToken } = extractCookies(createSessionRes.headers['set-cookie']);

      const res = await request(app.getHttpServer())
        .post('/api/v1/recommendations/interactions')
        .set('Cookie', [`visitor_session=${visitorSession}`, `csrf_token=${csrfToken}`])
        .send({
          events: [
            {
              clientEventId: randomUUID(),
              productId: ids.product1,
              eventType: 'PRODUCT_CLICK',
              occurredAt: new Date().toISOString(),
              source: 'HOME_RECOMMENDATIONS',
            },
          ],
        });

      expect(res.status).toBe(403);
      expect(res.body.code).toBe('CSRF_VALIDATION_FAILED');

      await ownerPool.query('DELETE FROM browsing_sessions WHERE id = $1', [
        createSessionRes.body.data.id,
      ]);
    });

    it('từ chối khách ANONYMOUS không có token hoặc session cookie (401 Unauthorized)', async () => {
      const res = await request(app.getHttpServer())
        .post('/api/v1/recommendations/interactions')
        .send({
          events: [
            {
              clientEventId: randomUUID(),
              productId: ids.product1,
              eventType: 'PRODUCT_CLICK',
              occurredAt: new Date().toISOString(),
              source: 'HOME_RECOMMENDATIONS',
            },
          ],
        });

      expect(res.status).toBe(401);
      expect(res.body.code).toBe('UNAUTHENTICATED');
    });

    it('idempotent deduplication: gửi lại clientEventId trùng không ném lỗi (200 OK)', async () => {
      const duplicateClientEventId = randomUUID();

      const firstRes = await request(app.getHttpServer())
        .post('/api/v1/recommendations/interactions')
        .auth(userAToken, { type: 'bearer' })
        .send({
          events: [
            {
              clientEventId: duplicateClientEventId,
              productId: ids.product1,
              eventType: 'PRODUCT_VIEW',
              occurredAt: new Date().toISOString(),
              source: 'HOME_RECOMMENDATIONS',
            },
          ],
        });
      expect(firstRes.status).toBe(200);

      // Gửi lại cùng clientEventId
      const secondRes = await request(app.getHttpServer())
        .post('/api/v1/recommendations/interactions')
        .auth(userAToken, { type: 'bearer' })
        .send({
          events: [
            {
              clientEventId: duplicateClientEventId,
              productId: ids.product1,
              eventType: 'PRODUCT_VIEW',
              occurredAt: new Date().toISOString(),
              source: 'HOME_RECOMMENDATIONS',
            },
          ],
        });

      expect(secondRes.status).toBe(200);
      expect(secondRes.body.data).toEqual({ recordedCount: 0 });
    });

    it('từ chối khi gửi productId không tồn tại hoặc không public (404 Not Found)', async () => {
      const nonExistentProductId = randomUUID();

      const res = await request(app.getHttpServer())
        .post('/api/v1/recommendations/interactions')
        .auth(userAToken, { type: 'bearer' })
        .send({
          events: [
            {
              clientEventId: randomUUID(),
              productId: nonExistentProductId,
              eventType: 'PRODUCT_VIEW',
              occurredAt: new Date().toISOString(),
              source: 'HOME_RECOMMENDATIONS',
            },
          ],
        });

      expect(res.status).toBe(404);
      expect(res.body.code).toBe('PRODUCT_NOT_FOUND');
    });

    it('kiểm tra rate limit: thiết lập TTL hợp lệ, tự sửa key thiếu TTL qua Lua script và chặn 429 khi chạm ngưỡng', async () => {
      const redis = app.get(RedisService);
      const userKey = `ratelimit:interactions:user:${ids.userA}`;

      // 1. Dọn dẹp key trước khi thử nghiệm
      await redis.delete(userKey);

      // Gửi 1 request thành công
      const res1 = await request(app.getHttpServer())
        .post('/api/v1/recommendations/interactions')
        .auth(userAToken, { type: 'bearer' })
        .send({
          events: [
            {
              clientEventId: randomUUID(),
              productId: ids.product1,
              eventType: 'PRODUCT_VIEW',
              occurredAt: new Date().toISOString(),
              source: 'HOME_RECOMMENDATIONS',
            },
          ],
        });
      expect(res1.status).toBe(200);

      // Kiểm tra key đã được thiết lập TTL hợp lệ (> 0 và <= 60)
      const initialTtl = await redis.ttl(userKey);
      expect(initialTtl).toBeGreaterThan(0);
      expect(initialTtl).toBeLessThanOrEqual(60);

      // 2. Kiểm tra khả năng tự khôi phục TTL (self-healing) khi key tồn tại mà thiếu TTL (TTL = -1)
      // Giả lập sự cố key không có TTL bằng cách gọi raw redis set không kèm expiry
      const rawRedisClient = (
        redis as unknown as { client: { set: (k: string, v: string) => Promise<unknown> } }
      ).client;
      await rawRedisClient.set(userKey, '5');
      const ttlBeforeHeal = await redis.ttl(userKey);
      expect(ttlBeforeHeal).toBe(-1); // Key không có TTL

      // Gửi request tiếp theo: Lua script tự động phát hiện TTL < 0 và thiết lập lại EXPIRE
      const resHeal = await request(app.getHttpServer())
        .post('/api/v1/recommendations/interactions')
        .auth(userAToken, { type: 'bearer' })
        .send({
          events: [
            {
              clientEventId: randomUUID(),
              productId: ids.product1,
              eventType: 'PRODUCT_VIEW',
              occurredAt: new Date().toISOString(),
              source: 'HOME_RECOMMENDATIONS',
            },
          ],
        });
      expect(resHeal.status).toBe(200);
      const ttlAfterHeal = await redis.ttl(userKey);
      expect(ttlAfterHeal).toBeGreaterThan(0);
      expect(ttlAfterHeal).toBeLessThanOrEqual(60);

      // 3. Đặt bộ đếm chạm ngưỡng 60 để kiểm tra 429
      await redis.setWithTtl(userKey, '60', 60);

      const resBlocked = await request(app.getHttpServer())
        .post('/api/v1/recommendations/interactions')
        .auth(userAToken, { type: 'bearer' })
        .send({
          events: [
            {
              clientEventId: randomUUID(),
              productId: ids.product1,
              eventType: 'PRODUCT_VIEW',
              occurredAt: new Date().toISOString(),
              source: 'HOME_RECOMMENDATIONS',
            },
          ],
        });

      expect(resBlocked.status).toBe(429);
      expect(resBlocked.body.code).toBe('RATE_LIMIT_EXCEEDED');

      // 4. Hết cửa sổ rate limit (xóa key mô phỏng TTL hết hạn): request tiếp tục thành công
      await redis.delete(userKey);
      const resRecovered = await request(app.getHttpServer())
        .post('/api/v1/recommendations/interactions')
        .auth(userAToken, { type: 'bearer' })
        .send({
          events: [
            {
              clientEventId: randomUUID(),
              productId: ids.product1,
              eventType: 'PRODUCT_VIEW',
              occurredAt: new Date().toISOString(),
              source: 'HOME_RECOMMENDATIONS',
            },
          ],
        });
      expect(resRecovered.status).toBe(200);

      // Dọn dẹp key sau test
      await redis.delete(userKey);
    });
  });

  describe('GET /api/v1/recommendations/products', () => {
    it('khách ANONYMOUS nhận gợi ý cold start, không tạo cookie session và có cache-control private (200 OK)', async () => {
      const res = await request(app.getHttpServer()).get('/api/v1/recommendations/products');

      expect(res.status).toBe(200);
      expect(res.headers['cache-control']).toBe('private, no-store');
      expect(res.headers['set-cookie']).toBeUndefined(); // Tuyệt đối không tạo phiên trên GET
      expect(res.body.meta.mode).toBe('ANONYMOUS');
      expect(res.body.data.length).toBeGreaterThanOrEqual(1);
      // Sản phẩm featured phải đứng đầu
      expect(res.body.data[0]?.id).toBe(ids.product1);
      expect(res.body.meta.recommendationId).toBeDefined();
    });

    it('User B chưa có tương tác nhận mode COLD_START với sản phẩm featured đứng đầu (200 OK)', async () => {
      const res = await request(app.getHttpServer())
        .get('/api/v1/recommendations/products')
        .auth(userBToken, { type: 'bearer' });

      expect(res.status).toBe(200);
      expect(res.body.meta.mode).toBe('COLD_START');
      expect(res.body.data[0]?.id).toBe(ids.product1);
    });

    it('User A đã có tương tác nhận mode PERSONALIZED ưu tiên ngành hàng tương tác (200 OK)', async () => {
      const res = await request(app.getHttpServer())
        .get('/api/v1/recommendations/products')
        .auth(userAToken, { type: 'bearer' });

      expect(res.status).toBe(200);
      expect(res.body.meta.mode).toBe('PERSONALIZED');
      // User A đã click Trà Shan Tuyết và view Trà Sen Tây Hồ -> nhóm Trà & Cà phê được ưu tiên cao hơn Craft
      const teaProductIds = [ids.product1, ids.product2];
      expect(teaProductIds).toContain(res.body.data[0]?.id);
    });

    it('tổng hợp chính xác tương tác trong 90 ngày với > 500 events, áp dụng daily cap 3 events/ngày/sản phẩm và loại bỏ sự kiện ngoài 90 ngày', async () => {
      const now = new Date();
      // 1. Chèn sự kiện hôm nay cho product4 (Craft, Miền Nam): 2 clicks và 2 views (tổng 4 sự kiện trên cùng ngày)
      // Daily cap = 3 trong SQL sẽ giữ 2 clicks + 1 view gần nhất (loại bỏ 1 view dư thừa)
      const todayEvents = [
        {
          id: randomUUID(),
          productId: ids.product4,
          eventType: 'PRODUCT_VIEW',
          occurredAt: new Date(now.getTime() - 20 * 60_000),
        },
        {
          id: randomUUID(),
          productId: ids.product4,
          eventType: 'PRODUCT_VIEW',
          occurredAt: new Date(now.getTime() - 15 * 60_000),
        },
        {
          id: randomUUID(),
          productId: ids.product4,
          eventType: 'PRODUCT_CLICK',
          occurredAt: new Date(now.getTime() - 10 * 60_000),
        },
        {
          id: randomUUID(),
          productId: ids.product4,
          eventType: 'PRODUCT_CLICK',
          occurredAt: new Date(now.getTime() - 5 * 60_000),
        },
      ];

      // 2. Chèn 20 sự kiện 95 ngày trước cho product1 (Tea) -> ngoài cửa sổ 90 ngày (bị loại hoàn toàn)
      const oldEvents = Array.from({ length: 20 }, () => ({
        id: randomUUID(),
        productId: ids.product1,
        eventType: 'PRODUCT_CLICK',
        occurredAt: new Date(now.getTime() - 95 * 86_400_000),
      }));

      // 3. Chèn 540 sự kiện trải đều qua 60 ngày gần nhất cho product3 (Craft, Miền Nam)
      // 9 sự kiện / ngày * 60 ngày = 540 sự kiện (mỗi ngày có 4 clicks và 5 views)
      // Tổng raw events cho User C là: 4 + 20 + 540 = 564 events (> 500 events)
      const pastDaysEvents: {
        id: string;
        productId: string;
        eventType: string;
        occurredAt: Date;
      }[] = [];
      for (let day = 1; day <= 60; day++) {
        const dayTime = new Date(now.getTime() - day * 86_400_000);
        for (let i = 0; i < 9; i++) {
          pastDaysEvents.push({
            id: randomUUID(),
            productId: ids.product3,
            eventType: i < 4 ? 'PRODUCT_CLICK' : 'PRODUCT_VIEW',
            occurredAt: new Date(dayTime.getTime() + i * 1000),
          });
        }
      }

      const allEvents = [...todayEvents, ...oldEvents, ...pastDaysEvents];
      expect(allEvents.length).toBe(564);

      // Chèn hàng loạt vào bảng product_interactions bằng batch INSERT
      const batchSize = 100;
      for (let i = 0; i < allEvents.length; i += batchSize) {
        const chunk = allEvents.slice(i, i + batchSize);
        const valuesSql = chunk
          .map(
            (_e, idx) =>
              `($${idx * 7 + 1}, $${idx * 7 + 2}, $${idx * 7 + 3}, $${idx * 7 + 4}, $${idx * 7 + 5}, $${idx * 7 + 6}, $${idx * 7 + 7})`,
          )
          .join(', ');
        const params: unknown[] = [];
        chunk.forEach((e) => {
          params.push(
            e.id,
            ids.userC,
            e.productId,
            e.eventType,
            e.occurredAt,
            e.occurredAt,
            'HOME_RECOMMENDATIONS',
          );
        });

        await ownerPool.query(
          `INSERT INTO product_interactions (client_event_id, user_id, product_id, event_type, occurred_at, received_at, source)
           VALUES ${valuesSql}`,
          params,
        );
      }

      // 4. Gọi API gợi ý cho User C
      const res = await request(app.getHttpServer())
        .get('/api/v1/recommendations/products')
        .auth(userCToken, { type: 'bearer' });

      expect(res.status).toBe(200);
      expect(res.body.meta.mode).toBe('PERSONALIZED');

      // Do 544 sự kiện của nhóm Craft trong 90 ngày được tổng hợp đầy đủ trong SQL (không bị cắt ở 500 events),
      // trong khi 20 sự kiện của Tea đã ngoài 90 ngày bị loại hoàn toàn,
      // nhóm Craft (product3 & product4) được xếp lên trên cùng!
      const topIds = res.body.data.slice(0, 2).map((p: { id: string }) => p.id);
      expect(topIds).toContain(ids.product3);
    });

    it('lọc chính xác theo ocopStarRating (200 OK)', async () => {
      const res = await request(app.getHttpServer()).get(
        '/api/v1/recommendations/products?ocopStarRating=5',
      );

      expect(res.status).toBe(200);
      expect(res.body.data.length).toBeGreaterThanOrEqual(1);
      expect(res.body.data.every((p: { ocopStarRating: number }) => p.ocopStarRating === 5)).toBe(
        true,
      );
      const targetProduct = res.body.data.find((p: { id: string }) => p.id === ids.product1);
      expect(targetProduct).toBeDefined();
      expect(targetProduct?.ocopStarRating).toBe(5);
    });

    it('phân trang trang 2 với recommendationId đọc từ Redis snapshot (200 OK)', async () => {
      // 1. Gọi trang 1 với limit = 2
      const page1Res = await request(app.getHttpServer())
        .get('/api/v1/recommendations/products?page=1&limit=2')
        .auth(userAToken, { type: 'bearer' });

      expect(page1Res.status).toBe(200);
      expect(page1Res.body.data).toHaveLength(2);
      const recommendationId = page1Res.body.meta.recommendationId;
      expect(recommendationId).toBeDefined();

      // 2. Gọi trang 2 với cùng recommendationId
      const page2Res = await request(app.getHttpServer())
        .get(`/api/v1/recommendations/products?page=2&limit=2&recommendationId=${recommendationId}`)
        .auth(userAToken, { type: 'bearer' });

      expect(page2Res.status).toBe(200);
      expect(page2Res.body.meta.page).toBe(2);
      expect(page2Res.body.meta.recommendationId).toBe(recommendationId);
      // Trang 2 không trùng ID với trang 1
      const page1Ids = page1Res.body.data.map((p: { id: string }) => p.id);
      const page2Ids = page2Res.body.data.map((p: { id: string }) => p.id);
      expect(page1Ids.some((id: string) => page2Ids.includes(id))).toBe(false);
    });

    it('từ chối khi trang 2 thiếu recommendationId (409 Conflict)', async () => {
      const res = await request(app.getHttpServer()).get(
        '/api/v1/recommendations/products?page=2&limit=2',
      );

      expect(res.status).toBe(409);
      expect(res.body.code).toBe('RECOMMENDATION_SNAPSHOT_STALE');
    });

    it('từ chối khi trang 2 mang recommendationId không tồn tại hoặc đã hết hạn (409 Conflict)', async () => {
      const fakeRecId = randomUUID();
      const res = await request(app.getHttpServer()).get(
        `/api/v1/recommendations/products?page=2&limit=2&recommendationId=${fakeRecId}`,
      );

      expect(res.status).toBe(409);
      expect(res.body.code).toBe('RECOMMENDATION_SNAPSHOT_STALE');
    });

    it('từ chối khi User B cố truy cập snapshot thuộc quyền sở hữu của User A (409 Conflict)', async () => {
      // 1. User A tạo snapshot
      const page1Res = await request(app.getHttpServer())
        .get('/api/v1/recommendations/products?page=1&limit=2')
        .auth(userAToken, { type: 'bearer' });

      const recommendationId = page1Res.body.meta.recommendationId;

      // 2. User B cố dùng recommendationId của User A
      const tamperRes = await request(app.getHttpServer())
        .get(`/api/v1/recommendations/products?page=2&limit=2&recommendationId=${recommendationId}`)
        .auth(userBToken, { type: 'bearer' });

      expect(tamperRes.status).toBe(409);
      expect(tamperRes.body.code).toBe('RECOMMENDATION_SNAPSHOT_STALE');
    });

    it('từ chối khi trang 2 thay đổi filter ocopStarRating so với snapshot ban đầu (409 Conflict)', async () => {
      const page1Res = await request(app.getHttpServer())
        .get('/api/v1/recommendations/products?page=1&limit=2')
        .auth(userAToken, { type: 'bearer' });

      const recommendationId = page1Res.body.meta.recommendationId;

      const mismatchRes = await request(app.getHttpServer())
        .get(
          `/api/v1/recommendations/products?page=2&limit=2&recommendationId=${recommendationId}&ocopStarRating=5`,
        )
        .auth(userAToken, { type: 'bearer' });

      expect(mismatchRes.status).toBe(409);
      expect(mismatchRes.body.code).toBe('RECOMMENDATION_SNAPSHOT_STALE');
    });

    it('từ chối khi trang 2 thay đổi page limit so với snapshot ban đầu (409 Conflict)', async () => {
      const page1Res = await request(app.getHttpServer())
        .get('/api/v1/recommendations/products?page=1&limit=2')
        .auth(userAToken, { type: 'bearer' });

      const recommendationId = page1Res.body.meta.recommendationId;

      const mismatchRes = await request(app.getHttpServer())
        .get(`/api/v1/recommendations/products?page=2&limit=5&recommendationId=${recommendationId}`)
        .auth(userAToken, { type: 'bearer' });

      expect(mismatchRes.status).toBe(409);
      expect(mismatchRes.body.code).toBe('RECOMMENDATION_SNAPSHOT_STALE');
    });

    it('sản phẩm mất tính hợp lệ công khai giữa hai trang sẽ tự động bị loại khỏi kết quả trang tiếp theo mà không backfill', async () => {
      const page1Res = await request(app.getHttpServer())
        .get('/api/v1/recommendations/products?page=1&limit=2')
        .auth(userBToken, { type: 'bearer' });

      expect(page1Res.status).toBe(200);
      expect(page1Res.body.data).toHaveLength(2);
      const recommendationId = page1Res.body.meta.recommendationId;
      expect(recommendationId).toBeDefined();

      // 1. Trước khi unpublish: xác nhận trang 2 có sản phẩm
      const page2ResBefore = await request(app.getHttpServer())
        .get(`/api/v1/recommendations/products?page=2&limit=2&recommendationId=${recommendationId}`)
        .auth(userBToken, { type: 'bearer' });

      expect(page2ResBefore.status).toBe(200);
      expect(page2ResBefore.body.data.length).toBeGreaterThanOrEqual(1);
      const targetProductId = page2ResBefore.body.data[0].id;

      // 2. Unpublish sản phẩm đó trước khi gọi lại trang 2
      await ownerPool.query(`UPDATE products SET status = 'ARCHIVED' WHERE id = $1`, [
        targetProductId,
      ]);

      try {
        const page2ResAfter = await request(app.getHttpServer())
          .get(
            `/api/v1/recommendations/products?page=2&limit=2&recommendationId=${recommendationId}`,
          )
          .auth(userBToken, { type: 'bearer' });

        expect(page2ResAfter.status).toBe(200);
        // Trang 2 trả về ít hơn 1 sản phẩm, không có targetProductId và KHÔNG kéo bù từ trang sau
        expect(page2ResAfter.body.data).toHaveLength(page2ResBefore.body.data.length - 1);
        const page2IdsAfter = page2ResAfter.body.data.map((p: { id: string }) => p.id);
        expect(page2IdsAfter).not.toContain(targetProductId);
        // Total vẫn giữ nguyên theo snapshot ban đầu
        expect(page2ResAfter.body.meta.total).toBe(page1Res.body.meta.total);
      } finally {
        await ownerPool.query(`UPDATE products SET status = 'PUBLISHED' WHERE id = $1`, [
          targetProductId,
        ]);
      }
    });
  });

  describe('RecommendationsRepository SQL Aggregation Unit & Boundary Verification', () => {
    it('tính toán chính xác điểm số: ưu tiên click trước view, giới hạn 3/ngày, clamp sự kiện tương lai về 1.0, phân biệt ranh giới ngày UTC và loại bỏ >90d', async () => {
      const repo = app.get(RecommendationsRepository);
      const txManager = app.get(TransactionManager);
      const mathUserId = randomUUID();

      await ownerPool.query(
        `INSERT INTO users (id, email, password_hash, full_name, role) VALUES
         ($1, $1::uuid::text || '@example.test', 'hash', 'Math User', 'CUSTOMER')`,
        [mathUserId],
      );

      try {
        // Lấy mốc thời gian thực từ PostgreSQL để đồng bộ tuyệt đối với statement_timestamp()
        const dbTimeRes = await ownerPool.query<{ db_now: Date }>(
          'SELECT statement_timestamp() AS db_now',
        );
        const dbNow = new Date(dbTimeRes.rows[0].db_now);

        // Hàm tính decay kỳ vọng theo đúng công thức SQL để kiểm thử độ chính xác toán học
        const halfLifeSeconds = 14 * 86_400.0;
        const calcExpectedScore = (eventTime: Date, weight: number) => {
          const ageSec = Math.max(0, (dbNow.getTime() - eventTime.getTime()) / 1000);
          return weight * Math.pow(0.5, ageSec / halfLifeSeconds);
        };

        const utcTodayStartMs = Date.UTC(
          dbNow.getUTCFullYear(),
          dbNow.getUTCMonth(),
          dbNow.getUTCDate(),
        );

        // 1. product1: Chắc chắn nằm trong cùng một ngày UTC (12:00 UTC của ngày hôm qua)
        // Cách cả 2 ranh giới ngày 12 tiếng, tránh rủi ro cắt ngang ranh giới ngày khi chạy ở 00:xx UTC.
        // Có 2 clicks và 2 views: daily cap = 3 sẽ chọn 2 clicks + 1 view (loại bỏ 1 view cũ nhất).
        const yesterdayNoonUtc = new Date(utcTodayStartMs - 86_400_000 + 12 * 3600_000);
        const p1Events = [
          {
            id: randomUUID(),
            productId: ids.product1,
            eventType: 'PRODUCT_VIEW',
            occurredAt: new Date(yesterdayNoonUtc.getTime() - 30_000),
          },
          {
            id: randomUUID(),
            productId: ids.product1,
            eventType: 'PRODUCT_VIEW',
            occurredAt: new Date(yesterdayNoonUtc.getTime() - 20_000),
          },
          {
            id: randomUUID(),
            productId: ids.product1,
            eventType: 'PRODUCT_CLICK',
            occurredAt: new Date(yesterdayNoonUtc.getTime() - 10_000),
          },
          {
            id: randomUUID(),
            productId: ids.product1,
            eventType: 'PRODUCT_CLICK',
            occurredAt: yesterdayNoonUtc,
          },
        ];

        // 2. product2: 1 CLICK ở mốc tương lai (dbNow + 2 phút, trong giới hạn clock skew cho phép)
        // Nhờ GREATEST(0.0, ...), age âm được clamp về 0 -> decay exponent = 0 -> decay = 1.0 chính xác!
        // Điểm kỳ vọng: đúng 3.0 * 1.0 = 3.0 (không bị vượt quá 3.0 do số mũ âm)
        const twoMinutesFuture = new Date(dbNow.getTime() + 2 * 60_000);
        const p2Events = [
          {
            id: randomUUID(),
            productId: ids.product2,
            eventType: 'PRODUCT_CLICK',
            occurredAt: twoMinutesFuture,
          },
        ];

        // 3. product3: 3 clicks ở ranh giới 23:59:58Z ngày hôm trước và 2 clicks ở 00:00:01Z ngày kế tiếp
        // Ranh giới được tính động từ mốc 00:00:00.000Z của ngày hôm qua (hoàn toàn an toàn trong quá khứ so với dbNow).
        // Dù chỉ cách nhau vài giây, chúng thuộc 2 ngày UTC khác nhau (date_trunc('day', ... AT TIME ZONE 'UTC')).
        // Vì vậy cả 5 clicks đều được giữ lại (không bị cap ở 3 sự kiện của 1 ngày duy nhất).
        const boundaryMidnight = new Date(utcTodayStartMs - 86_400_000);
        const day1BeforeBoundary = new Date(boundaryMidnight.getTime() - 2000); // 23:59:58Z ngày 1
        const day2AfterBoundary = new Date(boundaryMidnight.getTime() + 1000); // 00:00:01Z ngày 2
        const p3Events = [
          {
            id: randomUUID(),
            productId: ids.product3,
            eventType: 'PRODUCT_CLICK',
            occurredAt: new Date(day1BeforeBoundary.getTime() - 1000),
          },
          {
            id: randomUUID(),
            productId: ids.product3,
            eventType: 'PRODUCT_CLICK',
            occurredAt: day1BeforeBoundary,
          },
          {
            id: randomUUID(),
            productId: ids.product3,
            eventType: 'PRODUCT_CLICK',
            occurredAt: new Date(day1BeforeBoundary.getTime() + 500),
          },
          {
            id: randomUUID(),
            productId: ids.product3,
            eventType: 'PRODUCT_CLICK',
            occurredAt: day2AfterBoundary,
          },
          {
            id: randomUUID(),
            productId: ids.product3,
            eventType: 'PRODUCT_CLICK',
            occurredAt: new Date(day2AfterBoundary.getTime() + 1000),
          },
        ];

        // 4. product4: 5 clicks xảy ra 95 ngày trước (> 90 ngày cửa sổ retention)
        // Sẽ bị loại bỏ hoàn toàn bởi mệnh đề WHERE occurred_at >= statement_timestamp() - interval '90 days'
        const ninetyFiveDaysAgo = new Date(dbNow.getTime() - 95 * 86_400_000);
        const p4Events = [
          {
            id: randomUUID(),
            productId: ids.product4,
            eventType: 'PRODUCT_CLICK',
            occurredAt: ninetyFiveDaysAgo,
          },
        ];

        const allMathEvents = [...p1Events, ...p2Events, ...p3Events, ...p4Events];
        for (const e of allMathEvents) {
          await ownerPool.query(
            `INSERT INTO product_interactions (client_event_id, user_id, product_id, event_type, occurred_at, received_at, source)
             VALUES ($1, $2, $3, $4, $5, $6, 'HOME_RECOMMENDATIONS')`,
            [e.id, mathUserId, e.productId, e.eventType, e.occurredAt, e.occurredAt],
          );
        }

        // Chạy truy vấn tổng hợp SQL dưới context RLS customer của mathUserId
        const scores = await txManager.runAsCustomer(mathUserId, (tx) =>
          repo.getSubjectInteractedProductScores(tx),
        );

        const scoreMap = new Map(scores.map((s) => [s.productId, s.score]));

        // Kiểm tra product2: sự kiện tương lai được clamp đúng 3.0
        expect(scoreMap.get(ids.product2)).toBeCloseTo(3.0, 3);

        // Kiểm tra product1: chọn đúng 2 clicks + 1 view, tính decay chuẩn động theo thời gian thực
        const expectedP1Score =
          calcExpectedScore(yesterdayNoonUtc, 3.0) +
          calcExpectedScore(new Date(yesterdayNoonUtc.getTime() - 10_000), 3.0) +
          calcExpectedScore(new Date(yesterdayNoonUtc.getTime() - 20_000), 1.0);
        const p1Score = scoreMap.get(ids.product1);
        expect(p1Score).toBeDefined();
        expect(p1Score).toBeCloseTo(expectedP1Score, 2);

        // Kiểm tra product3: 5 clicks qua 2 ngày UTC đều được giữ lại (không bị cap ở 3 sự kiện của 1 ngày)
        const expectedP3Score =
          calcExpectedScore(new Date(day1BeforeBoundary.getTime() - 1000), 3.0) +
          calcExpectedScore(day1BeforeBoundary, 3.0) +
          calcExpectedScore(new Date(day1BeforeBoundary.getTime() + 500), 3.0) +
          calcExpectedScore(day2AfterBoundary, 3.0) +
          calcExpectedScore(new Date(day2AfterBoundary.getTime() + 1000), 3.0);
        const p3Score = scoreMap.get(ids.product3);
        expect(p3Score).toBeDefined();
        expect(p3Score).toBeCloseTo(expectedP3Score, 2);

        // Kiểm tra product4: sự kiện > 90 ngày bị loại hoàn toàn
        expect(scoreMap.get(ids.product4)).toBeUndefined();
      } finally {
        await ownerPool.query('DELETE FROM product_interactions WHERE user_id = $1', [mathUserId]);
        await ownerPool.query('DELETE FROM users WHERE id = $1', [mathUserId]);
      }
    });

    it('tổng hợp đầy đủ > 500 sản phẩm sau daily cap, chứng minh không bị cắt ngắn bởi LIMIT 500', async () => {
      const repo = app.get(RecommendationsRepository);
      const txManager = app.get(TransactionManager);
      const scaleUserId = randomUUID();

      await ownerPool.query(
        `INSERT INTO users (id, email, password_hash, full_name, role) VALUES
         ($1, $1::uuid::text || '@example.test', 'hash', 'Scale User', 'CUSTOMER')`,
        [scaleUserId],
      );

      // Tạo nhanh 520 sản phẩm hợp lệ trong DB bằng generate_series
      const productsRes = await ownerPool.query<{ id: string }>(
        `INSERT INTO products (id, vendor_id, category_id, origin_province_id, name, slug, status, published_at)
         SELECT
           gen_random_uuid(),
           $1,
           $2,
           $3,
           'Bulk Product ' || i,
           'bulk-prod-' || i || '-' || gen_random_uuid(),
           'PUBLISHED',
           now()
         FROM generate_series(1, 520) AS i
         RETURNING id`,
        [ids.vendorA, ids.categoryTea, ids.provinceHanoi],
      );

      const generatedProductIds = productsRes.rows.map((r) => r.id);
      expect(generatedProductIds).toHaveLength(520);

      try {
        // Chèn 1 interaction cho mỗi sản phẩm (520 interactions trên 520 sản phẩm khác nhau).
        // Vì mỗi sản phẩm chỉ có 1 interaction <= 3, TẤT CẢ 520 sản phẩm đều sống sót sau daily cap!
        await ownerPool.query(
          `INSERT INTO product_interactions (client_event_id, user_id, product_id, event_type, occurred_at, received_at, source)
           SELECT
             gen_random_uuid(),
             $1,
             t.id,
             'PRODUCT_CLICK',
             now() - interval '1 hour',
             now() - interval '1 hour',
             'HOME_RECOMMENDATIONS'
           FROM unnest($2::uuid[]) AS t(id)`,
          [scaleUserId, generatedProductIds],
        );

        // Chạy truy vấn tổng hợp SQL
        const scores = await txManager.runAsCustomer(scaleUserId, (tx) =>
          repo.getSubjectInteractedProductScores(tx),
        );

        // Xác nhận trả về toàn bộ 520 sản phẩm, chứng minh không còn giới hạn LIMIT 500
        expect(scores.length).toBe(520);
      } finally {
        await ownerPool.query('DELETE FROM product_interactions WHERE user_id = $1', [scaleUserId]);
        await ownerPool.query('DELETE FROM products WHERE id = ANY($1::uuid[])', [
          generatedProductIds,
        ]);
        await ownerPool.query('DELETE FROM users WHERE id = $1', [scaleUserId]);
      }
    });
  });
});
