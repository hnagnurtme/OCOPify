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
import { AdminReviewsService } from '@/modules/products/admin-reviews.service.js';
import { ProductReviewAlreadyHiddenError } from '@/modules/products/errors/product.errors.js';
import { ReviewsRepository } from '@/modules/products/reviews.repository.js';

/**
 * `/admin/reviews` against a real Postgres, as the runtime role (Q38).
 *
 * What the unit suite cannot show: the list crosses shops, the filters and the
 * search survive SQL, the stats count what they say, a hide lands in the row
 * and in `audit_logs` together, and a hidden review drops out of the public
 * list, the public rating summary and the shop's own list — the three read
 * paths that filter on `status` in their WHERE clause.
 *
 * Connected as `boilerplate_app` through `TransactionManager`, never as the
 * owner, because the owner is not subject to the policies
 * (docs/rules/08-testing.md C2). The `public` RLS branch itself is asserted in
 * `product-vendor-rls.integration.spec.ts` (0034).
 */
const env = getEnv();

const suffix = randomUUID().slice(0, 8);
const marker = `arv${suffix}`;
const region = { id: randomUUID(), code: `AR${suffix.slice(0, 6)}` };
const province = { id: randomUUID(), code: `AV${suffix.slice(0, 6)}` };
const category = { id: randomUUID(), slug: `ar-cat-${suffix}` };
const vendorA = { id: randomUUID(), slug: `ar-a-${suffix}`, name: `${marker} HTX A` };
const vendorB = { id: randomUUID(), slug: `ar-b-${suffix}`, name: `${marker} HTX B` };
const productA = { id: randomUUID(), slug: `ar-pa-${suffix}`, name: `${marker} Trà A` };
const productB = { id: randomUUID(), slug: `ar-pb-${suffix}`, name: `${marker} Mật ong B` };
const adminUser = { id: randomUUID(), email: `ar-admin-${suffix}@ocopify.test` };

// Five reviews: four recent on A (one 1-star with a photo, one 2-star, two
// 5-star), one old 4-star on B.
const lowWithPhoto = randomUUID();
const lowPlain = randomUUID();
const highA1 = randomUUID();
const highA2 = randomUUID();
const oldB = randomUUID();
const allReviews = [lowWithPhoto, lowPlain, highA1, highA2, oldB];

let appPool: Pool;
let ownerPool: Pool;
let moduleRef: TestingModule;
let service: AdminReviewsService;
let repo: ReviewsRepository;
let txManager: TransactionManager;
const invalidateCatalog = vi.fn().mockResolvedValue(undefined);

beforeAll(async () => {
  appPool = new Pool({ connectionString: env.DATABASE_URL, max: 4 });
  ownerPool = new Pool({ connectionString: env.MIGRATION_DATABASE_URL, max: 1 });

  await ownerPool.query(
    `INSERT INTO regions (id, code, slug, name, is_active) VALUES ($1, $2, $3, 'AR Region', true)`,
    [region.id, region.code, `ar-region-${suffix}`],
  );
  await ownerPool.query(
    `INSERT INTO provinces (id, code, name, region_id, is_active)
     VALUES ($1, $2, 'AR Province', $3, true)`,
    [province.id, province.code, region.id],
  );
  await ownerPool.query(
    `INSERT INTO categories (id, name, slug, is_active) VALUES ($1, 'AR Chè', $2, true)`,
    [category.id, category.slug],
  );
  await ownerPool.query(
    `INSERT INTO vendors (id, name, slug, is_active) VALUES ($1, $2, $3, true), ($4, $5, $6, true)`,
    [vendorA.id, vendorA.name, vendorA.slug, vendorB.id, vendorB.name, vendorB.slug],
  );
  await ownerPool.query(
    `INSERT INTO users (id, email, password_hash, full_name, role)
     VALUES ($1, $2, 'x', 'AR Quản trị', 'PLATFORM_ADMIN')`,
    [adminUser.id, adminUser.email],
  );
  await ownerPool.query(
    `INSERT INTO products (id, vendor_id, category_id, origin_province_id, name, slug, status)
     VALUES ($1, $2, $3, $4, $5, $6, 'DRAFT'), ($7, $8, $3, $4, $9, $10, 'DRAFT')`,
    [
      productA.id,
      vendorA.id,
      category.id,
      province.id,
      productA.name,
      productA.slug,
      productB.id,
      vendorB.id,
      productB.name,
      productB.slug,
    ],
  );
  await ownerPool.query(
    `INSERT INTO products_reviews (id, product_id, reviewer_name, rating, content, media, created_at)
     VALUES ($1, $6, 'Khách Một', 1, 'Gọi 0912 345 678 mua rẻ hơn', $8::jsonb, now() - interval '1 day'),
            ($2, $6, 'Khách Hai', 2, 'Trà hơi nhạt', '[]', now() - interval '2 days'),
            ($3, $6, 'Khách Ba', 5, 'Rất thơm', '[]', now() - interval '3 days'),
            ($4, $6, 'Khách Bốn', 5, 'Đóng gói đẹp', '[]', now() - interval '4 days'),
            ($5, $7, 'Khách Năm', 4, 'Mật ong ngon', '[]', now() - interval '30 days')`,
    [
      lowWithPhoto,
      lowPlain,
      highA1,
      highA2,
      oldB,
      productA.id,
      productB.id,
      JSON.stringify([{ type: 'IMAGE', url: 'https://cdn.ocopify.test/r.jpg' }]),
    ],
  );

  moduleRef = await Test.createTestingModule({
    imports: [ClsModule.forRoot()],
    providers: [
      TransactionManager,
      ReviewsRepository,
      AdminReviewsService,
      { provide: DATABASE, useValue: drizzle(appPool, { schema, casing: 'snake_case' }) },
      { provide: PinoLogger, useValue: { setContext: vi.fn(), warn: vi.fn() } },
      { provide: CacheService, useValue: { invalidateCatalog } },
    ],
  }).compile();

  service = moduleRef.get(AdminReviewsService);
  repo = moduleRef.get(ReviewsRepository);
  txManager = moduleRef.get(TransactionManager);
});

afterAll(async () => {
  await moduleRef.close();
  await ownerPool.query('DELETE FROM audit_logs WHERE resource_id = ANY($1)', [allReviews]);
  await ownerPool.query('DELETE FROM products_reviews WHERE id = ANY($1)', [allReviews]);
  await ownerPool.query('DELETE FROM products WHERE id = ANY($1)', [[productA.id, productB.id]]);
  await ownerPool.query('DELETE FROM users WHERE id = $1', [adminUser.id]);
  await ownerPool.query('DELETE FROM vendors WHERE id = ANY($1)', [[vendorA.id, vendorB.id]]);
  await ownerPool.query('DELETE FROM categories WHERE id = $1', [category.id]);
  await ownerPool.query('DELETE FROM provinces WHERE id = $1', [province.id]);
  await ownerPool.query('DELETE FROM regions WHERE id = $1', [region.id]);
  await Promise.all([appPool.end(), ownerPool.end()]);
});

const base = { page: 1, limit: 20, q: marker } as const;

describe('AdminReviewsService.list — mọi gian hàng, lọc và tìm', () => {
  it('lists the reviews of two shops, newest first, with product and shop', async () => {
    const page = await service.list({ ...base }, adminUser.id);

    expect(page.items.map((item) => item.id)).toEqual(allReviews);
    expect(page.meta.total).toBe(5);
    expect(page.items[0]).toMatchObject({
      product: { id: productA.id, name: productA.name, slug: productA.slug },
      vendor: { id: vendorA.id, name: vendorA.name, slug: vendorA.slug },
      media: [{ type: 'IMAGE', url: 'https://cdn.ocopify.test/r.jpg' }],
      status: 'APPROVED',
    });
    expect(page.items[4]?.vendor.id).toBe(vendorB.id);
  });

  it('narrows by rating, by shop and by the review text', async () => {
    const oneStar = await service.list({ ...base, rating: 1 }, adminUser.id);
    expect(oneStar.items.map((item) => item.id)).toEqual([lowWithPhoto]);

    const shopB = await service.list({ ...base, vendorId: vendorB.id }, adminUser.id);
    expect(shopB.items.map((item) => item.id)).toEqual([oldB]);

    const byText = await service.list({ page: 1, limit: 20, q: '0912 345' }, adminUser.id);
    expect(byText.items.map((item) => item.id)).toContain(lowWithPhoto);
  });

  it('treats % in the search as a literal', async () => {
    const page = await service.list({ page: 1, limit: 20, q: `${marker}%` }, adminUser.id);
    expect(page.meta.total).toBe(0);
  });
});

describe('AdminReviewsService.hide / unhide', () => {
  it('hides with a reason and an author, audits it, and bumps the catalog cache', async () => {
    invalidateCatalog.mockClear();

    const hidden = await service.hide(
      lowWithPhoto,
      'Thông tin liên hệ ngoài nền tảng',
      adminUser.id,
    );

    expect(hidden).toMatchObject({
      status: 'HIDDEN',
      moderationReason: 'Thông tin liên hệ ngoài nền tảng',
      moderatedByName: 'AR Quản trị',
    });
    expect(hidden.moderatedAt).not.toBeNull();
    expect(invalidateCatalog).toHaveBeenCalledOnce();

    const audit = await ownerPool.query<{
      action: string;
      actor_id: string;
      vendor_id: string;
      after_state: { status: string; reason: string };
    }>(
      `SELECT action, actor_id, vendor_id, after_state FROM audit_logs
        WHERE resource_type = 'ProductReview' AND resource_id = $1`,
      [lowWithPhoto],
    );
    expect(audit.rows).toEqual([
      {
        action: 'PRODUCT_REVIEW_HIDDEN',
        actor_id: adminUser.id,
        vendor_id: vendorA.id,
        after_state: { status: 'HIDDEN', reason: 'Thông tin liên hệ ngoài nền tảng' },
      },
    ]);
  });

  it('refuses a second hide without touching the row', async () => {
    await expect(service.hide(lowWithPhoto, 'Spam', adminUser.id)).rejects.toBeInstanceOf(
      ProductReviewAlreadyHiddenError,
    );

    const page = await service.list({ ...base, status: 'HIDDEN' }, adminUser.id);
    expect(page.items.map((item) => item.id)).toEqual([lowWithPhoto]);
    expect(page.items[0]?.moderationReason).toBe('Thông tin liên hệ ngoài nền tảng');
  });

  it('drops the hidden review from the public list, the public summary and the shop list', async () => {
    await txManager.runAsAdmin('test:public-paths', async (tx) => {
      const publicList = await repo.findReviewsByProductId(productA.id, { page: 1, limit: 20 }, tx);
      expect(publicList.items.map((item) => item.review.id)).not.toContain(lowWithPhoto);
      expect(publicList.total).toBe(3);

      const summary = await repo.getRatingSummary(productA.id, tx);
      expect(summary.totalReviews).toBe(3);
      expect(summary.breakdown[1]).toBe(0);
      expect(summary.mediaCount).toBe(0);
      // (2 + 5 + 5) / 3, the hidden 1-star no longer pulls it down.
      expect(summary.averageRating).toBe(4);

      const shopList = await repo.findReviewsForVendor(vendorA.id, { page: 1, limit: 20 }, tx);
      expect(shopList.items.map((item) => item.review.id)).not.toContain(lowWithPhoto);
    });
  });

  it('counts the stats over the whole table, hidden and low ratings apart', async () => {
    const stats = await service.getStats(adminUser.id);

    // Other suites share the database: assert on lower bounds for the totals
    // and on what this suite alone can move for the rest.
    expect(stats.totalCount).toBeGreaterThanOrEqual(5);
    expect(stats.hiddenCount).toBeGreaterThanOrEqual(1);
    expect(stats.hiddenLast7DaysCount).toBeGreaterThanOrEqual(1);
    expect(stats.newLast7DaysCount).toBeGreaterThanOrEqual(4);
    expect(stats.newWithMediaLast7DaysCount).toBeGreaterThanOrEqual(1);
    expect(stats.lowRatingLast7DaysCount).toBeGreaterThanOrEqual(1);

    await service.unhide(lowWithPhoto, adminUser.id);
    const after = await service.getStats(adminUser.id);
    expect(after.hiddenCount).toBe(stats.hiddenCount - 1);
    expect(after.lowRatingLast7DaysCount).toBe(stats.lowRatingLast7DaysCount + 1);
  });

  it('brings the review back, keeps the last reason as history, and audits it', async () => {
    const page = await service.list({ ...base, rating: 1 }, adminUser.id);
    expect(page.items[0]).toMatchObject({
      status: 'APPROVED',
      moderationReason: 'Thông tin liên hệ ngoài nền tảng',
      moderatedByName: 'AR Quản trị',
    });

    const actions = await ownerPool.query<{ action: string }>(
      `SELECT action FROM audit_logs WHERE resource_id = $1 ORDER BY created_at`,
      [lowWithPhoto],
    );
    expect(actions.rows.map((row) => row.action)).toEqual([
      'PRODUCT_REVIEW_HIDDEN',
      'PRODUCT_REVIEW_UNHIDDEN',
    ]);

    // Un-hiding again is a no-op: no third audit entry.
    await service.unhide(lowWithPhoto, adminUser.id);
    const again = await ownerPool.query('SELECT 1 FROM audit_logs WHERE resource_id = $1', [
      lowWithPhoto,
    ]);
    expect(again.rowCount).toBe(2);
  });
});
