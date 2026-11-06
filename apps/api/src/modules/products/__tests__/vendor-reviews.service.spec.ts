import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { AuthContext } from '@/common/index.js';
import { type Tx } from '@/core/database/drizzle.module.js';
import { type ProductReview } from '@/core/database/schema/product-reviews.js';
import { type TransactionManager } from '@/core/database/transaction.manager.js';
import { ProductReviewNotFoundError } from '@/modules/products/errors/product.errors.js';
import {
  type ReviewsRepository,
  type VendorReviewRow,
} from '@/modules/products/reviews.repository.js';
import { VendorReviewsService } from '@/modules/products/vendor-reviews.service.js';

const VENDOR_A = '11111111-1111-1111-1111-111111111111';
const REVIEW_ID = '22222222-2222-2222-2222-222222222222';
const PRODUCT_ID = '33333333-3333-3333-3333-333333333333';
const USER_ID = '44444444-4444-4444-4444-444444444444';

const dummyTx = {} as unknown as Tx;

function review(overrides: Partial<ProductReview> = {}): ProductReview {
  return {
    id: REVIEW_ID,
    productId: PRODUCT_ID,
    variantId: null,
    userId: null,
    reviewerName: 'Nguyễn Thị Mai',
    reviewerAvatarUrl: null,
    rating: 5,
    content: 'Trà thơm, đóng gói cẩn thận.',
    media: [],
    isVerifiedPurchase: true,
    helpfulCount: 3,
    vendorReply: null,
    vendorReplyAt: null,
    status: 'APPROVED',
    moderatedByUserId: null,
    moderatedAt: null,
    moderationReason: null,
    createdAt: new Date('2026-06-01T00:00:00Z'),
    updatedAt: new Date('2026-06-01T00:00:00Z'),
    deletedAt: null,
    ...overrides,
  };
}

function row(overrides: Partial<ProductReview> = {}): VendorReviewRow {
  return {
    review: review(overrides),
    variantName: 'Hộp 250g',
    productName: 'Trà shan tuyết',
    productSlug: 'tra-shan-tuyet',
  };
}

const staff: AuthContext = {
  id: USER_ID,
  jti: 'test-session',
  email: 'owner@htx.test',
  role: 'VENDOR_STAFF',
  activeVendorId: VENDOR_A,
  activeVendorRole: 'STAFF',
};

describe('VendorReviewsService', () => {
  let service: VendorReviewsService;
  let repo: Partial<ReviewsRepository>;
  let txManager: Partial<TransactionManager>;

  beforeEach(() => {
    repo = {
      findReviewsForVendor: vi.fn().mockResolvedValue({ items: [row()], total: 1 }),
      countAwaitingReply: vi.fn().mockResolvedValue(1),
      findForVendorById: vi.fn().mockResolvedValue(row()),
      setVendorReply: vi.fn().mockResolvedValue(review({ vendorReply: 'Cảm ơn chị.' })),
    };

    txManager = {
      runInRequestContext: vi
        .fn()
        .mockImplementation((callback: (tx: Tx) => Promise<unknown>) => callback(dummyTx)),
    };

    service = new VendorReviewsService(repo as ReviewsRepository, txManager as TransactionManager);
  });

  /*
   * A review on another cooperative's product is not found, not forbidden:
   * answering 403 would confirm the id exists (rule 06 §C5). RLS already hides
   * the row, so the repository returns nothing and this is what the shop sees.
   */
  it('answers 404 when the review belongs to another shop', async () => {
    vi.mocked(repo.findForVendorById!).mockResolvedValue(null);

    await expect(
      service.upsertReply(REVIEW_ID, { body: 'Xin chào' }, staff),
    ).rejects.toBeInstanceOf(ProductReviewNotFoundError);
    expect(repo.setVendorReply).not.toHaveBeenCalled();
  });

  it('refuses to answer a review a platform admin has hidden', async () => {
    vi.mocked(repo.findForVendorById!).mockResolvedValue(row({ status: 'HIDDEN' }));

    await expect(
      service.upsertReply(REVIEW_ID, { body: 'Xin chào' }, staff),
    ).rejects.toBeInstanceOf(ProductReviewNotFoundError);
  });

  /*
   * The whole point of the three-column `UPDATE`: the customer's rating and
   * words survive an answer untouched.
   */
  it('leaves the rating and the review text alone when the shop replies', async () => {
    const answered = await service.upsertReply(REVIEW_ID, { body: 'Cảm ơn chị.' }, staff);

    expect(repo.setVendorReply).toHaveBeenCalledWith(REVIEW_ID, 'Cảm ơn chị.', dummyTx);
    expect(answered.rating).toBe(5);
    expect(answered.content).toBe('Trà thơm, đóng gói cẩn thận.');
  });

  it('clears both reply columns when the shop removes its answer', async () => {
    vi.mocked(repo.setVendorReply!).mockResolvedValue(review());

    const cleared = await service.removeReply(REVIEW_ID, staff);

    expect(repo.setVendorReply).toHaveBeenCalledWith(REVIEW_ID, null, dummyTx);
    expect(cleared.vendorReply).toBeNull();
    expect(cleared.vendorReplyAt).toBeNull();
  });

  it('reports how many reviews are still waiting for an answer', async () => {
    const page = await service.listReviews({ page: 1, limit: 20 }, staff);

    expect(page.meta.awaitingReplyCount).toBe(1);
    expect(page.items[0]?.productName).toBe('Trà shan tuyết');
  });
});
