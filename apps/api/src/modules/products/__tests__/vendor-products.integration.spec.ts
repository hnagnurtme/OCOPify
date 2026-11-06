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
import { ResourceNotFoundError } from '@/core/errors/app.error.js';
import { STORAGE_PROVIDER } from '@/integrations/storage/storage.interface.js';
import {
  ProductNotFoundError,
  ProductStatusTransitionError,
} from '@/modules/products/errors/product.errors.js';
import { ProductsRepository } from '@/modules/products/products.repository.js';
import { VendorProductsService } from '@/modules/products/vendor-products.service.js';

/**
 * The vendor surface asserted end to end against a real Postgres, as the
 * runtime role: the two things that must hold are that one cooperative cannot
 * reach another's catalogue through the service, and that a status change the
 * vendor does not own is refused by the service *before* the statement reaches
 * `trg_products_vendor_status_guard` — a 42501 from the trigger reaches the
 * client as a bare 403 with no explanation (plan/02-vendor-catalog.md §12.7).
 *
 * Connected as `boilerplate_app` through `TransactionManager`, never as the
 * owner, because the owner is not subject to the policies
 * (docs/rules/08-testing.md C2).
 */
const env = getEnv();

const suffix = randomUUID();
const region = { id: randomUUID(), code: `R${suffix.slice(0, 6)}` };
const province = { id: randomUUID(), code: `P${suffix.slice(0, 6)}` };
const category = { id: randomUUID(), slug: `vp-cat-${suffix}` };
const vendorA = { id: randomUUID(), slug: `vp-a-${suffix}` };
const vendorB = { id: randomUUID(), slug: `vp-b-${suffix}` };
const draftA = { id: randomUUID(), slug: `vp-draft-a-${suffix}` };
const publishedA = { id: randomUUID(), slug: `vp-live-a-${suffix}` };
// A second published product, used only by the `Tạm ẩn` test: sharing one row
// with the submit-refusal test would make the suite order-dependent
// (docs/rules/08-testing.md B4).
const withdrawA = { id: randomUUID(), slug: `vp-withdraw-a-${suffix}` };
const productB = { id: randomUUID(), slug: `vp-b-prod-${suffix}` };
// A draft the platform refused (Q37): the reasons must reach the vendor, and
// resubmitting must wipe them under the vendor-mode trigger.
const rejectedA = { id: randomUUID(), slug: `vp-rejected-a-${suffix}` };
const variantA = { id: randomUUID(), sku: `vp-sku-a-${suffix}` };
const certDocument = { id: randomUUID() };
const certificationA = { id: randomUUID(), expiresAt: new Date('2030-03-04T05:06:07.000Z') };
const staffUser = { id: randomUUID(), email: `vp-staff-${suffix}@ocopify.test` };

let appPool: Pool;
let ownerPool: Pool;
let moduleRef: TestingModule;
let service: VendorProductsService;
let cls: ClsService<AppClsStore>;

function authFor(vendorId: string): AuthContext {
  return {
    id: staffUser.id,
    email: staffUser.email,
    jti: randomUUID(),
    role: 'VENDOR_STAFF',
    activeVendorId: vendorId,
    activeVendorRole: 'STAFF',
    memberships: [{ vendorId, role: 'STAFF', status: 'ACTIVE' }],
  };
}

/** Runs `fn` with the request-scoped access context a vendor request would have. */
async function asVendor<T>(vendorId: string, fn: () => Promise<T>): Promise<T> {
  return cls.run(async () => {
    cls.set(CLS_KEYS.accessContext, { accessMode: 'vendor', vendorId });
    return fn();
  });
}

beforeAll(async () => {
  appPool = new Pool({ connectionString: env.DATABASE_URL, max: 4 });
  ownerPool = new Pool({ connectionString: env.MIGRATION_DATABASE_URL, max: 1 });

  await ownerPool.query(
    `INSERT INTO regions (id, code, slug, name, is_active) VALUES ($1, $2, $3, 'VP Region', true)`,
    [region.id, region.code, `vp-region-${suffix}`],
  );
  await ownerPool.query(
    `INSERT INTO provinces (id, code, name, region_id, is_active)
     VALUES ($1, $2, 'VP Province', $3, true)`,
    [province.id, province.code, region.id],
  );
  await ownerPool.query(
    `INSERT INTO categories (id, name, slug, is_active) VALUES ($1, 'VP Category', $2, true)`,
    [category.id, category.slug],
  );
  await ownerPool.query(
    `INSERT INTO vendors (id, name, slug, is_active) VALUES ($1, 'VP A', $2, true), ($3, 'VP B', $4, true)`,
    [vendorA.id, vendorA.slug, vendorB.id, vendorB.slug],
  );
  await ownerPool.query(
    `INSERT INTO users (id, email, password_hash, full_name, role, vendor_id)
     VALUES ($1, $2, 'x', 'VP Staff', 'VENDOR_STAFF', $3)`,
    [staffUser.id, staffUser.email, vendorA.id],
  );
  await ownerPool.query(
    `INSERT INTO products (id, vendor_id, category_id, origin_province_id, name, slug, status, published_at)
     VALUES ($1, $4, $7, $8, 'VP Draft A', $2, 'DRAFT', NULL),
            ($3, $4, $7, $8, 'VP Live A', $5, 'PUBLISHED', now()),
            ($11, $4, $7, $8, 'VP Withdraw A', $12, 'PUBLISHED', now()),
            ($6, $9, $7, $8, 'VP Product B', $10, 'DRAFT', NULL)`,
    [
      draftA.id,
      draftA.slug,
      publishedA.id,
      vendorA.id,
      publishedA.slug,
      productB.id,
      category.id,
      province.id,
      vendorB.id,
      productB.slug,
      withdrawA.id,
      withdrawA.slug,
    ],
  );
  await ownerPool.query(
    `INSERT INTO products
       (id, vendor_id, category_id, origin_province_id, name, slug, status,
        rejection_reason_codes, rejection_note, rejected_at, rejected_by_user_id)
     VALUES ($1, $2, $3, $4, 'VP Rejected A', $5, 'DRAFT',
             ARRAY['MISSING_DIMENSIONS', 'IMAGES_UNCLEAR'], 'Bổ sung kích thước hộp.',
             '2026-10-30T02:00:00.000Z', $6)`,
    [rejectedA.id, vendorA.id, category.id, province.id, rejectedA.slug, staffUser.id],
  );
  await ownerPool.query(
    `INSERT INTO product_variants
       (id, product_id, vendor_id, sku, name, price_minor, stock_quantity, is_active, is_default)
     VALUES ($1, $2, $3, $4, 'Hũ 250g', 50000, 3, true, true)`,
    [variantA.id, draftA.id, vendorA.id, variantA.sku],
  );

  /*
   * A current certification on the live product. It is here for one assertion:
   * the expiry has to reach the API as a Date, and a raw sub-select hands the
   * driver a string unless the fragment maps it — which crashed the list
   * endpoint with a 500 the moment the correlation fix made this value real.
   */
  await ownerPool.query(
    `INSERT INTO media_assets
       (id, storage_key, original_file_name, mime_type, size_bytes, created_by_user_id,
        visibility, status)
     VALUES ($1, $2, 'ocop.pdf', 'application/pdf', 100, $3, 'PRIVATE', 'VERIFIED')`,
    [certDocument.id, `test/${certDocument.id}`, staffUser.id],
  );
  await ownerPool.query(
    `INSERT INTO product_certifications
       (id, product_id, vendor_id, star_rating, certificate_number, issuing_authority,
        issued_at, expires_at, document_asset_id, status, is_current,
        verified_by_user_id, verified_at)
     VALUES ($1, $2, $3, 4, $4, 'UBND tỉnh', now() - interval '1 day', $5, $6, 'VERIFIED', true,
             $7, now())`,
    [
      certificationA.id,
      publishedA.id,
      vendorA.id,
      `VP-CERT-${suffix}`,
      certificationA.expiresAt,
      certDocument.id,
      staffUser.id,
    ],
  );

  moduleRef = await Test.createTestingModule({
    imports: [ClsModule.forRoot()],
    providers: [
      TransactionManager,
      ProductsRepository,
      VendorProductsService,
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
        useValue: {
          getPublicUrl: vi.fn().mockReturnValue('https://cdn.ocopify.test/x.png'),
          copyObject: vi.fn(),
        },
      },
      // No Redis in this module; the writes under test only have to reach the
      // database, and the cache's own behaviour is covered by cache.service.spec.ts.
      { provide: CacheService, useValue: passThroughCache() },
    ],
  }).compile();

  service = moduleRef.get(VendorProductsService);
  cls = moduleRef.get<ClsService<AppClsStore>>(ClsService);
});

afterAll(async () => {
  await moduleRef.close();
  await ownerPool.query('DELETE FROM audit_logs WHERE actor_id = $1', [staffUser.id]);
  await ownerPool.query('DELETE FROM product_certifications WHERE vendor_id = ANY($1)', [
    [vendorA.id, vendorB.id],
  ]);
  await ownerPool.query('DELETE FROM product_variants WHERE vendor_id = ANY($1)', [
    [vendorA.id, vendorB.id],
  ]);
  await ownerPool.query('DELETE FROM products WHERE vendor_id = ANY($1)', [
    [vendorA.id, vendorB.id],
  ]);
  await ownerPool.query('DELETE FROM media_assets WHERE id = $1', [certDocument.id]);
  await ownerPool.query('DELETE FROM users WHERE id = $1', [staffUser.id]);
  await ownerPool.query('DELETE FROM vendors WHERE id = ANY($1)', [[vendorA.id, vendorB.id]]);
  await ownerPool.query('DELETE FROM categories WHERE id = $1', [category.id]);
  await ownerPool.query('DELETE FROM provinces WHERE id = $1', [province.id]);
  await ownerPool.query('DELETE FROM regions WHERE id = $1', [region.id]);
  await Promise.all([appPool.end(), ownerPool.end()]);
});

describe('VendorProductsService — cách ly hai gian hàng', () => {
  it('chỉ liệt kê sản phẩm của gian hàng trong phiên, gồm cả bản thảo', async () => {
    const result = await asVendor(vendorA.id, () =>
      service.listProducts(
        { page: 1, limit: 50, sortBy: 'createdAt', sortOrder: 'desc' },
        authFor(vendorA.id),
      ),
    );

    const ids = result.items.map((item) => item.id);
    expect(ids).toContain(draftA.id);
    expect(ids).toContain(publishedA.id);
    expect(ids).not.toContain(productB.id);
  });

  it('trả hạn chứng nhận dạng ISO và hạng sao thật, không phải chuỗi thô của driver', async () => {
    const result = await asVendor(vendorA.id, () =>
      service.listProducts(
        { page: 1, limit: 50, sortBy: 'createdAt', sortOrder: 'desc' },
        authFor(vendorA.id),
      ),
    );

    const live = result.items.find((item) => item.id === publishedA.id);
    expect(live).toBeDefined();
    expect(live?.ocopStarRating).toBe(4);
    expect(live?.certificationExpiresAt).toBe(certificationA.expiresAt.toISOString());
  });

  it('đếm ba thẻ số trên toàn bộ gian hàng, không theo trang', async () => {
    const result = await asVendor(vendorA.id, () =>
      service.listProducts(
        { page: 1, limit: 1, sortBy: 'createdAt', sortOrder: 'desc' },
        authFor(vendorA.id),
      ),
    );

    expect(result.items).toHaveLength(1);
    // One active variant with 3 units: below the low-stock threshold, and its
    // parent is a DRAFT so it is not selling yet.
    expect(result.meta.stats).toEqual({
      sellingSkuCount: 0,
      lowStockCount: 1,
      outOfStockCount: 0,
    });
  });

  it('gian hàng A không đọc được sản phẩm của gian hàng B qua service', async () => {
    await expect(
      asVendor(vendorA.id, () => service.getProduct(productB.id, authFor(vendorA.id))),
    ).rejects.toThrow(ProductNotFoundError);
  });

  it('gian hàng A không sửa được sản phẩm của gian hàng B qua service', async () => {
    await expect(
      asVendor(vendorA.id, () =>
        service.updateProduct(productB.id, { summary: 'hijacked' }, authFor(vendorA.id)),
      ),
    ).rejects.toThrow(ProductNotFoundError);
  });
});

describe('VendorProductsService — đọc dữ liệu tham chiếu trong chế độ vendor', () => {
  it('trả tên ngành hàng và tên tỉnh thật, không còn N/A', async () => {
    const detail = await asVendor(vendorA.id, () =>
      service.getProduct(draftA.id, authFor(vendorA.id)),
    );

    expect(detail.category).toMatchObject({ id: category.id, name: 'VP Category' });
    expect(detail.originProvince).toMatchObject({ id: province.id, name: 'VP Province' });
  });

  it('cho tạo sản phẩm mới với ngành hàng và tỉnh đang hoạt động', async () => {
    const slug = `vp-created-${suffix}`;
    const created = await asVendor(vendorA.id, () =>
      service.createProduct(
        {
          name: 'VP Created',
          slug,
          categoryId: category.id,
          originProvinceId: province.id,
        },
        authFor(vendorA.id),
      ),
    );

    expect(created).toMatchObject({ slug, status: 'DRAFT', vendorId: vendorA.id });
    expect(created.category.name).toBe('VP Category');
  });

  it('từ chối ngành hàng không tồn tại bằng lỗi domain, không bằng lỗi khoá ngoại', async () => {
    await expect(
      asVendor(vendorA.id, () =>
        service.createProduct(
          {
            name: 'VP Orphan',
            slug: `vp-orphan-${suffix}`,
            categoryId: randomUUID(),
            originProvinceId: province.id,
          },
          authFor(vendorA.id),
        ),
      ),
    ).rejects.toThrow(ResourceNotFoundError);
  });
});

describe('VendorProductsService — tạm ẩn', () => {
  it('rút sản phẩm đang bán về bản thảo và xoá ngày xuất bản trong một câu UPDATE', async () => {
    const detail = await asVendor(vendorA.id, () =>
      service.withdrawFromSale(withdrawA.id, authFor(vendorA.id)),
    );

    expect(detail.status).toBe('DRAFT');
    expect(detail.publishedAt).toBeNull();

    const row = await ownerPool.query<{ status: string; published_at: Date | null }>(
      'SELECT status, published_at FROM products WHERE id = $1',
      [withdrawA.id],
    );
    expect(row.rows).toEqual([{ status: 'DRAFT', published_at: null }]);
  });

  it('từ chối tạm ẩn một bản thảo ở tầng service, không để trigger bắn 42501', async () => {
    const promise = asVendor(vendorA.id, () =>
      service.withdrawFromSale(draftA.id, authFor(vendorA.id)),
    );

    await expect(promise).rejects.toThrow(ProductStatusTransitionError);
    await expect(promise).rejects.not.toMatchObject({ code: '42501' });
  });
});

describe('VendorProductsService — gửi duyệt', () => {
  it('từ chối gửi duyệt sản phẩm đang PUBLISHED ở tầng service, không để trigger bắn 42501', async () => {
    const promise = asVendor(vendorA.id, () =>
      service.submitForReview(publishedA.id, authFor(vendorA.id)),
    );

    await expect(promise).rejects.toThrow(ProductStatusTransitionError);
    // A 42501 from the trigger would arrive as a 403 with no status in it.
    await expect(promise).rejects.not.toMatchObject({ code: '42501' });
  });

  it('chuyển bản thảo sang PENDING_REVIEW và ghi nhật ký kiểm toán có vendorId', async () => {
    const detail = await asVendor(vendorA.id, () =>
      service.submitForReview(draftA.id, authFor(vendorA.id)),
    );

    expect(detail.status).toBe('PENDING_REVIEW');

    const audit = await ownerPool.query<{ action: string; vendor_id: string }>(
      `SELECT action, vendor_id FROM audit_logs WHERE resource_id = $1 AND actor_id = $2`,
      [draftA.id, staffUser.id],
    );
    expect(audit.rows).toEqual([{ action: 'VENDOR_PRODUCT_SUBMITTED', vendor_id: vendorA.id }]);
  });
});

describe('VendorProductsService — lý do từ chối (Q37)', () => {
  const expected = {
    reasonCodes: ['MISSING_DIMENSIONS', 'IMAGES_UNCLEAR'],
    note: 'Bổ sung kích thước hộp.',
    rejectedAt: '2026-10-30T02:00:00.000Z',
  };

  it('trả lý do từ chối trên danh sách và chi tiết, null cho sản phẩm chưa bị từ chối', async () => {
    const list = await asVendor(vendorA.id, () =>
      service.listProducts(
        { page: 1, limit: 50, sortBy: 'createdAt', sortOrder: 'desc' },
        authFor(vendorA.id),
      ),
    );
    const rejected = list.items.find((item) => item.id === rejectedA.id);
    const live = list.items.find((item) => item.id === publishedA.id);
    expect(rejected?.rejection).toEqual(expected);
    expect(live?.rejection).toBeNull();

    const detail = await asVendor(vendorA.id, () =>
      service.getProduct(rejectedA.id, authFor(vendorA.id)),
    );
    expect(detail.rejection).toEqual(expected);
  });

  it('gửi duyệt lại xoá cả bốn cột từ chối trong chế độ vendor, trigger không chặn', async () => {
    const detail = await asVendor(vendorA.id, () =>
      service.submitForReview(rejectedA.id, authFor(vendorA.id)),
    );

    expect(detail.status).toBe('PENDING_REVIEW');
    expect(detail.rejection).toBeNull();
    const row = await ownerPool.query(
      `SELECT rejection_reason_codes, rejection_note, rejected_at, rejected_by_user_id
         FROM products WHERE id = $1`,
      [rejectedA.id],
    );
    expect(row.rows).toEqual([
      {
        rejection_reason_codes: null,
        rejection_note: null,
        rejected_at: null,
        rejected_by_user_id: null,
      },
    ]);
  });
});
