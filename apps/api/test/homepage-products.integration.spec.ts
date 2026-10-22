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
import {
  AdminProductDetailResponseDto,
  ProductCardPageResponseDto,
  ProductDetailResponseDto,
} from '../src/modules/products/products.response.js';
import { VendorCardResponseDto } from '../src/modules/vendors/vendors.response.js';
import { setupGlobals, setupRouting } from '../src/setup.js';

const ids = {
  vendor: randomUUID(),
  admin: randomUUID(),
  customer: randomUUID(),
  region: randomUUID(),
  province: randomUUID(),
  category: randomUUID(),
  image: randomUUID(),
  document: randomUUID(),
};
let app: INestApplication;
let pool: Pool;
let adminToken: string;
let customerToken: string;

beforeAll(async () => {
  const module = await Test.createTestingModule({ imports: [AppModule] })
    .overrideProvider(STORAGE_PROVIDER)
    .useValue({
      getPublicUrl: (key: string) => `https://images.example.test/${key}`,
      // The certificate document is PRIVATE, so the product reader signs it
      // rather than building a public URL.
      generateSignedDownloadUrl: (key: string) =>
        Promise.resolve(`https://signed.example.test/${key}`),
    })
    .compile();
  app = module.createNestApplication({ bufferLogs: true });
  setupGlobals(app);
  setupRouting(app, getEnv());
  await app.get(RedisService).ping();
  await app.init();
  pool = new Pool({ connectionString: getEnv().MIGRATION_DATABASE_URL, max: 1 });
  await pool.query(
    `INSERT INTO users (id,email,password_hash,full_name,role) VALUES
    ($1,$1::uuid::text || '@example.test','x','Admin','PLATFORM_ADMIN'),
    ($2,$2::uuid::text || '@example.test','x','Customer','CUSTOMER')`,
    [ids.admin, ids.customer],
  );
  await pool.query(
    `INSERT INTO vendors (id,name,slug,is_active,operational_status)
    VALUES ($1,'Fixture Vendor',$1::uuid::text,true,'READY_FOR_SALE')`,
    [ids.vendor],
  );
  await pool.query(
    `INSERT INTO regions (id,code,slug,name) VALUES ($1,$1::uuid::text,$1::uuid::text,'Region')`,
    [ids.region],
  );
  await pool.query(
    `INSERT INTO provinces (id,code,name,region_id) VALUES ($1,$1::uuid::text,'Province',$2)`,
    [ids.province, ids.region],
  );
  await pool.query(`INSERT INTO categories (id,slug,name) VALUES ($1,$1::uuid::text,'Category')`, [
    ids.category,
  ]);
  await pool.query(
    `INSERT INTO media_assets (id,storage_key,original_file_name,mime_type,size_bytes,visibility,status,created_by_user_id,width,height)
    VALUES ($1,$1::uuid::text,'image.webp','image/webp',100,'PUBLIC','PUBLISHED',$3,10,10),
    ($2,$2::uuid::text,'certificate.webp','image/webp',100,'PRIVATE','VERIFIED',$3,10,10)`,
    [ids.image, ids.document, ids.admin],
  );
  await pool.query('UPDATE categories SET is_active = true WHERE id = $1', [ids.category]);
  await pool.query('UPDATE regions SET is_active = true WHERE id = $1', [ids.region]);
  await pool.query('UPDATE provinces SET is_active = true WHERE id = $1', [ids.province]);
  adminToken = (
    await app
      .get(AccessTokenService)
      .issue({ sub: ids.admin, email: `${ids.admin}@example.test`, role: 'PLATFORM_ADMIN' })
  ).token;
  customerToken = (
    await app
      .get(AccessTokenService)
      .issue({ sub: ids.customer, email: `${ids.customer}@example.test`, role: 'CUSTOMER' })
  ).token;
});

afterAll(async () => {
  if (pool) {
    await pool.query('DELETE FROM audit_logs WHERE actor_id = $1', [ids.admin]);
    for (const table of ['product_images', 'product_certifications', 'product_variants']) {
      await pool.query(
        `DELETE FROM ${table} WHERE product_id IN (SELECT id FROM products WHERE vendor_id = $1)`,
        [ids.vendor],
      );
    }
    await pool.query('DELETE FROM products WHERE vendor_id = $1', [ids.vendor]);
    await pool.query('DELETE FROM vendors WHERE id = $1', [ids.vendor]);
    await pool.query('DELETE FROM categories WHERE id = $1', [ids.category]);
    await pool.query('DELETE FROM provinces WHERE id = $1', [ids.province]);
    await pool.query('DELETE FROM regions WHERE id = $1', [ids.region]);
    await pool.query('DELETE FROM media_assets WHERE id = ANY($1::uuid[])', [
      [ids.image, ids.document],
    ]);
    await pool.query('DELETE FROM users WHERE id = ANY($1::uuid[])', [[ids.admin, ids.customer]]);
    await pool.end();
  }
  if (app) await app.close();
});

describe('HomePage product publication HTTP contract', () => {
  it('creates, verifies, publishes and revokes without stale reads or double envelopes', async () => {
    const slug = randomUUID();
    const created = await request(app.getHttpServer())
      .post(`/api/v1/admin/vendors/${ids.vendor}/products`)
      .auth(adminToken, { type: 'bearer' })
      .send({
        name: 'OCOP product',
        slug,
        categoryId: ids.category,
        originProvinceId: ids.province,
      })
      .expect(201);
    const product = AdminProductDetailResponseDto.schema.parse(created.body).data;
    expect(created.headers['location']).toBe(`/api/v1/admin/products/${product.id}`);
    const variantResult = await request(app.getHttpServer())
      .post(`/api/v1/admin/products/${product.id}/variants`)
      .auth(adminToken, { type: 'bearer' })
      .send({ sku: randomUUID(), name: 'Pack', priceMinor: 50000, isDefault: true, isActive: true })
      .expect(201);
    expect(
      AdminProductDetailResponseDto.schema.parse(variantResult.body).data.variants,
    ).toHaveLength(1);
    await request(app.getHttpServer())
      .put(`/api/v1/admin/products/${product.id}/images`)
      .auth(adminToken, { type: 'bearer' })
      .send({ images: [{ assetId: ids.image, sortOrder: 0 }] })
      .expect(200);
    const certificateResult = await request(app.getHttpServer())
      .post(`/api/v1/admin/products/${product.id}/certifications`)
      .auth(adminToken, { type: 'bearer' })
      .send({
        starRating: 5,
        certificateNumber: 'CERT',
        issuingAuthority: 'Authority',
        issuedAt: new Date(Date.now() - 86400000).toISOString(),
        expiresAt: new Date(Date.now() + 86400000 * 365).toISOString(),
        documentAssetId: ids.document,
      })
      .expect(201);
    const certificate = AdminProductDetailResponseDto.schema.parse(certificateResult.body).data
      .certifications[0];
    if (!certificate) throw new Error('Missing certificate');
    await request(app.getHttpServer())
      .post(`/api/v1/admin/product-certifications/${certificate.id}/verification`)
      .auth(adminToken, { type: 'bearer' })
      .expect(204);
    const published = await request(app.getHttpServer())
      .post(`/api/v1/admin/products/${product.id}/publication`)
      .auth(adminToken, { type: 'bearer' })
      .expect(200);
    expect(AdminProductDetailResponseDto.schema.parse(published.body).data.status).toBe(
      'PUBLISHED',
    );
    const detail = await request(app.getHttpServer()).get(`/api/v1/products/${slug}`).expect(200);
    expect(ProductDetailResponseDto.schema.parse(detail.body).data).toMatchObject({
      id: product.id,
      ocopStarRating: 5,
      soldCount: 0,
      ratingAverage: null,
      ratingCount: 0,
    });
    const listing = await request(app.getHttpServer())
      .get(`/api/v1/vendors/${ids.vendor}/products?limit=1`)
      .expect(200);
    const page = ProductCardPageResponseDto.schema.parse(listing.body);
    expect(page.meta.total).toBe(1);
    expect(page.data[0]?.id).toBe(product.id);
    const vendorResponse = await request(app.getHttpServer())
      .get(`/api/v1/vendors/${ids.vendor}`)
      .expect(200);
    expect(VendorCardResponseDto.schema.parse(vendorResponse.body).data).toMatchObject({
      publishedProductCount: 1,
      fiveStarProductCount: 1,
      ratingAverage: null,
      ratingCount: 0,
    });
    await request(app.getHttpServer())
      .delete(`/api/v1/admin/media/${ids.image}`)
      .auth(adminToken, { type: 'bearer' })
      .expect(422);
    await request(app.getHttpServer())
      .put(`/api/v1/admin/products/${product.id}/images`)
      .auth(adminToken, { type: 'bearer' })
      .send({ images: [{ assetId: ids.document, sortOrder: 0 }] })
      .expect(422);
    await request(app.getHttpServer())
      .delete(`/api/v1/admin/product-certifications/${certificate.id}/verification`)
      .auth(adminToken, { type: 'bearer' })
      .expect(204);
    await request(app.getHttpServer()).get(`/api/v1/products/${slug}`).expect(404);
    await request(app.getHttpServer())
      .post(`/api/v1/admin/product-certifications/${certificate.id}/verification`)
      .auth(adminToken, { type: 'bearer' })
      .expect(422);
    const audits = await pool.query(
      "SELECT action FROM audit_logs WHERE actor_id = $1 AND resource_type = 'ProductCertification' ORDER BY created_at",
      [ids.admin],
    );
    expect(audits.rows).toEqual([
      { action: 'PRODUCT_CERTIFICATION_VERIFIED' },
      { action: 'PRODUCT_CERTIFICATION_REVOKED' },
    ]);
  });

  it('rejects public and customer writes at the HTTP boundary', async () => {
    const path = `/api/v1/admin/vendors/${ids.vendor}/products`;
    await request(app.getHttpServer()).post(path).send({}).expect(401);
    await request(app.getHttpServer())
      .post(path)
      .auth(customerToken, { type: 'bearer' })
      .send({})
      .expect(403);
  });
  it('validates query and body without decorator metadata', async () => {
    await request(app.getHttpServer()).get('/api/v1/products?page=invalid').expect(422);
    await request(app.getHttpServer())
      .post(`/api/v1/admin/vendors/${ids.vendor}/products`)
      .auth(adminToken, { type: 'bearer' })
      .send({
        name: 'Invalid',
        slug: randomUUID(),
        categoryId: ids.category,
        originProvinceId: ids.province,
        status: 'PUBLISHED',
      })
      .expect(422);
  });
  it('rejects READY_FOR_SALE without accepted onboarding and complete public profile', async () => {
    await request(app.getHttpServer())
      .patch(`/api/v1/admin/vendors/${ids.vendor}/operation`)
      .auth(adminToken, { type: 'bearer' })
      .send({ operationalStatus: 'READY_FOR_SALE', isActive: true })
      .expect(409);
  });
});
