import { beforeEach, describe, expect, it, vi, type Mock } from 'vitest';

import { type CacheService } from '@/core/cache/index.js';
import { type Tx } from '@/core/database/drizzle.module.js';
import { type ProductReview } from '@/core/database/schema/product-reviews.js';
import { type TransactionManager } from '@/core/database/transaction.manager.js';
import { AdminReviewsService } from '@/modules/products/admin-reviews.service.js';
import { HideAdminReviewSchema } from '@/modules/products/dto/query-admin-reviews.dto.js';
import {
  AdminProductReviewNotFoundError,
  ProductReviewAlreadyHiddenError,
} from '@/modules/products/errors/product.errors.js';
import {
  type AdminReviewRow,
  type ReviewsRepository,
} from '@/modules/products/reviews.repository.js';

const REVIEW_ID = '22222222-2222-2222-2222-222222222222';
const PRODUCT_ID = '33333333-3333-3333-3333-333333333333';
const VENDOR_ID = '55555555-5555-5555-5555-555555555555';
const ADMIN_ID = '44444444-4444-4444-4444-444444444444';

const dummyTx = {} as unknown as Tx;

function review(overrides: Partial<ProductReview> = {}): ProductReview {
  return {
    id: REVIEW_ID,
    productId: PRODUCT_ID,
    variantId: null,
    userId: null,
    reviewerName: 'Nguyễn Thị Mai',
    reviewerAvatarUrl: null,
    rating: 1,
    content: 'Gọi số 0912 345 678 để mua rẻ hơn.',
    media: [],
    isVerifiedPurchase: true,
    helpfulCount: 0,
    vendorReply: null,
    vendorReplyAt: null,
    status: 'APPROVED',
    moderatedByUserId: null,
    moderatedAt: null,
    moderationReason: null,
    createdAt: new Date('2026-10-30T00:00:00Z'),
    updatedAt: new Date('2026-10-30T00:00:00Z'),
    deletedAt: null,
    ...overrides,
  };
}

function row(overrides: Partial<ProductReview> = {}): AdminReviewRow {
  return {
    review: review(overrides),
    variantName: 'Hộp 250g',
    productName: 'Trà shan tuyết',
    productSlug: 'tra-shan-tuyet',
    vendorId: VENDOR_ID,
    vendorName: 'HTX Chè Mộc Châu',
    vendorSlug: 'htx-che-moc-chau',
    moderatedByName: overrides.moderatedByUserId == null ? null : 'Quản trị viên',
  };
}

describe('AdminReviewsService', () => {
  let service: AdminReviewsService;
  let repo: {
    [K in keyof ReviewsRepository]?: ReturnType<typeof vi.fn>;
  };
  let cache: { invalidateCatalog: Mock<() => Promise<void>> };
  let runAsAdmin: Mock<(reason: string, fn: (tx: Tx) => Promise<unknown>) => Promise<unknown>>;

  beforeEach(() => {
    repo = {
      findReviewsForAdmin: vi.fn().mockResolvedValue({ items: [row()], total: 41 }),
      getAdminStats: vi.fn(),
      lockForModeration: vi.fn().mockResolvedValue({ status: 'APPROVED', vendorId: VENDOR_ID }),
      setModeration: vi.fn().mockResolvedValue(undefined),
      auditModeration: vi.fn().mockResolvedValue(undefined),
      findForAdminById: vi.fn().mockResolvedValue(
        row({
          status: 'HIDDEN',
          moderationReason: 'Thông tin liên hệ ngoài nền tảng',
          moderatedByUserId: ADMIN_ID,
          moderatedAt: new Date('2026-11-01T03:00:00Z'),
        }),
      ),
    };
    cache = { invalidateCatalog: vi.fn<() => Promise<void>>().mockResolvedValue(undefined) };
    runAsAdmin = vi
      .fn<(reason: string, fn: (tx: Tx) => Promise<unknown>) => Promise<unknown>>()
      .mockImplementation((_reason, fn) => fn(dummyTx));

    service = new AdminReviewsService(
      repo as unknown as ReviewsRepository,
      { runAsAdmin } as unknown as TransactionManager,
      cache as unknown as CacheService,
    );
  });

  it('pages the list in admin mode and maps product and shop', async () => {
    const page = await service.list({ page: 2, limit: 20 }, ADMIN_ID);

    expect(runAsAdmin).toHaveBeenCalledOnce();
    expect(page.meta).toEqual({ page: 2, limit: 20, total: 41, totalPages: 3 });
    expect(page.items[0]).toMatchObject({
      id: REVIEW_ID,
      status: 'APPROVED',
      product: { id: PRODUCT_ID, name: 'Trà shan tuyết', slug: 'tra-shan-tuyet' },
      vendor: { id: VENDOR_ID, name: 'HTX Chè Mộc Châu', slug: 'htx-che-moc-chau' },
      moderationReason: null,
      moderatedAt: null,
    });
  });

  it('hides with the reason, audits it, and retires the catalog cache after commit', async () => {
    const order: string[] = [];
    runAsAdmin.mockImplementation(async (_reason, fn) => {
      const result = await fn(dummyTx);
      order.push('commit');
      return result;
    });
    cache.invalidateCatalog.mockImplementation(() => {
      order.push('invalidate');
      return Promise.resolve();
    });

    const item = await service.hide(REVIEW_ID, 'Thông tin liên hệ ngoài nền tảng', ADMIN_ID);

    expect(repo.setModeration).toHaveBeenCalledWith(
      REVIEW_ID,
      { status: 'HIDDEN', actorId: ADMIN_ID, reason: 'Thông tin liên hệ ngoài nền tảng' },
      dummyTx,
    );
    expect(repo.auditModeration).toHaveBeenCalledWith(
      expect.objectContaining({
        actorId: ADMIN_ID,
        vendorId: VENDOR_ID,
        reviewId: REVIEW_ID,
        action: 'PRODUCT_REVIEW_HIDDEN',
        before: 'APPROVED',
        after: 'HIDDEN',
      }),
      dummyTx,
    );
    expect(item.status).toBe('HIDDEN');
    expect(item.moderatedByName).toBe('Quản trị viên');
    expect(order).toEqual(['commit', 'invalidate']);
  });

  it('refuses to hide a review that is already hidden, and writes nothing', async () => {
    repo.lockForModeration?.mockResolvedValue({ status: 'HIDDEN', vendorId: VENDOR_ID });

    await expect(service.hide(REVIEW_ID, 'Spam', ADMIN_ID)).rejects.toBeInstanceOf(
      ProductReviewAlreadyHiddenError,
    );
    expect(repo.setModeration).not.toHaveBeenCalled();
    expect(repo.auditModeration).not.toHaveBeenCalled();
    expect(cache.invalidateCatalog).not.toHaveBeenCalled();
  });

  it('answers 404 for a missing or deleted review', async () => {
    repo.lockForModeration?.mockResolvedValue(null);

    await expect(service.hide(REVIEW_ID, 'Spam', ADMIN_ID)).rejects.toBeInstanceOf(
      AdminProductReviewNotFoundError,
    );
    await expect(service.unhide(REVIEW_ID, ADMIN_ID)).rejects.toBeInstanceOf(
      AdminProductReviewNotFoundError,
    );
  });

  it('brings a hidden review back without passing a reason, and audits it', async () => {
    repo.lockForModeration?.mockResolvedValue({ status: 'HIDDEN', vendorId: VENDOR_ID });
    repo.findForAdminById?.mockResolvedValue(row({ status: 'APPROVED' }));

    const item = await service.unhide(REVIEW_ID, ADMIN_ID);

    expect(repo.setModeration).toHaveBeenCalledWith(
      REVIEW_ID,
      { status: 'APPROVED', actorId: ADMIN_ID },
      dummyTx,
    );
    expect(repo.auditModeration).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'PRODUCT_REVIEW_UNHIDDEN', before: 'HIDDEN' }),
      dummyTx,
    );
    expect(item.status).toBe('APPROVED');
    expect(cache.invalidateCatalog).toHaveBeenCalledOnce();
  });

  it('treats un-hiding a public review as a no-op: no write, no audit, no cache bump', async () => {
    repo.findForAdminById?.mockResolvedValue(row());

    const item = await service.unhide(REVIEW_ID, ADMIN_ID);

    expect(item.status).toBe('APPROVED');
    expect(repo.setModeration).not.toHaveBeenCalled();
    expect(repo.auditModeration).not.toHaveBeenCalled();
    expect(cache.invalidateCatalog).not.toHaveBeenCalled();
  });
});

describe('HideAdminReviewSchema', () => {
  it('requires a reason that is not blank', () => {
    expect(HideAdminReviewSchema.safeParse({}).success).toBe(false);
    expect(HideAdminReviewSchema.safeParse({ reason: '   ' }).success).toBe(false);
    expect(HideAdminReviewSchema.safeParse({ reason: 'Spam' }).success).toBe(true);
  });

  it('rejects fields the server decides', () => {
    expect(HideAdminReviewSchema.safeParse({ reason: 'Spam', status: 'HIDDEN' }).success).toBe(
      false,
    );
  });
});
