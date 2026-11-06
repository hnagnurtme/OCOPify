import { randomUUID } from 'node:crypto';

import { Test, type TestingModule } from '@nestjs/testing';
import { drizzle } from 'drizzle-orm/node-postgres';
import { ClsModule, ClsService } from 'nestjs-cls';
import { PinoLogger } from 'nestjs-pino';
import { Pool } from 'pg';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

import type { AuthContext } from '@/common/index.js';
import { getEnv } from '@/config/index.js';
import { passThroughCache } from '@/core/cache/__tests__/cache.test-double.js';
import { CacheService } from '@/core/cache/index.js';
import { DATABASE } from '@/core/database/drizzle.module.js';
import { CLS_KEYS, type AppClsStore } from '@/core/database/request-context.js';
import * as schema from '@/core/database/schema/index.js';
import { TransactionManager } from '@/core/database/transaction.manager.js';
import { STORAGE_PROVIDER } from '@/integrations/storage/storage.interface.js';
import { AdminProductImagesService } from '@/modules/products/admin-product-images.service.js';
import {
  ProductCategoryRequiredError,
  ProductCertificationStateError,
  ProductImageAssetInvalidError,
} from '@/modules/products/errors/product.errors.js';
import { ProductCertificationService } from '@/modules/products/product-certification.service.js';
import { ProductImagesRepository } from '@/modules/products/product-images.repository.js';
import { ProductPublicationService } from '@/modules/products/product-publication.service.js';
import { ProductsRepository } from '@/modules/products/products.repository.js';
import { VendorProductImagesService } from '@/modules/products/vendor-product-images.service.js';
import { VendorProductsService } from '@/modules/products/vendor-products.service.js';

/**
 * DR-0055 §2 and §3 against a real Postgres as `boilerplate_app`: the photo
 * flow (attach, order, remove, review), the certificate a shop declares and the
 * platform then verifies, and a product waiting in the placeholder category.
 * The unit specs mock the repositories; this one is here because every claim
 * above rides on RLS and on the migration 0048 trigger and policy.
 */
const env = getEnv();

const suffix = randomUUID();
const region = { id: randomUUID(), code: `R${suffix.slice(0, 6)}` };
const province = { id: randomUUID(), code: `P${suffix.slice(0, 6)}` };
const category = { id: randomUUID(), slug: `pi-cat-${suffix}` };
const vendorA = { id: randomUUID(), slug: `pi-a-${suffix}` };
const vendorB = { id: randomUUID(), slug: `pi-b-${suffix}` };
const user = { id: randomUUID(), email: `pi-staff-${suffix}@ocopify.test` };
const productA = { id: randomUUID(), slug: `pi-prod-a-${suffix}` };
const placeholderProduct = { id: randomUUID(), slug: `pi-prod-ph-${suffix}` };
const assets = {
  own1: randomUUID(),
  own2: randomUUID(),
  foreign: randomUUID(),
  logo: randomUUID(),
  unconfirmed: randomUUID(),
  doc: randomUUID(),
};

let appPool: Pool;
let ownerPool: Pool;
let moduleRef: TestingModule;
let cls: ClsService<AppClsStore>;
let vendorImages: VendorProductImagesService;
let adminImages: AdminProductImagesService;
let vendorProducts: VendorProductsService;
let certifications: ProductCertificationService;
let transactions: TransactionManager;
const deleteObject = vi.fn().mockResolvedValue(undefined);

const auth: AuthContext = {
  id: user.id,
  email: user.email,
  jti: randomUUID(),
  role: 'VENDOR_STAFF',
  activeVendorId: vendorA.id,
  activeVendorRole: 'STAFF',
  memberships: [{ vendorId: vendorA.id, role: 'STAFF', status: 'ACTIVE' }],
};

async function asVendorA<T>(fn: () => Promise<T>): Promise<T> {
  return cls.run(async () => {
    cls.set(CLS_KEYS.accessContext, { accessMode: 'vendor', vendorId: vendorA.id });
    return fn();
  });
}

async function insertAsset(
  id: string,
  vendorId: string,
  options: {
    visibility?: 'PUBLIC' | 'PRIVATE';
    status?: string;
    normalized?: boolean;
    prefix?: string;
  } = {},
): Promise<void> {
  const normalized = options.normalized ?? true;
  await ownerPool.query(
    `INSERT INTO media_assets
       (id, storage_key, original_file_name, mime_type, size_bytes, width, height,
        created_by_user_id, visibility, status, vendor_id)
     VALUES ($1, $2, 'f', $3, 100, $4, $5, $6, $7, $8, $9)`,
    [
      id,
      `${options.prefix ?? 'media/public/'}${id}`,
      options.visibility === 'PRIVATE' ? 'application/pdf' : 'image/webp',
      normalized ? 800 : null,
      normalized ? 600 : null,
      user.id,
      options.visibility ?? 'PUBLIC',
      options.status ?? 'PENDING',
      vendorId,
    ],
  );
}

beforeAll(async () => {
  appPool = new Pool({ connectionString: env.DATABASE_URL, max: 4 });
  ownerPool = new Pool({ connectionString: env.MIGRATION_DATABASE_URL, max: 1 });

  await ownerPool.query(
    `INSERT INTO regions (id, code, slug, name, is_active) VALUES ($1, $2, $3, 'PI Region', true)`,
    [region.id, region.code, `pi-region-${suffix}`],
  );
  await ownerPool.query(
    `INSERT INTO provinces (id, code, name, region_id, is_active) VALUES ($1, $2, 'PI Province', $3, true)`,
    [province.id, province.code, region.id],
  );
  await ownerPool.query(
    `INSERT INTO categories (id, name, slug, is_active) VALUES ($1, 'PI Category', $2, true)`,
    [category.id, category.slug],
  );
  await ownerPool.query(
    `INSERT INTO vendors (id, name, slug, is_active) VALUES ($1, 'PI A', $2, true), ($3, 'PI B', $4, true)`,
    [vendorA.id, vendorA.slug, vendorB.id, vendorB.slug],
  );
  await ownerPool.query(
    `INSERT INTO users (id, email, password_hash, full_name, role, vendor_id)
     VALUES ($1, $2, 'x', 'PI Staff', 'VENDOR_STAFF', $3)`,
    [user.id, user.email, vendorA.id],
  );
  await ownerPool.query(
    `INSERT INTO products (id, vendor_id, category_id, origin_province_id, name, slug, status)
     VALUES ($1, $2, $3, $4, 'PI Product A', $5, 'DRAFT'),
            ($6, $2, (SELECT id FROM categories WHERE slug = 'chua-phan-loai'), $4,
             'PI Placeholder', $7, 'DRAFT')`,
    [
      productA.id,
      vendorA.id,
      category.id,
      province.id,
      productA.slug,
      placeholderProduct.id,
      placeholderProduct.slug,
    ],
  );
  await insertAsset(assets.own1, vendorA.id);
  await insertAsset(assets.own2, vendorA.id);
  await insertAsset(assets.foreign, vendorB.id);
  await insertAsset(assets.logo, vendorA.id, { status: 'PUBLISHED' });
  await insertAsset(assets.unconfirmed, vendorA.id, { normalized: false });
  await insertAsset(assets.doc, vendorA.id, {
    visibility: 'PRIVATE',
    prefix: `vendor-certifications/${vendorA.id}/`,
  });

  moduleRef = await Test.createTestingModule({
    imports: [ClsModule.forRoot()],
    providers: [
      TransactionManager,
      ProductsRepository,
      ProductImagesRepository,
      ProductPublicationService,
      ProductCertificationService,
      VendorProductsService,
      VendorProductImagesService,
      AdminProductImagesService,
      { provide: DATABASE, useValue: drizzle(appPool, { schema, casing: 'snake_case' }) },
      { provide: PinoLogger, useValue: { setContext: vi.fn(), warn: vi.fn() } },
      {
        provide: STORAGE_PROVIDER,
        useValue: {
          getPublicUrl: vi.fn((key: string) => `https://cdn.ocopify.test/${key}`),
          deleteObject,
          generateSignedDownloadUrl: vi.fn().mockResolvedValue('https://signed.test/doc'),
        },
      },
      { provide: CacheService, useValue: passThroughCache() },
    ],
  }).compile();

  cls = moduleRef.get<ClsService<AppClsStore>>(ClsService);
  vendorImages = moduleRef.get(VendorProductImagesService);
  adminImages = moduleRef.get(AdminProductImagesService);
  vendorProducts = moduleRef.get(VendorProductsService);
  certifications = moduleRef.get(ProductCertificationService);
  transactions = moduleRef.get(TransactionManager);
});

afterAll(async () => {
  await moduleRef.close();
  const productIds = [productA.id, placeholderProduct.id];
  const assetIds = Object.values(assets);
  await ownerPool.query('DELETE FROM audit_logs WHERE actor_id = $1', [user.id]);
  await ownerPool.query('DELETE FROM product_certifications WHERE product_id = ANY($1)', [
    productIds,
  ]);
  await ownerPool.query('DELETE FROM product_images WHERE product_id = ANY($1)', [productIds]);
  await ownerPool.query('DELETE FROM products WHERE id = ANY($1)', [productIds]);
  await ownerPool.query('DELETE FROM media_assets WHERE id = ANY($1)', [assetIds]);
  await ownerPool.query('DELETE FROM users WHERE id = $1', [user.id]);
  await ownerPool.query('DELETE FROM vendors WHERE id = ANY($1)', [[vendorA.id, vendorB.id]]);
  await ownerPool.query('DELETE FROM categories WHERE id = $1', [category.id]);
  await ownerPool.query('DELETE FROM provinces WHERE id = $1', [province.id]);
  await ownerPool.query('DELETE FROM regions WHERE id = $1', [region.id]);
  await Promise.all([appPool.end(), ownerPool.end()]);
});

describe('ảnh sản phẩm do gian hàng tải (DR-0055 §2)', () => {
  it('từ chối ảnh của gian hàng khác, logo đã PUBLISHED và ảnh chưa xác nhận', async () => {
    for (const assetId of [assets.foreign, assets.logo, assets.unconfirmed, assets.doc]) {
      await expect(
        asVendorA(() => vendorImages.attachImage(productA.id, { assetId }, auth)),
      ).rejects.toThrow(ProductImageAssetInvalidError);
    }
  });

  it('gắn ảnh vào cuối album với nhãn PENDING và URL xem trước', async () => {
    await asVendorA(() => vendorImages.attachImage(productA.id, { assetId: assets.own1 }, auth));
    const detail = await asVendorA(() =>
      vendorImages.attachImage(productA.id, { assetId: assets.own2, altText: 'Hộp chè' }, auth),
    );

    expect(detail.images.map((image) => image.assetId)).toEqual([assets.own1, assets.own2]);
    expect(detail.images.map((image) => image.status)).toEqual(['PENDING', 'PENDING']);
    expect(detail.images[1]?.altText).toBe('Hộp chè');
    expect(detail.images[0]?.image?.url).toContain(assets.own1);
  });

  it('đổi thứ tự rồi hàng chờ của sàn thấy cả hai ảnh với tên sản phẩm và gian hàng', async () => {
    const before = await asVendorA(() => vendorProducts.getProduct(productA.id, auth));
    const ids = before.images.map((image) => image.id).reverse();

    const detail = await asVendorA(() =>
      vendorImages.reorderImages(productA.id, { imageIds: ids }, auth),
    );
    expect(detail.images.map((image) => image.id)).toEqual(ids);

    const queue = await adminImages.listQueue({ page: 1, limit: 100, status: 'PENDING' }, user.id);
    const mine = queue.items.filter((item) => item.productId === productA.id);
    expect(mine).toHaveLength(2);
    expect(mine[0]).toMatchObject({ productName: 'PI Product A', vendorName: 'PI A' });
  });

  it('sàn duyệt một ảnh và từ chối ảnh kia; tệp bị từ chối bị xoá, dòng ảnh vẫn ở lại', async () => {
    const detail = await asVendorA(() => vendorProducts.getProduct(productA.id, auth));
    const [first, second] = detail.images;
    if (first === undefined || second === undefined) throw new Error('album trống');

    const approved = await adminImages.approve(first.id, user.id);
    expect(approved.images.find((image) => image.id === first.id)?.status).toBe('PUBLISHED');

    const rejected = await adminImages.reject(second.id, user.id);
    const refused = rejected.images.find((image) => image.id === second.id);
    expect(refused?.status).toBe('REJECTED');
    expect(refused?.image).toBeNull();
    expect(deleteObject).toHaveBeenCalledTimes(1);

    const queue = await adminImages.listQueue({ page: 1, limit: 100, status: 'PENDING' }, user.id);
    expect(queue.items.filter((item) => item.productId === productA.id)).toHaveLength(0);
  });

  it('gian hàng gỡ được ảnh bị từ chối', async () => {
    const detail = await asVendorA(() => vendorProducts.getProduct(productA.id, auth));
    const refused = detail.images.find((image) => image.status === 'REJECTED');
    if (refused === undefined) throw new Error('không có ảnh bị từ chối');

    const after = await asVendorA(() => vendorImages.removeImage(refused.id, auth));

    expect(after.images.map((image) => image.id)).not.toContain(refused.id);
  });
});

describe('chứng nhận gian hàng tự khai (DR-0055 §3)', () => {
  const declared = {
    starRating: 4 as const,
    certificateNumber: 'PI-OCOP-1',
    issuingAuthority: 'UBND tỉnh',
    issuedAt: new Date(Date.now() - 86_400_000),
    expiresAt: new Date(Date.now() + 365 * 86_400_000),
    documentAssetId: assets.doc,
    isCurrent: false as const,
  };
  let certificationId = '';

  it('tạo bản PENDING không hiện hành, đi qua trigger guard của chế độ vendor', async () => {
    const created = await asVendorA(() =>
      vendorProducts.createCertification(productA.id, declared, auth),
    );

    certificationId = created.id;
    expect(created).toMatchObject({ status: 'PENDING', isCurrent: false });
  });

  it('khai lần hai trả 409 vì đã có một khai mới đang mở', async () => {
    await expect(
      asVendorA(() => vendorProducts.createCertification(productA.id, declared, auth)),
    ).rejects.toThrow(ProductCertificationStateError);
  });

  it('sàn xác minh được: chứng nhận thành hiện hành, tệp của gian hàng thành VERIFIED', async () => {
    await transactions.runAsAdmin('test:verify', (tx) =>
      certifications.verifyCertification(certificationId, user.id, tx),
    );

    const { rows } = await ownerPool.query<{ status: string; is_current: boolean; doc: string }>(
      `SELECT c.status, c.is_current, m.status AS doc
       FROM product_certifications c JOIN media_assets m ON m.id = c.document_asset_id
       WHERE c.id = $1`,
      [certificationId],
    );
    expect(rows[0]).toEqual({ status: 'VERIFIED', is_current: true, doc: 'VERIFIED' });
  });

  it('có chứng nhận hiện hành rồi thì khai mới trả 409, chỉ sang gia hạn', async () => {
    await expect(
      asVendorA(() => vendorProducts.createCertification(productA.id, declared, auth)),
    ).rejects.toThrow(ProductCertificationStateError);
  });
});

describe('sản phẩm ở danh mục chưa phân loại (Q68)', () => {
  it('sửa mô tả vẫn được dù danh mục tạm bị RLS ẩn khỏi gian hàng', async () => {
    const updated = await asVendorA(() =>
      vendorProducts.updateProduct(placeholderProduct.id, { summary: 'Mô tả mới' }, auth),
    );

    expect(updated.summary).toBe('Mô tả mới');
  });

  it('gửi duyệt bị chặn bằng câu nói phải chọn danh mục', async () => {
    await expect(
      asVendorA(() => vendorProducts.submitForReview(placeholderProduct.id, auth)),
    ).rejects.toThrow(ProductCategoryRequiredError);
  });

  it('chọn danh mục thật xong thì gửi duyệt được', async () => {
    await asVendorA(() =>
      vendorProducts.updateProduct(placeholderProduct.id, { categoryId: category.id }, auth),
    );

    const submitted = await asVendorA(() =>
      vendorProducts.submitForReview(placeholderProduct.id, auth),
    );

    expect(submitted.status).toBe('PENDING_REVIEW');
  });
});
