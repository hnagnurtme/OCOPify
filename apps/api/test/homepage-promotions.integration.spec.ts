import '../src/core/telemetry/tracer.js';

import { randomUUID } from 'node:crypto';

import { Pool } from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { AppModule } from '../src/app.module.js';
import { getEnv } from '../src/config/index.js';
import { AccessTokenService } from '../src/core/auth/access-token.service.js';
import { RedisService } from '../src/core/redis/redis.service.js';
import { STORAGE_PROVIDER } from '../src/integrations/storage/index.js';
import { setupGlobals, setupRouting } from '../src/setup.js';
import {
  AdminFlashSaleDetailResponseDto,
  AdminFlashSaleEntryResponseDto,
  AdminFlashSaleSummaryPageResponseDto,
  FlashSaleProductCardPageResponseDto,
  PublicCurrentFlashSaleResponseDto,
} from '../src/modules/promotions/promotions.response.js';

const ids = {
  adminUser: randomUUID(),
  customer: randomUUID(),
  vendorUser: randomUUID(),
  defaultVariant: randomUUID(),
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
let app: INestApplication;
let adminToken: string;
let customerToken: string;
let vendorToken: string;
const campaignIds: string[] = [];

describe('Promotions HTTP contract with runtime RLS', () => {
  beforeAll(async () => {
    // ownerPool dùng để setup/teardown fixture
    ownerPool = new Pool({ connectionString: getEnv().MIGRATION_DATABASE_URL, max: 1 });
    // appPool là role boilerplate_app để kiểm thử RLS thực tế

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
       VALUES ($1, $2, $3, 'CHE-SHAN-500', 'Hộp 500g', 200000, 'VND', false, true)`,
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

    await ownerPool.query(
      `INSERT INTO product_variants (id,product_id,vendor_id,sku,name,price_minor,currency_code,is_default,is_active) VALUES ($1,$2,$3,$1::uuid::text,'Default pack',50000,'VND',true,true)`,
      [ids.defaultVariant, ids.product, ids.vendor],
    );
    await ownerPool.query(
      `INSERT INTO users (id,email,password_hash,full_name,role,vendor_id) VALUES ($1,$1::uuid::text || '@example.test','x','Customer','CUSTOMER',NULL),($2,$2::uuid::text || '@example.test','x','Vendor','VENDOR_ADMIN',$3)`,
      [ids.customer, ids.vendorUser, ids.vendor],
    );
    const module = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(STORAGE_PROVIDER)
      .useValue({ getPublicUrl: (key: string) => `https://images.example.test/${key}` })
      .compile();
    app = module.createNestApplication({ bufferLogs: true });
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
        sub: ids.customer,
        email: `${ids.customer}@example.test`,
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
    if (app) await app.close();
    await ownerPool.query('DELETE FROM audit_logs WHERE actor_id = $1', [ids.adminUser]);
    await ownerPool.query('DELETE FROM flash_sale_products WHERE flash_sale_id = ANY($1::uuid[])', [
      campaignIds,
    ]);
    await ownerPool.query('DELETE FROM flash_sales WHERE id = ANY($1::uuid[])', [campaignIds]);
    await ownerPool.query('DELETE FROM users WHERE id = ANY($1::uuid[])', [
      [ids.customer, ids.vendorUser],
    ]);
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
  });

  async function createDraft(offsetDays = 10): Promise<string> {
    const clock = await ownerPool.query<{ now: Date }>('SELECT statement_timestamp() AS now');
    const now = clock.rows[0]?.now;
    if (!now) throw new Error('Database clock unavailable');
    const result = await request(app.getHttpServer())
      .post('/api/v1/admin/flash-sales')
      .auth(adminToken, { type: 'bearer' })
      .send({
        name: 'HTTP campaign',
        slug: randomUUID(),
        startsAt: new Date(now.getTime() + offsetDays * 86400000).toISOString(),
        endsAt: new Date(now.getTime() + (offsetDays + 1) * 86400000).toISOString(),
      })
      .expect(201);
    const campaign = AdminFlashSaleDetailResponseDto.schema.parse(result.body).data;
    campaignIds.push(campaign.id);
    expect(result.headers['location']).toBe(`/api/v1/admin/flash-sales/${campaign.id}`);
    return campaign.id;
  }

  async function addEntry(campaignId: string): Promise<string> {
    const result = await request(app.getHttpServer())
      .post(`/api/v1/admin/flash-sales/${campaignId}/products`)
      .auth(adminToken, { type: 'bearer' })
      .send({ variantId: ids.variant, priceMinor: 150000 })
      .expect(201);
    const entry = AdminFlashSaleEntryResponseDto.schema.parse(result.body).data;
    expect(result.headers['location']).toBe(`/api/v1/admin/flash-sale-products/${entry.id}`);
    return entry.id;
  }

  it('returns actual paginated envelopes and prices the selected non-default variant', async () => {
    const result = await request(app.getHttpServer())
      .get(`/api/v1/flash-sales/${ids.activeCampaign}/products?limit=1`)
      .expect(200);
    const page = FlashSaleProductCardPageResponseDto.schema.parse(result.body);
    expect(page.meta).toMatchObject({ page: 1, limit: 1, total: 1, totalPages: 1 });
    expect(page.data[0]).toMatchObject({
      variantId: ids.variant,
      regularPriceMinor: 200000,
      salePriceMinor: 150000,
      discountPercent: 25,
      product: { ocopStarRating: 4, soldCount: 0, ratingAverage: null, ratingCount: 0 },
    });
    const admin = await request(app.getHttpServer())
      .get('/api/v1/admin/flash-sales')
      .auth(adminToken, { type: 'bearer' })
      .expect(200);
    AdminFlashSaleSummaryPageResponseDto.schema.parse(admin.body);
    const current = await request(app.getHttpServer())
      .get('/api/v1/flash-sales/current')
      .expect(200);
    expect(PublicCurrentFlashSaleResponseDto.schema.parse(current.body).data?.id).toBe(
      ids.activeCampaign,
    );
  });

  it('enforces guest/customer/vendor authorization and strict DTOs', async () => {
    const path = '/api/v1/admin/flash-sales';
    await request(app.getHttpServer()).post(path).send({}).expect(401);
    for (const token of [customerToken, vendorToken]) {
      await request(app.getHttpServer())
        .post(path)
        .auth(token, { type: 'bearer' })
        .send({})
        .expect(403);
    }
    await request(app.getHttpServer())
      .get(`/api/v1/flash-sales/${ids.activeCampaign}/products?page=bad`)
      .expect(422);
    await request(app.getHttpServer())
      .post(path)
      .auth(adminToken, { type: 'bearer' })
      .send({ status: 'PUBLISHED' })
      .expect(422);
  });

  it('supports admin publication workflow with matching HTTP status and Location', async () => {
    const id = await createDraft();
    await request(app.getHttpServer())
      .post(`/api/v1/admin/flash-sales/${id}/publication`)
      .auth(adminToken, { type: 'bearer' })
      .expect(422);
    const entry = await addEntry(id);
    await request(app.getHttpServer())
      .get(`/api/v1/admin/flash-sale-products/${entry}`)
      .auth(adminToken, { type: 'bearer' })
      .expect(200);
    const published = await request(app.getHttpServer())
      .post(`/api/v1/admin/flash-sales/${id}/publication`)
      .auth(adminToken, { type: 'bearer' })
      .expect(200);
    expect(AdminFlashSaleDetailResponseDto.schema.parse(published.body).data.status).toBe(
      'PUBLISHED',
    );
    await request(app.getHttpServer())
      .patch(`/api/v1/admin/flash-sales/${id}`)
      .auth(adminToken, { type: 'bearer' })
      .send({ name: 'Forbidden edit' })
      .expect(409);
    const draft = await request(app.getHttpServer())
      .delete(`/api/v1/admin/flash-sales/${id}/publication`)
      .auth(adminToken, { type: 'bearer' })
      .expect(200);
    expect(AdminFlashSaleDetailResponseDto.schema.parse(draft.body).data.status).toBe('DRAFT');
    await request(app.getHttpServer())
      .delete(`/api/v1/admin/flash-sale-products/${entry}`)
      .auth(adminToken, { type: 'bearer' })
      .expect(204);
    await request(app.getHttpServer())
      .delete(`/api/v1/admin/flash-sales/${id}`)
      .auth(adminToken, { type: 'bearer' })
      .expect(204);
  });

  it('allows only one overlapping publication through concurrent HTTP requests', async () => {
    const a = await createDraft(20);
    const b = await createDraft(20);
    await addEntry(a);
    await addEntry(b);
    try {
      const responses = await Promise.all(
        [a, b].map((id) =>
          request(app.getHttpServer())
            .post(`/api/v1/admin/flash-sales/${id}/publication`)
            .auth(adminToken, { type: 'bearer' }),
        ),
      );
      expect(responses.map((r) => r.status).sort()).toEqual([200, 409]);
      expect(responses.find((r) => r.status === 409)?.body).toMatchObject({
        code: 'FLASH_SALE_OVERLAP',
      });
    } finally {
      await ownerPool.query(
        "UPDATE flash_sales SET status='DRAFT',published_at=NULL WHERE id=ANY($1::uuid[])",
        [[a, b]],
      );
    }
  });

  it.each(['price', 'vendor', 'certificate'] as const)(
    'hides entries after %s eligibility changes with correct totals',
    async (reason) => {
      try {
        if (reason === 'price')
          await ownerPool.query('UPDATE product_variants SET price_minor=150000 WHERE id=$1', [
            ids.variant,
          ]);
        if (reason === 'vendor')
          await ownerPool.query('UPDATE vendors SET is_active=false WHERE id=$1', [ids.vendor]);
        if (reason === 'certificate')
          await ownerPool.query(
            "UPDATE product_certifications SET expires_at=NOW()-INTERVAL '1 hour' WHERE product_id=$1",
            [ids.product],
          );
        const result = await request(app.getHttpServer())
          .get(`/api/v1/flash-sales/${ids.activeCampaign}/products`)
          .expect(200);
        const page = FlashSaleProductCardPageResponseDto.schema.parse(result.body);
        expect(page.data).toEqual([]);
        expect(page.meta.total).toBe(0);
      } finally {
        await ownerPool.query('UPDATE product_variants SET price_minor=200000 WHERE id=$1', [
          ids.variant,
        ]);
        await ownerPool.query('UPDATE vendors SET is_active=true WHERE id=$1', [ids.vendor]);
        await ownerPool.query(
          "UPDATE product_certifications SET expires_at=NOW()+INTERVAL '1 year' WHERE product_id=$1",
          [ids.product],
        );
      }
    },
  );

  it('serializes concurrent additions at the 100-entry limit', async () => {
    const id = await createDraft(30);
    await ownerPool.query(
      `WITH variants AS (
      INSERT INTO product_variants (product_id,vendor_id,sku,name,price_minor,currency_code,is_default,is_active)
      SELECT $1,$2,$3::text || '-' || n,'Capacity pack',200000,'VND',false,true FROM generate_series(1,99) n RETURNING id
    ) INSERT INTO flash_sale_products (flash_sale_id,variant_id,price_minor,currency_code) SELECT $3::uuid,id,150000,'VND' FROM variants`,
      [ids.product, ids.vendor, id],
    );
    const responses = await Promise.all(
      [ids.variant, ids.defaultVariant].map((variantId) =>
        request(app.getHttpServer())
          .post(`/api/v1/admin/flash-sales/${id}/products`)
          .auth(adminToken, { type: 'bearer' })
          .send({ variantId, priceMinor: 10000 }),
      ),
    );
    expect(responses.map((r) => r.status).sort()).toEqual([201, 422]);
    expect(responses.find((r) => r.status === 422)?.body).toMatchObject({
      code: 'FLASH_SALE_ENTRY_LIMIT_EXCEEDED',
    });
    const result = await request(app.getHttpServer())
      .get(`/api/v1/admin/flash-sales/${id}`)
      .auth(adminToken, { type: 'bearer' })
      .expect(200);
    expect(AdminFlashSaleDetailResponseDto.schema.parse(result.body).data.entries).toHaveLength(
      100,
    );
  });

  it('hides future published and expired campaigns at the HTTP boundary', async () => {
    const id = await createDraft(40);
    await addEntry(id);
    await request(app.getHttpServer())
      .post(`/api/v1/admin/flash-sales/${id}/publication`)
      .auth(adminToken, { type: 'bearer' })
      .expect(200);
    await request(app.getHttpServer()).get(`/api/v1/flash-sales/${id}/products`).expect(404);
    await request(app.getHttpServer())
      .get(`/api/v1/flash-sales/${ids.expiredCampaign}/products`)
      .expect(404);
  });

  it('returns data null when no campaign is current', async () => {
    try {
      await ownerPool.query("UPDATE flash_sales SET status='DRAFT',published_at=NULL WHERE id=$1", [
        ids.activeCampaign,
      ]);
      const result = await request(app.getHttpServer())
        .get('/api/v1/flash-sales/current')
        .expect(200);
      expect(result.body).toEqual({ data: null });
    } finally {
      await ownerPool.query(
        "UPDATE flash_sales SET status='PUBLISHED',published_at=NOW() WHERE id=$1",
        [ids.activeCampaign],
      );
    }
  });
});
