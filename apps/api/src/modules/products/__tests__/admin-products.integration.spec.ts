import { randomUUID } from 'node:crypto';

import { Test, type TestingModule } from '@nestjs/testing';
import { drizzle } from 'drizzle-orm/node-postgres';
import { ClsModule } from 'nestjs-cls';
import { PinoLogger } from 'nestjs-pino';
import { Pool } from 'pg';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

import { getEnv } from '@/config/index.js';
import { CacheService } from '@/core/cache/index.js';
import { DATABASE } from '@/core/database/drizzle.module.js';
import * as schema from '@/core/database/schema/index.js';
import { TransactionManager } from '@/core/database/transaction.manager.js';
import { STORAGE_PROVIDER } from '@/integrations/storage/storage.interface.js';
import { MediaService } from '@/modules/media/index.js';
import { ProductCertificationService } from '@/modules/products/product-certification.service.js';
import { ProductPublicationService } from '@/modules/products/product-publication.service.js';
import { ProductsPublicRepository } from '@/modules/products/products-public.repository.js';
import { ProductsRepository } from '@/modules/products/products.repository.js';
import { ProductsService } from '@/modules/products/products.service.js';
import { ReviewsRepository } from '@/modules/products/reviews.repository.js';

/**
 * The platform's review queue against a real Postgres, as the runtime role.
 *
 * What this suite proves and the vendor suite cannot: one page holds products
 * belonging to *different* cooperatives — the whole point of `/admin/products`
 * (DR-0016) — and the five derived columns plus the sort allow-list survive
 * the trip through SQL rather than only through the mapper.
 *
 * Connected as `boilerplate_app` through `TransactionManager`, never as the
 * owner, because the owner is not subject to the policies
 * (docs/rules/08-testing.md C2).
 */
const env = getEnv();

const suffix = randomUUID().slice(0, 8);
const marker = `apq${suffix}`;
const region = { id: randomUUID(), code: `AQ${suffix.slice(0, 6)}` };
const province = { id: randomUUID(), code: `AP${suffix.slice(0, 6)}` };
const category = { id: randomUUID(), slug: `aq-cat-${suffix}` };
const vendorA = { id: randomUUID(), slug: `aq-a-${suffix}`, name: 'AQ Hợp tác xã A' };
const vendorB = { id: randomUUID(), slug: `aq-b-${suffix}`, name: 'AQ Hợp tác xã B' };
// Prices chosen so that every sort order is distinguishable: cheap < middle <
// dear, and `cheap` belongs to A while `middle` belongs to B, so a price sort
// has to interleave the two cooperatives.
const cheapA = { id: randomUUID(), slug: `aq-cheap-a-${suffix}`, priceMinor: 50_000 };
const dearA = { id: randomUUID(), slug: `aq-dear-a-${suffix}`, priceMinor: 300_000 };
const middleB = { id: randomUUID(), slug: `aq-middle-b-${suffix}`, priceMinor: 150_000 };
const adminUser = { id: randomUUID(), email: `aq-admin-${suffix}@ocopify.test` };
const document = { id: randomUUID() };
const submittedAt = '2026-09-25T02:00:00.000Z';

let appPool: Pool;
let ownerPool: Pool;
let moduleRef: TestingModule;
let service: ProductsService;

beforeAll(async () => {
  appPool = new Pool({ connectionString: env.DATABASE_URL, max: 4 });
  ownerPool = new Pool({ connectionString: env.MIGRATION_DATABASE_URL, max: 1 });

  await ownerPool.query(
    `INSERT INTO regions (id, code, slug, name, is_active) VALUES ($1, $2, $3, 'AQ Region', true)`,
    [region.id, region.code, `aq-region-${suffix}`],
  );
  await ownerPool.query(
    `INSERT INTO provinces (id, code, name, region_id, is_active)
     VALUES ($1, $2, 'AQ Province', $3, true)`,
    [province.id, province.code, region.id],
  );
  await ownerPool.query(
    `INSERT INTO categories (id, name, slug, is_active) VALUES ($1, 'AQ Chè khô', $2, true)`,
    [category.id, category.slug],
  );
  await ownerPool.query(
    `INSERT INTO vendors (id, name, slug, is_active) VALUES ($1, $2, $3, true), ($4, $5, $6, true)`,
    [vendorA.id, vendorA.name, vendorA.slug, vendorB.id, vendorB.name, vendorB.slug],
  );
  await ownerPool.query(
    `INSERT INTO users (id, email, password_hash, full_name, role)
     VALUES ($1, $2, 'x', 'AQ Admin', 'PLATFORM_ADMIN')`,
    [adminUser.id, adminUser.email],
  );
  await ownerPool.query(
    `INSERT INTO media_assets
       (id, storage_key, original_file_name, mime_type, size_bytes, created_by_user_id,
        visibility, status)
     VALUES ($1, $1::uuid::text, 'proof.pdf', 'application/pdf', 100, $2, 'PRIVATE', 'VERIFIED')`,
    [document.id, adminUser.id],
  );
  await ownerPool.query(
    `INSERT INTO products (id, vendor_id, category_id, origin_province_id, name, slug, status)
     VALUES ($1, $2, $9, $10, $3, $4, 'PENDING_REVIEW'),
            ($5, $2, $9, $10, $6, $7, 'PENDING_REVIEW'),
            ($8, $11, $9, $10, $12, $13, 'PENDING_REVIEW')`,
    [
      cheapA.id,
      vendorA.id,
      `${marker} Che A`,
      cheapA.slug,
      dearA.id,
      `${marker} Che B`,
      dearA.slug,
      middleB.id,
      category.id,
      province.id,
      vendorB.id,
      `${marker} Mat ong C`,
      middleB.slug,
    ],
  );
  await ownerPool.query(
    `INSERT INTO product_variants
       (id, product_id, vendor_id, sku, name, price_minor, stock_quantity, is_active, is_default,
        packaging_spec, length_cm, width_cm, height_cm)
     VALUES ($1, $2, $3, $4, 'Hộp 250g', $5, 4, true, true, 'Hộp 250g', 20, 15, 10),
            ($6, $7, $3, $8, 'Hộp 500g', $9, 11, true, true, NULL, NULL, NULL, NULL),
            ($10, $11, $12, $13, 'Lọ 500ml', $14, 0, true, true, NULL, NULL, NULL, NULL)`,
    [
      randomUUID(),
      cheapA.id,
      vendorA.id,
      `aq-sku-cheap-${suffix}`,
      cheapA.priceMinor,
      randomUUID(),
      dearA.id,
      `aq-sku-dear-${suffix}`,
      dearA.priceMinor,
      randomUUID(),
      middleB.id,
      vendorB.id,
      `aq-sku-mid-${suffix}`,
      middleB.priceMinor,
    ],
  );
  await ownerPool.query(
    `INSERT INTO product_certifications
       (id, product_id, vendor_id, star_rating, certificate_number, issuing_authority,
        issued_at, expires_at, document_asset_id, status, is_current,
        verified_by_user_id, verified_at)
     VALUES ($1, $2, $3, 4, $4, 'AQ Authority', now() - interval '30 days',
             now() + interval '365 days', $5, 'VERIFIED', true, $6, now())`,
    [randomUUID(), cheapA.id, vendorA.id, `aq-cert-${suffix}`, document.id, adminUser.id],
  );

  // Two submissions of the same product: the queue's "Ngày đăng" is the newer
  // one (DR-0042 §2), not the first and not `created_at`.
  await ownerPool.query(
    `INSERT INTO audit_logs (actor_id, vendor_id, action, resource_type, resource_id, created_at)
     VALUES ($1, $2, 'VENDOR_PRODUCT_SUBMITTED', 'Product', $3, $4),
            ($1, $2, 'VENDOR_PRODUCT_SUBMITTED', 'Product', $3, $5),
            ($1, $2, 'VENDOR_PRODUCT_UPDATED', 'Product', $3, $6)`,
    [
      adminUser.id,
      vendorA.id,
      cheapA.id,
      '2026-09-20T02:00:00.000Z',
      submittedAt,
      '2026-09-30T02:00:00.000Z',
    ],
  );

  moduleRef = await Test.createTestingModule({
    imports: [ClsModule.forRoot()],
    providers: [
      TransactionManager,
      ProductsRepository,
      ProductsService,
      {
        provide: DATABASE,
        useValue: drizzle(appPool, { schema, casing: 'snake_case' }),
      },
      {
        provide: PinoLogger,
        useValue: { setContext: vi.fn(), warn: vi.fn() },
      },
      {
        provide: STORAGE_PROVIDER,
        useValue: { getPublicUrl: vi.fn().mockReturnValue('https://cdn.ocopify.test/x.png') },
      },
      // The queue only reads `products`; the collaborators below belong to the
      // write paths of the same service and are never entered here.
      { provide: ProductPublicationService, useValue: {} },
      { provide: ProductCertificationService, useValue: {} },
      { provide: MediaService, useValue: {} },
      { provide: ProductsPublicRepository, useValue: {} },
      { provide: ReviewsRepository, useValue: {} },
      // The admin queue is not a cached read path.
      { provide: CacheService, useValue: {} },
    ],
  }).compile();

  service = moduleRef.get(ProductsService);
});

afterAll(async () => {
  await moduleRef.close();
  const vendorIds = [[vendorA.id, vendorB.id]];
  await ownerPool.query('DELETE FROM audit_logs WHERE vendor_id = ANY($1)', vendorIds);
  await ownerPool.query('DELETE FROM product_certifications WHERE vendor_id = ANY($1)', vendorIds);
  await ownerPool.query('DELETE FROM product_variants WHERE vendor_id = ANY($1)', vendorIds);
  await ownerPool.query('DELETE FROM products WHERE vendor_id = ANY($1)', vendorIds);
  await ownerPool.query('DELETE FROM media_assets WHERE id = $1', [document.id]);
  await ownerPool.query('DELETE FROM users WHERE id = $1', [adminUser.id]);
  await ownerPool.query('DELETE FROM vendors WHERE id = ANY($1)', vendorIds);
  await ownerPool.query('DELETE FROM categories WHERE id = $1', [category.id]);
  await ownerPool.query('DELETE FROM provinces WHERE id = $1', [province.id]);
  await ownerPool.query('DELETE FROM regions WHERE id = $1', [region.id]);
  await Promise.all([appPool.end(), ownerPool.end()]);
});

const query = {
  page: 1,
  limit: 20,
  search: marker,
  sortBy: 'createdAt',
  sortOrder: 'desc',
} as const;

describe('ProductsService.getProductsForAdmin — hàng đợi xuyên gian hàng', () => {
  it('xếp sản phẩm của hai gian hàng khác nhau trong cùng một trang', async () => {
    const result = await service.getProductsForAdmin({ ...query }, adminUser.id);

    const byId = new Map(result.items.map((item) => [item.id, item]));
    expect([...byId.keys()].sort()).toEqual([cheapA.id, dearA.id, middleB.id].sort());
    expect(byId.get(cheapA.id)?.vendorName).toBe(vendorA.name);
    expect(byId.get(middleB.id)?.vendorName).toBe(vendorB.name);
    expect(new Set(result.items.map((item) => item.vendorId)).size).toBe(2);
    expect(result.meta.total).toBe(3);
  });

  it('trả tên ngành hàng, giá nhỏ nhất, tồn khả bán và hạng sao hiện hành', async () => {
    const result = await service.getProductsForAdmin({ ...query }, adminUser.id);
    const cheap = result.items.find((item) => item.id === cheapA.id);
    const middle = result.items.find((item) => item.id === middleB.id);

    expect(cheap).toMatchObject({
      categoryName: 'AQ Chè khô',
      priceMinor: cheapA.priceMinor,
      stockQuantity: 4,
      starRating: 4,
      status: 'PENDING_REVIEW',
    });
    // No current, verified certificate: the column is null, not 0 and not
    // missing.
    expect(middle?.starRating).toBeNull();
    expect(middle?.stockQuantity).toBe(0);
    expect(middle?.priceMinor).toBe(middleB.priceMinor);
  });

  it('trả quy cách, kích thước của biến thể mặc định và lần gửi duyệt gần nhất', async () => {
    const result = await service.getProductsForAdmin({ ...query }, adminUser.id);
    const cheap = result.items.find((item) => item.id === cheapA.id);
    const dear = result.items.find((item) => item.id === dearA.id);

    expect(cheap).toMatchObject({
      packagingSpec: 'Hộp 250g',
      lengthCm: 20,
      widthCm: 15,
      heightCm: 10,
      submittedAt,
    });
    expect(typeof cheap?.createdAt).toBe('string');
    // No packaging filled, no submission recorded: null, never invented.
    expect(dear).toMatchObject({
      packagingSpec: null,
      lengthCm: null,
      widthCm: null,
      heightCm: null,
      submittedAt: null,
    });
  });

  it('sắp xếp theo giá thật sự đổi thứ tự, kể cả khi hai gian hàng xen nhau', async () => {
    const ascending = await service.getProductsForAdmin(
      { ...query, sortBy: 'priceMinor', sortOrder: 'asc' },
      adminUser.id,
    );
    const descending = await service.getProductsForAdmin(
      { ...query, sortBy: 'priceMinor', sortOrder: 'desc' },
      adminUser.id,
    );

    expect(ascending.items.map((item) => item.id)).toEqual([cheapA.id, middleB.id, dearA.id]);
    expect(descending.items.map((item) => item.id)).toEqual([dearA.id, middleB.id, cheapA.id]);
  });

  // ASCII names on purpose: `Chè đắt` versus `Chè rẻ` would order differently
  // under a C collation than under a Vietnamese one, and the point here is the
  // allow-list, not the collation.
  it('sắp xếp theo tồn kho và theo tên bằng cùng allow-list', async () => {
    const byStock = await service.getProductsForAdmin(
      { ...query, sortBy: 'stockQuantity', sortOrder: 'desc' },
      adminUser.id,
    );
    const byName = await service.getProductsForAdmin(
      { ...query, sortBy: 'name', sortOrder: 'asc' },
      adminUser.id,
    );

    expect(byStock.items.map((item) => item.stockQuantity)).toEqual([11, 4, 0]);
    expect(byName.items.map((item) => item.name)).toEqual([
      `${marker} Che A`,
      `${marker} Che B`,
      `${marker} Mat ong C`,
    ]);
  });
});
