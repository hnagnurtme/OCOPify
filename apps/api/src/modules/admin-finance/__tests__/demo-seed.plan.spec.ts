import { describe, expect, it } from 'vitest';

import {
  DEMO_EMAIL_DOMAIN,
  defaultDemoSeedConfig,
} from '@/modules/admin-finance/scripts/demo-seed/demo-seed.config.js';
import {
  buildDemoPlan,
  type DemoCatalogue,
} from '@/modules/admin-finance/scripts/demo-seed/demo-seed.plan.js';
import {
  GENERIC_POOL,
  GROUP_POOLS,
  PRODUCT_GROUPS,
} from '@/modules/admin-finance/scripts/demo-seed/demo-seed.reviews.data.js';
import { verifyPlan } from '@/modules/admin-finance/scripts/demo-seed/demo-seed.verify.js';

const asOf = new Date('2026-12-29T16:00:00Z');
const slugs = Object.values(PRODUCT_GROUPS).flat();
const catalogue: DemoCatalogue = {
  provinces: [
    { id: 'p1', code: '01', name: 'Thành phố Hà Nội', regionId: 'r1', wards: ['Phường A', 'Xã B'] },
    { id: 'p2', code: '48', name: 'Thành phố Đà Nẵng', regionId: 'r2', wards: ['Phường C'] },
  ],
  products: slugs.map((slug, index) => ({
    id: `product-${slug}`,
    slug,
    name: slug,
    thumbnailUrl: null,
    categorySlug: index % 2 === 0 ? 'thuc-pham' : 'do-uong',
    parentCategorySlug: null,
    starRating: 4,
    certificateNumber: null,
    vendor: {
      id: `vendor-${String(index % 6)}`,
      name: `HTX ${String(index % 6)}`,
      slug: `htx-${String(index % 6)}`,
      provinceId: 'p1',
      provinceName: 'Thành phố Hà Nội',
      regionId: 'r1',
      canBePaid: index % 6 !== 5,
    },
    variants: [
      {
        id: `variant-${slug}`,
        sku: slug,
        name: 'Hộp',
        priceMinor: 20_000 + index * 9_000,
        attributes: {},
        shelfLifeDays: index % 9 === 0 ? 7 : 300,
      },
    ],
  })),
};
const plan = buildDemoPlan(catalogue, defaultDemoSeedConfig(asOf, 'test-batch'));

describe('buildDemoPlan', () => {
  it('gives the same batch for the same input', () => {
    expect(buildDemoPlan(catalogue, defaultDemoSeedConfig(asOf, 'test-batch'))).toEqual(plan);
  });

  it('passes its own checks at the planned size', () => {
    expect(verifyPlan(plan)).toEqual([]);
    expect(plan.orders.length).toBeGreaterThan(380);
    expect(plan.reviews.length).toBeGreaterThan(150);
    const sold = new Set(
      plan.orders.flatMap((o) => o.packages.flatMap((p) => p.items)).map((i) => i.productId),
    );
    expect(sold.size).toBe(slugs.length);
  });

  it('reports a batch whose money does not add up', () => {
    const broken = buildDemoPlan(catalogue, defaultDemoSeedConfig(asOf, 'test-batch'));
    const [first] = broken.orders;
    if (first === undefined) throw new Error('no order');
    first.order.grandTotalMinor += 1;
    expect(verifyPlan(broken)).toContain(`${first.order.orderCode}: total mismatch`);
  });

  it('never leaves an order the expiry job or the carrier desk would act on', () => {
    for (const { order, packages } of plan.orders) {
      expect(order.status).not.toBe('PENDING_PAYMENT');
      for (const { subOrder, shipment } of packages) {
        expect(['RETURNED', 'DISPUTED']).not.toContain(subOrder.status);
        expect(['RETURNING', 'RETURNED', 'DELIVERY_FAILED']).not.toContain(shipment.shippingStatus);
      }
    }
  });

  it('only sends perishable goods by COD within the region', () => {
    const perishable = new Set(
      slugs.filter((_, index) => index % 9 === 0).map((s) => `product-${s}`),
    );
    const refused = plan.orders.filter(
      ({ order, packages }) =>
        order.selectedPaymentMethod === 'COD' &&
        order.deliveryAddressSnapshot.provinceCode === '48' &&
        packages.some(({ items }) => items.some((item) => perishable.has(item.productId))),
    );
    expect(refused).toEqual([]);
  });

  it('draws only delivered packages whose money is in, and leaves the last two batches open', () => {
    const statuses = plan.payoutBatches.map(({ status }) => status);
    expect(statuses.slice(-2)).toEqual(['PENDING_APPROVAL', 'DRAFT']);
    expect(statuses.slice(0, -2).every((status) => status === 'PAID')).toBe(true);
    const settled = new Map(plan.reconciliations.map(({ row }) => [row.id, row.settledAt]));
    for (const batch of plan.payoutBatches) {
      for (const { order, pack } of batch.lines.flatMap((line) => line.packages)) {
        expect(pack.subOrder.deliveredAt).not.toBeNull();
        expect(pack.subOrder.vendorId).not.toBe('vendor-5');
        if (order.order.selectedPaymentMethod !== 'COD') continue;
        const at = settled.get(pack.shipment.reconciliationId ?? '');
        expect(at != null && at <= batch.createdAt).toBe(true);
      }
    }
  });

  it('reviews a product once per buyer, after the order completed', () => {
    const completed = new Map(
      plan.orders.flatMap(({ order, packages }) =>
        packages.flatMap(({ items }) =>
          items.map((item) => [`${order.buyerId}|${item.productId}|${order.id}`, order] as const),
        ),
      ),
    );
    const pairs = plan.reviews.map((review) => `${String(review.userId)}|${review.productId}`);
    expect(new Set(pairs).size).toBe(pairs.length);
    for (const review of plan.reviews) {
      const orders = [...completed].filter(([key]) =>
        key.startsWith(`${String(review.userId)}|${review.productId}|`),
      );
      expect(
        orders.some(
          ([, order]) => order.completedAt !== null && order.completedAt <= review.createdAt,
        ),
      ).toBe(true);
    }
  });

  it('leaves recent orders at the early steps, inside the 24-hour confirmation limit', () => {
    const open = plan.orders
      .flatMap(({ packages }) => packages)
      .filter(({ subOrder }) =>
        ['AWAITING_CONFIRMATION', 'CONFIRMED', 'PACKING'].includes(subOrder.status),
      );
    expect(open.length).toBeGreaterThan(0);
    for (const { subOrder } of open) {
      if (subOrder.status !== 'AWAITING_CONFIRMATION') continue;
      expect(asOf.getTime() - subOrder.createdAt.getTime()).toBeLessThan(24 * 3_600_000);
    }
  });

  it('puts at most one poor rating on a product', () => {
    const poor = plan.reviews.filter(({ rating }) => rating <= 2).map(({ productId }) => productId);
    expect(new Set(poor).size).toBe(poor.length);
  });

  it('gives buyers an address no mail can reach and a number no network issues', () => {
    for (const { user } of plan.buyers) {
      expect(user.email.endsWith(`@${DEMO_EMAIL_DOMAIN}`)).toBe(true);
      expect(user.passwordHash).toBeNull();
      expect(user.phoneNumber).toMatch(/^030\d{7}$/);
    }
  });
});

describe('review texts', () => {
  it('make no health claim and are unique across pools', () => {
    const texts = [GENERIC_POOL, ...Object.values(GROUP_POOLS)].flatMap((pool) =>
      Object.values(pool).flat(),
    );
    expect(new Set(texts).size).toBe(texts.length);
    expect(texts.filter((text) => /chữa|khỏi bệnh|điều trị|hết đau|giảm đau/i.test(text))).toEqual(
      [],
    );
  });
});
