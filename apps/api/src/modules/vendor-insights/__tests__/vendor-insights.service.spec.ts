import { Test } from '@nestjs/testing';
import { describe, expect, it, vi } from 'vitest';

import type { AuthContext } from '@/common/index.js';
import { TransactionManager } from '@/core/database/transaction.manager.js';
import {
  VendorInsightsContextRequiredError,
  VendorInsightsForbiddenError,
  VendorInsightsPeriodTooLongError,
} from '@/modules/vendor-insights/errors/vendor-insights.errors.js';
import { VendorInsightsRepository } from '@/modules/vendor-insights/vendor-insights.repository.js';
import {
  VendorInsightsService,
  resolveInsightsPeriod,
} from '@/modules/vendor-insights/vendor-insights.service.js';

const VENDOR_ID = '0b4a7b2e-7f74-4b0c-9a4e-3d8a0b6b1f21';

function makeSession(overrides: Partial<AuthContext>): AuthContext {
  return {
    id: '7b7b0a5e-9f6e-4f10-9a1a-1f1a1c0d2e33',
    jti: 'jti-1',
    email: 'member@htx.vn',
    role: 'VENDOR_ADMIN',
    activeVendorId: VENDOR_ID,
    activeVendorRole: 'OWNER',
    ...overrides,
  };
}

async function createHarness() {
  const repo = {
    sumRevenueTotals: vi
      .fn()
      .mockResolvedValueOnce({
        revenueMinor: 4_000_000,
        netEarningMinor: 3_680_000,
        subOrderCount: 8,
      })
      .mockResolvedValueOnce({
        revenueMinor: 2_500_000,
        netEarningMinor: 2_300_000,
        subOrderCount: 5,
      }),
    findCategoryBreakdown: vi.fn().mockResolvedValue([
      {
        categoryId: 'c1',
        categoryName: 'Trà & Đồ uống',
        quantitySold: 30,
        revenueMinor: 3_000_000,
      },
      {
        categoryId: 'c2',
        categoryName: 'Hạt dinh dưỡng',
        quantitySold: 10,
        revenueMinor: 1_000_000,
      },
    ]),
    findOcopStarBreakdown: vi.fn().mockResolvedValue([
      { starRating: 4, quantitySold: 30, revenueMinor: 3_000_000 },
      { starRating: 3, quantitySold: 10, revenueMinor: 1_000_000 },
    ]),
    findPromoChannelBreakdown: vi.fn().mockResolvedValue([
      { channel: 'FLASH_SALE', quantitySold: 15, revenueMinor: 1_400_000 },
      { channel: 'REGULAR', quantitySold: 25, revenueMinor: 2_600_000 },
    ]),
    findTopProducts: vi.fn().mockResolvedValue([
      {
        productId: 'p1',
        variantId: 'v1',
        productName: 'Trà Tân Cương',
        variantName: 'Hộp 500g',
        sku: 'TTC-500',
        thumbnailUrl: null,
        ocopStarRating: 4,
        quantitySold: 30,
        orderCount: 6,
        stockQuantity: 5,
        revenueMinor: 3_000_000,
      },
    ]),
    findFulfillmentFunnel: vi.fn().mockResolvedValue({
      placedCount: 10,
      confirmedCount: 9,
      shippedCount: 8,
      completedCount: 8,
      uniqueBuyerCount: 7,
      repeatBuyerCount: 2,
    }),
    findReviewStats: vi.fn().mockResolvedValue({
      totalReviews: 10,
      ratingSum: 48,
      repliedCount: 8,
      star1: 0,
      star2: 0,
      star3: 1,
      star4: 0,
      star5: 9,
    }),
    findTopHelpfulReviews: vi.fn().mockResolvedValue([
      {
        id: 'r1',
        productId: 'p1',
        productName: 'Trà Tân Cương',
        reviewerName: 'Trần B',
        rating: 5,
        content: 'Trà rất thơm',
        helpfulCount: 12,
        mediaCount: 1,
        vendorReply: 'Cảm ơn quý khách',
        createdAt: new Date('2026-11-20T00:00:00Z'),
      },
    ]),
    findUnrepliedLowReviews: vi.fn().mockResolvedValue([]),
  };

  const runInVendorContext = vi
    .fn()
    .mockImplementation(async (_vendorId: string, fn: (tx: unknown) => Promise<unknown>) => fn({}));

  const moduleRef = await Test.createTestingModule({
    providers: [
      VendorInsightsService,
      { provide: VendorInsightsRepository, useValue: repo },
      { provide: TransactionManager, useValue: { runInVendorContext } },
    ],
  }).compile();

  return {
    service: moduleRef.get(VendorInsightsService),
    repo,
    runInVendorContext,
  };
}

describe('VendorInsightsService', () => {
  it('returns revenue figures, AOV comparison, and low-stock cover days to OWNER', async () => {
    const { service, runInVendorContext } = await createHarness();
    const overview = await service.getOverview({}, makeSession({ activeVendorRole: 'OWNER' }));

    expect(runInVendorContext).toHaveBeenCalledWith(VENDOR_ID, expect.any(Function));
    expect(overview.canViewRevenue).toBe(true);
    expect(overview.revenueComparison?.currentRevenueMinor).toBe(4_000_000);
    expect(overview.revenueComparison?.currentAovMinor).toBe(500_000);
    expect(overview.categoryBreakdown[0]?.revenueMinor).toBe(3_000_000);
    expect(overview.categoryBreakdown[0]?.quantityShareBps).toBe(7500);
    expect(overview.topProducts[0]?.isLowStock).toBe(true);
    expect(overview.topProducts[0]?.daysOfCover).toBe(5);
    expect(overview.reviewsSummary.averageRatingBps).toBe(480);
    expect(overview.reviewsSummary.replyRateBps).toBe(8000);
  });

  it('redacts every revenue figure and skips sumRevenueTotals for STAFF', async () => {
    const { service, repo } = await createHarness();
    const overview = await service.getOverview(
      {},
      makeSession({ role: 'VENDOR_STAFF', activeVendorRole: 'STAFF' }),
    );

    expect(overview.canViewRevenue).toBe(false);
    expect(overview.revenueComparison).toBeNull();
    expect(repo.sumRevenueTotals).not.toHaveBeenCalled();
    expect(overview.categoryBreakdown[0]?.revenueMinor).toBeNull();
    expect(overview.categoryBreakdown[0]?.revenueShareBps).toBeNull();
    expect(overview.categoryBreakdown[0]?.quantitySold).toBe(30);
    expect(overview.topProducts[0]?.revenueMinor).toBeNull();
    expect(overview.topProducts[0]?.quantitySold).toBe(30);
  });

  it('rejects missing shop context, non-member callers, and windows over 366 days', async () => {
    const { service } = await createHarness();

    await expect(
      service.getOverview({}, makeSession({ activeVendorId: '' })),
    ).rejects.toBeInstanceOf(VendorInsightsContextRequiredError);

    await expect(
      service.getOverview({}, makeSession({ role: 'CUSTOMER', activeVendorRole: undefined })),
    ).rejects.toBeInstanceOf(VendorInsightsForbiddenError);

    expect(() => resolveInsightsPeriod('2024-01-01T00:00:00Z', '2026-06-01T00:00:00Z')).toThrow(
      VendorInsightsPeriodTooLongError,
    );
  });
});
