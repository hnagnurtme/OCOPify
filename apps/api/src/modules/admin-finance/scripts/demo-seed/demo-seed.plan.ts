import type * as schema from '@/core/database/schema/index.js';
import {
  FINANCE_UTC_OFFSET_MS,
  MS_PER_DAY,
} from '@/modules/admin-finance/admin-finance.constants.js';
import { CartFinancialCalculator, type CartItemQueryResult } from '@/modules/cart/index.js';
import {
  commissionBpsFor,
  DEFAULT_COMMISSION_BPS,
  packageCommission,
} from '@/modules/checkout/index.js';

import {
  demoEmail,
  type DemoSeedConfig,
  MAX_POOR_REVIEWS_PER_PRODUCT,
} from './demo-seed.config.js';
import { demoId, SeededRandom } from './demo-seed.random.js';
import {
  GENERIC_POOL,
  GROUP_POOLS,
  PRODUCT_GROUPS,
  type ReviewTier,
  VENDOR_REPLIES,
} from './demo-seed.reviews.data.js';

/**
 * Works out the whole batch in memory: people, orders, reviews and the dated
 * money movements. Pure and deterministic, so it can be listed, tested and run
 * again without touching the database.
 */

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const PAYMENT_WINDOW_MS = 15 * MINUTE;
const CONFIRM_SLA_MS = 24 * HOUR;
const CARRIERS = ['GHTK', 'GHN'] as const;
const MAX_TEXT_USES = 2;

export interface CatalogueVariant {
  id: string;
  sku: string;
  name: string;
  priceMinor: number;
  attributes: schema.ProductVariantAttributes;
  shelfLifeDays: number | null;
}

export interface CatalogueProduct {
  id: string;
  slug: string;
  name: string;
  thumbnailUrl: string | null;
  categorySlug: string | null;
  parentCategorySlug: string | null;
  starRating: number | null;
  certificateNumber: string | null;
  vendor: {
    id: string;
    name: string;
    slug: string;
    provinceId: string | null;
    provinceName: string | null;
    regionId: string | null;
    /** Has an active payout account; without one the shop stays out of the batches. */
    canBePaid: boolean;
  };
  variants: CatalogueVariant[];
}

export interface CatalogueProvince {
  id: string;
  code: string;
  name: string;
  regionId: string | null;
  wards: string[];
}

export interface DemoCatalogue {
  products: CatalogueProduct[];
  provinces: CatalogueProvince[];
}

export interface PlannedBuyer {
  user: schema.NewUser & { id: string; createdAt: Date };
  address: schema.NewUserAddress & { id: string };
  province: CatalogueProvince;
}

export type OrderRow = schema.Order;
export type SubOrderRow = schema.SubOrder;

export interface PlannedPackage {
  /** The row as it stands before any payout batch draws it. */
  subOrder: SubOrderRow;
  shipment: schema.Shipment;
  items: (schema.NewOrderItem & { id: string })[];
}

export interface PlannedOrder {
  order: OrderRow;
  packages: PlannedPackage[];
  payment: schema.Payment | null;
  refund: schema.Refund | null;
  history: (schema.NewOrderStateHistory & { id: string; createdAt: Date })[];
}

export interface PlannedReconciliation {
  row: schema.CarrierReconciliation;
  parcels: { order: PlannedOrder; pack: PlannedPackage }[];
}

export interface PlannedPayoutLine {
  id: string;
  vendorId: string;
  grossMinor: number;
  commissionMinor: number;
  netMinor: number;
  packages: { order: PlannedOrder; pack: PlannedPackage }[];
}

export interface PlannedPayoutBatch {
  id: string;
  code: string;
  periodStart: string;
  periodEnd: string;
  status: 'DRAFT' | 'PENDING_APPROVAL' | 'PAID';
  createdAt: Date;
  lockedAt: Date | null;
  paidAt: Date | null;
  lines: PlannedPayoutLine[];
}

export type PlannedReview = schema.NewProductReview & {
  id: string;
  createdAt: Date;
};

export type DemoEvent =
  | { at: Date; kind: 'ORDER_PLACED'; order: PlannedOrder }
  | { at: Date; kind: 'PAYMENT_IN'; order: PlannedOrder }
  | { at: Date; kind: 'REFUND_OUT'; order: PlannedOrder }
  | { at: Date; kind: 'COD_COLLECTED'; order: PlannedOrder; pack: PlannedPackage }
  | { at: Date; kind: 'RECONCILIATION_CREATED'; reconciliation: PlannedReconciliation }
  | { at: Date; kind: 'RECONCILIATION_SETTLED'; reconciliation: PlannedReconciliation }
  | { at: Date; kind: 'PAYOUT_DRAWN'; batch: PlannedPayoutBatch }
  | { at: Date; kind: 'PAYOUT_PAID'; batch: PlannedPayoutBatch }
  | { at: Date; kind: 'REVIEW'; review: PlannedReview };

export interface DemoPlan {
  config: DemoSeedConfig;
  buyers: PlannedBuyer[];
  orders: PlannedOrder[];
  reconciliations: PlannedReconciliation[];
  payoutBatches: PlannedPayoutBatch[];
  reviews: PlannedReview[];
  /** Everything above in the order it happened. */
  events: DemoEvent[];
}

const FAMILY_NAMES = [
  ['Nguyễn', 30],
  ['Trần', 14],
  ['Lê', 11],
  ['Phạm', 9],
  ['Hoàng', 6],
  ['Vũ', 5],
  ['Đặng', 4],
  ['Bùi', 4],
  ['Đỗ', 4],
  ['Hồ', 3],
  ['Ngô', 3],
  ['Dương', 2],
] as const;
const FEMALE_NAMES = [
  'Thị Mai',
  'Thu Hà',
  'Ngọc Lan',
  'Thanh Thảo',
  'Minh Châu',
  'Hồng Nhung',
  'Phương Anh',
  'Khánh Vy',
  'Bích Ngọc',
  'Thùy Dung',
  'Kim Oanh',
  'Quỳnh Như',
  'Hải Yến',
  'Diệu Linh',
  'Thu Trang',
  'Mỹ Duyên',
  'Thanh Tâm',
  'Lan Hương',
];
const MALE_NAMES = [
  'Văn Hùng',
  'Minh Tuấn',
  'Quốc Bảo',
  'Đức Anh',
  'Hoàng Long',
  'Thanh Sơn',
  'Gia Huy',
  'Anh Khoa',
  'Trọng Nghĩa',
  'Hữu Phước',
  'Tiến Dũng',
  'Xuân Trường',
  'Công Minh',
  'Nhật Nam',
  'Việt Cường',
  'Đình Phong',
];
const STREETS = [
  'Trần Phú',
  'Lê Lợi',
  'Nguyễn Trãi',
  'Hai Bà Trưng',
  'Lý Thường Kiệt',
  'Quang Trung',
  'Hùng Vương',
  'Nguyễn Huệ',
  'Phan Chu Trinh',
  'Lê Duẩn',
  'Võ Thị Sáu',
  'Điện Biên Phủ',
];
/** Provinces with more online shoppers. The rest weigh 1. */
const PROVINCE_WEIGHTS: Readonly<Record<string, number>> = {
  'Thành phố Hồ Chí Minh': 14,
  'Thành phố Hà Nội': 14,
  'Thành phố Đà Nẵng': 7,
  'Thành phố Cần Thơ': 4,
  'Thành phố Hải Phòng': 4,
  'Tỉnh Đồng Nai': 4,
};
const PROVIDER_OF: Readonly<Record<string, schema.PaymentProviderCode>> = {
  VIETQR: 'PAYOS',
  VNPAY: 'VNPAY',
  ZALOPAY: 'ZALOPAY',
};
const HOUR_WEIGHTS: readonly (readonly [number, number])[] = [
  [7, 2],
  [8, 4],
  [9, 5],
  [10, 5],
  [11, 5],
  [12, 6],
  [13, 4],
  [14, 4],
  [15, 4],
  [16, 4],
  [17, 5],
  [18, 5],
  [19, 8],
  [20, 10],
  [21, 10],
  [22, 6],
  [23, 2],
];
const EXPIRED_REASON = 'Hệ thống tự động hủy đơn do quá hạn thanh toán 15 phút';
const BUYER_CANCEL_REASONS = [
  'Muốn thay đổi địa chỉ nhận hàng',
  'Đặt nhầm số lượng',
  'Không còn nhu cầu mua',
  'Muốn đổi sang sản phẩm khác',
];
const VENDOR_CANCEL_REASONS = [
  'Tạm hết hàng',
  'Lô hàng chưa kịp đóng gói',
  'Địa chỉ ngoài vùng giao',
];

const later = (from: Date, ms: number): Date => new Date(from.getTime() + Math.round(ms));

/** `YYYY-MM-DD` on the Vietnamese calendar. */
export function localDay(at: Date): string {
  return new Date(at.getTime() + FINANCE_UTC_OFFSET_MS).toISOString().slice(0, 10);
}

/** An instant from Vietnamese wall-clock parts. `day` may run past the end of the month. */
function localInstant(year: number, month: number, day: number, hour = 0, minute = 0): Date {
  return new Date(Date.UTC(year, month - 1, day, hour, minute) - FINANCE_UTC_OFFSET_MS);
}

export function buildDemoPlan(catalogue: DemoCatalogue, config: DemoSeedConfig): DemoPlan {
  if (catalogue.products.length === 0 || catalogue.provinces.length === 0) {
    throw new Error('The catalogue has no published product or no province');
  }
  const id = (key: string): string => demoId(config.batch, key);
  const buyers = planBuyers(catalogue, config, (key) => demoId('demo-buyers', key));
  const orders = planOrders(catalogue, buyers, config, id);
  const reconciliations = planReconciliations(orders, config, id);
  const payoutBatches = planPayouts(catalogue, orders, reconciliations, config, id);
  const reviews = planReviews(catalogue, orders, config, id);

  const events: DemoEvent[] = [];
  for (const planned of orders) {
    events.push({ at: planned.order.createdAt, kind: 'ORDER_PLACED', order: planned });
    if (planned.payment?.paidAt != null) {
      events.push({ at: planned.payment.paidAt, kind: 'PAYMENT_IN', order: planned });
    }
    if (planned.refund?.processedAt != null) {
      events.push({ at: planned.refund.processedAt, kind: 'REFUND_OUT', order: planned });
    }
    for (const pack of planned.packages) {
      if (pack.shipment.codCollectedAt !== null) {
        events.push({
          at: pack.shipment.codCollectedAt,
          kind: 'COD_COLLECTED',
          order: planned,
          pack,
        });
      }
    }
  }
  for (const reconciliation of reconciliations) {
    const { row } = reconciliation;
    events.push({ at: row.createdAt, kind: 'RECONCILIATION_CREATED', reconciliation });
    if (row.settledAt !== null) {
      events.push({ at: row.settledAt, kind: 'RECONCILIATION_SETTLED', reconciliation });
    }
  }
  for (const batch of payoutBatches) {
    events.push({ at: batch.createdAt, kind: 'PAYOUT_DRAWN', batch });
    if (batch.paidAt !== null) events.push({ at: batch.paidAt, kind: 'PAYOUT_PAID', batch });
  }
  for (const review of reviews) events.push({ at: review.createdAt, kind: 'REVIEW', review });
  events.sort((a, b) => a.at.getTime() - b.at.getTime());

  return { config, buyers, orders, reconciliations, payoutBatches, reviews, events };
}

function planBuyers(
  catalogue: DemoCatalogue,
  config: DemoSeedConfig,
  id: (key: string) => string,
): PlannedBuyer[] {
  const random = new SeededRandom('demo-buyers');
  const firstMonth = Object.keys(config.ordersPerMonth).sort()[0] ?? '2026-08';
  const [year = 2026, month = 8] = firstMonth.split('-').map(Number);
  const usedNames = new Set<string>();
  const provinces = catalogue.provinces.filter((province) => province.wards.length > 0);

  return Array.from({ length: config.buyerCount }, (_, index) => {
    const number = index + 1;
    const isFemale = random.chance(0.6);
    let fullName = '';
    do {
      fullName = `${random.weighted(FAMILY_NAMES)} ${random.pick(isFemale ? FEMALE_NAMES : MALE_NAMES)}`;
    } while (usedNames.has(fullName));
    usedNames.add(fullName);

    const province = random.weighted(
      provinces.map((item) => [item, PROVINCE_WEIGHTS[item.name] ?? 1] as const),
    );
    // No Vietnamese network uses the 030 prefix, so the number belongs to nobody.
    const phone = `03001${String(number).padStart(5, '0')}`;
    const createdAt = localInstant(year, month, 1 - random.int(3, 40), random.int(8, 21));
    const userId = id(`user:${String(number)}`);
    return {
      user: {
        id: userId,
        email: demoEmail(number),
        passwordHash: null,
        fullName,
        phoneNumber: phone,
        gender: isFemale ? 'FEMALE' : 'MALE',
        role: 'CUSTOMER',
        createdAt,
        updatedAt: createdAt,
      },
      address: {
        id: id(`address:${String(number)}`),
        userId,
        recipientName: fullName,
        recipientPhone: phone,
        provinceId: province.id,
        provinceName: province.name,
        wardName: random.pick(province.wards),
        streetAddress: `${String(random.int(2, 268))} ${random.pick(STREETS)}`,
        isDefault: true,
        createdAt,
        updatedAt: createdAt,
      },
      province,
    };
  });
}

/** Moments at which orders are placed: more on weekends and in the evening. */
function planOrderTimes(config: DemoSeedConfig, random: SeededRandom): Date[] {
  const times: Date[] = [];
  for (const [key, fullCount] of Object.entries(config.ordersPerMonth)) {
    const [year = 0, month = 0] = key.split('-').map(Number);
    const daysInMonth = new Date(Date.UTC(year, month, 0)).getUTCDate();
    const days = Array.from({ length: daysInMonth }, (_, index) => index + 1).filter(
      (day) => localInstant(year, month, day) < config.asOf,
    );
    const count = Math.round((fullCount * days.length) / daysInMonth);
    const weightedDays = days.map((day) => {
      const weekday = new Date(Date.UTC(year, month - 1, day)).getUTCDay();
      return [day, weekday === 0 || weekday === 6 ? 1.6 : 1] as const;
    });
    for (let index = 0; index < count; index++) {
      const at = localInstant(
        year,
        month,
        random.weighted(weightedDays),
        random.weighted(HOUR_WEIGHTS),
        random.int(0, 59),
      );
      const placedAt = later(at, random.int(0, 59_000));
      // The current day is cut short, and an unpaid order must have had time to expire.
      if (placedAt.getTime() <= config.asOf.getTime() - 2 * PAYMENT_WINDOW_MS) times.push(placedAt);
    }
  }
  return times.sort((a, b) => a.getTime() - b.getTime());
}

interface PickedLine {
  product: CatalogueProduct;
  variant: CatalogueVariant;
  quantity: number;
}

function planOrders(
  catalogue: DemoCatalogue,
  buyers: PlannedBuyer[],
  config: DemoSeedConfig,
  id: (key: string) => string,
): PlannedOrder[] {
  const random = new SeededRandom(`${config.batch}:orders`);
  const times = planOrderTimes(config, random);

  // Few products take most of the sales (Zipf); costly ones sell less.
  const ranked = random.shuffle(
    [...catalogue.products].sort((a, b) => a.slug.localeCompare(b.slug)),
  );
  const popularity = ranked.map((product, index) => {
    const price = Math.min(...product.variants.map((variant) => variant.priceMinor));
    return [product, (1 / (index + 1) ** 0.85) * (price > 400_000 ? 0.4 : 1)] as const;
  });
  const buyerWeights = random
    .shuffle(buyers)
    .map((buyer, index) => [buyer, index < buyers.length * 0.35 ? 3.2 : 0.9] as const);
  const usedNumbers = new Set<number>();
  const usedCodes = new Set<string>();

  const pickLine = (product: CatalogueProduct): PickedLine => {
    const variant = random.pick(product.variants);
    const quantity =
      variant.priceMinor < 50_000
        ? random.int(2, 6)
        : random.weighted([
            [1, 7],
            [2, 3],
            [3, variant.priceMinor < 200_000 ? 1 : 0],
          ]);
    return { product, variant, quantity };
  };
  const uniqueNumber = (): number => {
    let value = random.int(100_000_000, 999_999_999);
    while (usedNumbers.has(value)) value = random.int(100_000_000, 999_999_999);
    usedNumbers.add(value);
    return value;
  };

  return times.map((createdAt, index) => {
    // Every product sells at least once: the first orders walk through the list.
    const anchor =
      index % 5 === 0 && index / 5 < ranked.length
        ? (ranked[index / 5] ?? random.weighted(popularity))
        : random.weighted(popularity);
    const lines = [pickLine(anchor)];
    const addFrom = (candidates: readonly (readonly [CatalogueProduct, number])[]): void => {
      const open = candidates.filter(
        ([product]) => !lines.some((line) => line.product.id === product.id),
      );
      if (open.length > 0) lines.push(pickLine(random.weighted(open)));
    };
    if (random.chance(0.35)) {
      addFrom(popularity.filter(([product]) => product.vendor.id === anchor.vendor.id));
    }
    if (random.chance(0.14)) {
      addFrom(popularity.filter(([product]) => product.vendor.id !== anchor.vendor.id));
    }

    let orderCode = '';
    do {
      orderCode = `OCOP-${createdAt.toISOString().slice(0, 10).replace(/-/g, '')}-${String(random.int(100_000, 999_999))}`;
    } while (usedCodes.has(orderCode));
    usedCodes.add(orderCode);

    return planOrder({
      key: String(index + 1),
      buyer: random.weighted(buyerWeights),
      lines,
      createdAt,
      orderCode,
      numericOrderCode: uniqueNumber(),
      numericPaymentCode: uniqueNumber(),
      random,
      config,
      id,
    });
  });
}

function toCartItem(line: PickedLine): CartItemQueryResult {
  const { product, variant, quantity } = line;
  return {
    itemId: variant.id,
    cartId: '',
    quantity,
    isSelected: true,
    unitPriceSnapshotMinor: BigInt(variant.priceMinor),
    productId: product.id,
    productName: product.name,
    productSlug: product.slug,
    productSummary: null,
    productStatus: 'PUBLISHED',
    productDeletedAt: null,
    variantId: variant.id,
    variantName: variant.name,
    variantSku: variant.sku,
    variantPriceMinor: BigInt(variant.priceMinor),
    // Stock is not checked and not taken: demo sales must not empty the shelves.
    variantStockQuantity: quantity,
    variantIsActive: true,
    variantDeletedAt: null,
    variantAttributes: variant.attributes,
    vendorId: product.vendor.id,
    vendorName: product.vendor.name,
    vendorSlug: product.vendor.slug,
    vendorIsActive: true,
    vendorOperationalStatus: 'READY_FOR_SALE',
    vendorProvinceId: product.vendor.provinceId,
    vendorProvinceName: product.vendor.provinceName,
    vendorRegionId: product.vendor.regionId,
    thumbnailUrl: product.thumbnailUrl,
    shelfLifeDays: variant.shelfLifeDays,
    flashSalePriceMinor: null,
  };
}

interface OrderInput {
  key: string;
  buyer: PlannedBuyer;
  lines: PickedLine[];
  createdAt: Date;
  orderCode: string;
  numericOrderCode: number;
  numericPaymentCode: number;
  random: SeededRandom;
  config: DemoSeedConfig;
  id: (key: string) => string;
}

function planOrder(input: OrderInput): PlannedOrder {
  const { key, buyer, lines, createdAt, orderCode, random, config, id } = input;
  const orderId = id(`order:${key}`);
  const buyerId = buyer.user.id;
  const products = new Map(lines.map((line) => [line.product.id, line.product]));

  // The storefront's own calculator, so fees and totals follow the live rules.
  const quote = CartFinancialCalculator.calculate({
    items: lines.map(toCartItem),
    vendorVouchersMap: new Map(),
    platformVoucher: null,
    deliveryAddress: {
      id: buyer.address.id,
      recipientName: buyer.address.recipientName,
      recipientPhone: buyer.address.recipientPhone,
      provinceId: buyer.address.provinceId,
      provinceName: buyer.address.provinceName,
      districtName: null,
      wardName: buyer.address.wardName,
      streetAddress: buyer.address.streetAddress,
      regionId: buyer.province.regionId,
    },
  });

  const wanted = random.weighted<schema.CheckoutPaymentMethodCode>([
    ['VIETQR', 40],
    ['COD', 35],
    ['VNPAY', 15],
    ['ZALOPAY', 10],
  ]);
  const method = wanted === 'COD' && !quote.summary.isCodEligible ? 'VIETQR' : wanted;
  const isCod = method === 'COD';

  // --- What becomes of the order ---
  type Cancel = 'UNPAID' | 'BUYER' | 'VENDOR';
  let cancel: Cancel | null = null;
  if (random.chance(config.cancelRate)) {
    cancel = random.weighted<Cancel>([
      ['UNPAID', isCod ? 0 : 4],
      ['BUYER', 4],
      ['VENDOR', 2],
    ]);
  }
  const paidAt =
    isCod || cancel === 'UNPAID' ? null : later(createdAt, random.between(1, 9) * MINUTE);
  let cancelledAt: Date | null = null;
  if (cancel === 'UNPAID') cancelledAt = later(createdAt, PAYMENT_WINDOW_MS + 40_000);
  else if (cancel !== null) {
    cancelledAt = later(paidAt ?? createdAt, random.between(0.3, 7) * HOUR);
  }
  // Not cancelled yet at the cut-off: the order is simply waiting for the shop.
  if (cancelledAt !== null && cancelledAt > config.asOf) {
    cancel = null;
    cancelledAt = null;
  }
  const cancelReason =
    cancel === null
      ? null
      : cancel === 'UNPAID'
        ? EXPIRED_REASON
        : cancel === 'BUYER'
          ? random.pick(BUYER_CANCEL_REASONS)
          : `Người bán chủ động hủy đơn hàng: ${random.pick(VENDOR_CANCEL_REASONS)}`;
  const cancelInitiator: SubOrderRow['cancelInitiator'] =
    cancel === null ? null : cancel === 'UNPAID' ? 'SYSTEM_PAYMENT' : cancel;
  const isPaidOnline = paidAt !== null;

  const history: PlannedOrder['history'] = [];
  const log = (
    at: Date,
    entry: Omit<schema.NewOrderStateHistory, 'id' | 'orderId' | 'buyerId' | 'createdAt'>,
  ): void => {
    history.push({
      id: id(`history:${key}:${String(history.length)}`),
      orderId,
      buyerId,
      createdAt: at,
      ...entry,
    });
  };

  const placedStatus: schema.OrderStatus = isCod ? 'PROCESSING' : 'PENDING_PAYMENT';
  log(createdAt, {
    entityType: 'MASTER_ORDER',
    fromStatus: null,
    toStatus: placedStatus,
    actorType: 'BUYER',
    actorId: buyerId,
    reason: isCod
      ? `Khách hàng đặt đơn hàng COD (${String(quote.vendorGroups.length)} kiện hàng HTX), chuyển trạng thái xử lý đơn`
      : `Khách hàng đặt đơn hàng mới (${String(quote.vendorGroups.length)} kiện hàng HTX), giữ kho 15 phút`,
  });
  if (paidAt !== null) {
    log(paidAt, {
      entityType: 'MASTER_ORDER',
      fromStatus: 'PENDING_PAYMENT',
      toStatus: 'PAID',
      actorType: 'SYSTEM_WEBHOOK',
      reason: 'Đã thu tiền tạm giữ an toàn, chuyển đơn con cho Hợp tác xã xác nhận',
    });
  }

  const address = buyer.address;
  const snapshot: schema.OrderDeliveryAddressSnapshot = {
    addressId: address.id,
    recipientName: address.recipientName,
    recipientPhone: address.recipientPhone,
    addressLine: address.streetAddress,
    wardCode: 'VN-WARD',
    wardName: address.wardName,
    districtName: null,
    provinceCode: buyer.province.code,
    provinceName: address.provinceName,
    fullAddressText: `${address.streetAddress}, ${address.wardName}, ${address.provinceName}`,
  };

  const packages = quote.vendorGroups.map((group, index): PlannedPackage => {
    const q = group.subOrderQuote;
    const packageIndex = index + 1;
    const subOrderId = id(`sub-order:${key}:${String(packageIndex)}`);
    const subOrderCode = `${orderCode}-P${String(packageIndex)}`;
    const vendor = group.vendor;
    const commission = packageCommission(
      group.items.map((item) => {
        const product = products.get(item.productId);
        return {
          lineTotalMinor: item.lineTotalMinor,
          rateBps:
            product === undefined
              ? DEFAULT_COMMISSION_BPS
              : commissionBpsFor(product.categorySlug, product.parentCategorySlug),
        };
      }),
      q.subOrderValueAfterVendorVoucherMinor,
    );

    // --- The parcel's journey, cut at `asOf` ---
    const start = paidAt ?? createdAt;
    const steps = {
      confirmed: later(start, random.between(0.5, 16) * HOUR),
      packed: new Date(0),
      shipped: new Date(0),
      transit: new Date(0),
      outForDelivery: new Date(0),
      delivered: new Date(0),
      completed: new Date(0),
    };
    steps.packed = later(steps.confirmed, random.between(0.5, 8) * HOUR);
    steps.shipped = later(steps.packed, random.between(1, 18) * HOUR);
    steps.transit = later(steps.shipped, random.between(3, 12) * HOUR);
    steps.outForDelivery = later(steps.transit, random.between(12, 72) * HOUR);
    steps.delivered = later(steps.outForDelivery, random.between(1, 7) * HOUR);
    steps.completed = later(steps.delivered, random.between(2, 66) * HOUR);
    const confirmsReceipt = random.chance(config.confirmRate);
    const reached = (at: Date): Date | null => (cancel === null && at <= config.asOf ? at : null);

    const confirmedAt = reached(steps.confirmed);
    const shippedAt = reached(steps.shipped);
    const deliveredAt = reached(steps.delivered);
    const completedAt = confirmsReceipt ? reached(steps.completed) : null;

    const status: schema.SubOrderStatus =
      cancel !== null
        ? 'CANCELLED'
        : completedAt !== null
          ? 'COMPLETED'
          : deliveredAt !== null
            ? 'DELIVERED'
            : shippedAt !== null
              ? 'SHIPPING'
              : reached(steps.packed) !== null
                ? 'PACKING'
                : confirmedAt !== null
                  ? 'CONFIRMED'
                  : 'AWAITING_CONFIRMATION';
    const shippingStatus: schema.ShippingStatus =
      cancel !== null
        ? 'CANCELLED'
        : deliveredAt !== null
          ? 'DELIVERED'
          : reached(steps.outForDelivery) !== null
            ? 'OUT_FOR_DELIVERY'
            : reached(steps.transit) !== null
              ? 'IN_TRANSIT'
              : shippedAt !== null
                ? 'PICKED'
                : 'READY_TO_PICK';

    const carrierCode = random.pick(CARRIERS);
    const trackingCode = `${carrierCode}-${orderCode}-${String(packageIndex).padStart(2, '0')}`;
    const vendorStep = (
      at: Date | null,
      fromStatus: schema.SubOrderStatus,
      toStatus: schema.SubOrderStatus,
      reason: string,
    ): void => {
      if (at === null) return;
      log(at, {
        subOrderId,
        vendorId: vendor.id,
        entityType: 'SUB_ORDER',
        fromStatus,
        toStatus,
        actorType: 'VENDOR',
        actorId: vendor.id,
        reason,
      });
    };
    vendorStep(confirmedAt, 'AWAITING_CONFIRMATION', 'CONFIRMED', 'Hợp tác xã xác nhận đơn hàng');
    vendorStep(
      reached(steps.packed),
      'CONFIRMED',
      'PACKING',
      'Hợp tác xã bắt đầu đóng gói đơn hàng',
    );
    vendorStep(
      shippedAt,
      'PACKING',
      'SHIPPING',
      `Hợp tác xã bàn giao kiện hàng ${trackingCode} cho đơn vị vận chuyển`,
    );
    if (deliveredAt !== null) {
      log(deliveredAt, {
        subOrderId,
        vendorId: vendor.id,
        entityType: 'SUB_ORDER',
        fromStatus: 'SHIPPING',
        toStatus: 'DELIVERED',
        actorType: 'ADMIN',
        reason: `Vận đơn ${trackingCode} đã giao thành công (simulator bưu tá)`,
      });
    }
    if (completedAt !== null) {
      log(completedAt, {
        subOrderId,
        vendorId: vendor.id,
        entityType: 'SUB_ORDER',
        fromStatus: 'DELIVERED',
        toStatus: 'COMPLETED',
        actorType: 'BUYER',
        actorId: buyerId,
        reason: 'Khách hàng xác nhận đã nhận hàng đạt chuẩn OCOP, chờ chi trả cho HTX',
      });
    }

    const updatedAt =
      [
        cancelledAt,
        completedAt,
        deliveredAt,
        reached(steps.outForDelivery),
        reached(steps.transit),
        shippedAt,
        reached(steps.packed),
        confirmedAt,
        paidAt,
      ].find((at) => at !== null) ?? createdAt;
    const isCollected = isCod && deliveredAt !== null;

    return {
      subOrder: {
        id: subOrderId,
        subOrderCode,
        orderId,
        vendorId: vendor.id,
        buyerId,
        packageIndex,
        status,
        escrowStatus: cancel !== null && isPaidOnline ? 'REFUNDED' : 'HOLDING',
        payoutStatus: 'HOLDING',
        rawSubtotalMinor: q.rawSubtotalMinor,
        vendorVoucherId: null,
        vendorVoucherCodeSnapshot: null,
        vendorDiscountMinor: 0,
        subOrderValueMinor: q.subOrderValueAfterVendorVoucherMinor,
        platformDiscountAllocatedMinor: 0,
        shippingFeeMinor: q.estimatedShippingFeeMinor,
        shippingDiscountAllocatedMinor: 0,
        payableMinor: q.subOrderPayableMinor,
        commissionRateBps: commission.rateBps,
        commissionAmountMinor: commission.amountMinor,
        vendorNetEarningMinor: q.subOrderValueAfterVendorVoucherMinor - commission.amountMinor,
        totalWeightGrams: q.totalWeightGrams,
        confirmByAt: paidAt === null ? null : later(paidAt, CONFIRM_SLA_MS),
        confirmedAt,
        shippedAt,
        deliveredAt,
        escrowReleaseAt: null,
        completedAt,
        cancelledAt,
        cancelReason,
        cancelInitiator,
        createdAt,
        updatedAt,
      },
      shipment: {
        id: id(`shipment:${key}:${String(packageIndex)}`),
        subOrderId,
        orderId,
        vendorId: vendor.id,
        carrierCode,
        direction: 'FORWARD',
        trackingCode,
        shippingStatus,
        codStatus: isCollected ? 'COLLECTED' : 'UNCOLLECTED',
        codAmountMinor: isCod ? q.subOrderPayableMinor : 0,
        shippingFeeMinor: q.estimatedShippingFeeMinor,
        weightGrams: q.totalWeightGrams,
        reconciliationId: null,
        codCollectedAt: isCollected ? deliveredAt : null,
        deliveredAt,
        returnedAt: null,
        returnReceivedAt: null,
        returnCondition: null,
        senderAddressSnapshot: {
          name: vendor.name,
          phone: '19001000',
          addressLine: vendor.provinceName ?? 'Việt Nam',
          wardName: 'Trung tâm',
          provinceName: vendor.provinceName ?? 'Việt Nam',
          fullAddressText: `Kho HTX ${vendor.name}, ${vendor.provinceName ?? 'Việt Nam'}`,
        },
        recipientAddressSnapshot: {
          name: snapshot.recipientName,
          phone: snapshot.recipientPhone,
          addressLine: snapshot.addressLine,
          wardName: snapshot.wardName,
          districtName: null,
          provinceName: snapshot.provinceName,
          fullAddressText: snapshot.fullAddressText,
        },
        carrierNotes: null,
        deliveryAttempts: [],
        createdAt,
        updatedAt,
      },
      items: group.items.map((item) => {
        const product = products.get(item.productId);
        return {
          id: id(`item:${key}:${item.variantId}`),
          orderId,
          subOrderId,
          vendorId: vendor.id,
          buyerId,
          productId: item.productId,
          variantId: item.variantId,
          productNameSnapshot: item.productName,
          productSlugSnapshot: item.productSlug,
          variantNameSnapshot: item.variantName,
          skuSnapshot: item.sku,
          unitLabelSnapshot: item.unitLabel,
          thumbnailUrlSnapshot: item.thumbnailUrl,
          ocopStarRatingSnapshot: product?.starRating ?? null,
          ocopCertificateNoSnapshot: product?.certificateNumber ?? null,
          weightGramsSnapshot: item.weightGrams,
          unitPriceMinor: item.unitPriceMinor,
          originalUnitPriceMinor: item.originalUnitPriceMinor,
          isFlashSaleApplied: false,
          quantity: item.quantity,
          lineTotalMinor: item.lineTotalMinor,
          createdAt,
        };
      }),
    };
  });

  if (cancelledAt !== null && cancel !== null) {
    log(cancelledAt, {
      entityType: 'MASTER_ORDER',
      fromStatus: isPaidOnline ? 'PAID' : placedStatus,
      toStatus: 'CANCELLED',
      actorType: cancel === 'UNPAID' ? 'SYSTEM_CRON' : cancel,
      actorId: cancel === 'BUYER' ? buyerId : null,
      reason: cancelReason,
    });
  }

  const completions = packages.map(({ subOrder }) => subOrder.completedAt);
  const orderCompletedAt = completions.every((at) => at !== null)
    ? completions.reduce((max, at) => (max > at ? max : at))
    : null;
  const status: schema.OrderStatus =
    cancel !== null
      ? 'CANCELLED'
      : orderCompletedAt !== null
        ? 'COMPLETED'
        : isPaidOnline
          ? 'PAID'
          : 'PROCESSING';
  const { summary } = quote;
  const updatedAt = new Date(
    Math.max(...packages.map(({ subOrder }) => subOrder.updatedAt.getTime())),
  );

  const order: OrderRow = {
    id: orderId,
    orderCode,
    numericOrderCode: input.numericOrderCode,
    buyerId,
    cartId: null,
    idempotencyKey: `demo-seed:${config.batch}:${key}`,
    status,
    selectedPaymentMethod: method,
    merchandiseSubtotalMinor: summary.rawMerchandiseSubtotalMinor,
    shippingTotalMinor: summary.totalShippingFeeMinor,
    vendorDiscountTotalMinor: 0,
    platformDiscountTotalMinor: 0,
    shippingDiscountTotalMinor: 0,
    totalDiscountMinor: 0,
    grandTotalMinor: summary.totalPayableMinor,
    currency: 'VND',
    appliedPlatformVoucherId: null,
    appliedPlatformVoucherCodeSnapshot: null,
    deliveryAddressSnapshot: snapshot,
    buyerNote: null,
    expiresAt: later(createdAt, PAYMENT_WINDOW_MS),
    paidAt,
    cancelledAt,
    cancelReason,
    completedAt: orderCompletedAt,
    createdAt,
    updatedAt,
  };

  const provider = PROVIDER_OF[method];
  const payment: schema.Payment | null =
    provider === undefined
      ? null
      : {
          id: id(`payment:${key}`),
          orderId,
          buyerId,
          numericPaymentCode: input.numericPaymentCode,
          method,
          provider,
          amountMinor: order.grandTotalMinor,
          currency: 'VND',
          status: isPaidOnline ? 'SUCCEEDED' : 'EXPIRED',
          // Readable as simulated in a gateway statement.
          providerTxnId: isPaidOnline ? `DEMO-${String(input.numericPaymentCode)}` : null,
          qrPayload: null,
          qrImageUrl: null,
          redirectUrl: null,
          bankTransferSnapshot: null,
          statementCounterparty: null,
          rawInitResponse: null,
          failureReason: isPaidOnline ? null : cancelReason,
          expiresAt: order.expiresAt,
          paidAt,
          cancelledAt: isPaidOnline ? null : cancelledAt,
          createdAt,
          updatedAt: paidAt ?? cancelledAt ?? createdAt,
        };

  const refund: schema.Refund | null =
    cancelledAt === null || payment === null || !isPaidOnline
      ? null
      : {
          id: id(`refund:${key}`),
          refundCode: `RFD-${orderCode}-${String(random.int(1000, 9999))}`,
          orderId,
          subOrderId: null,
          paymentId: payment.id,
          buyerId,
          vendorId: null,
          amountMinor: order.grandTotalMinor,
          reason: cancel === 'BUYER' ? 'USER_CANCEL' : 'VENDOR_REJECT',
          status: 'SUCCEEDED',
          isReturnRequired: false,
          refundDestinationType: 'ORIGINAL_PAYMENT',
          voucherId: null,
          provider: payment.provider,
          providerRefundId: null,
          refundBankSnapshot: null,
          notes: 'Hoàn tiền đơn mô phỏng bị hủy trước khi giao (plan/17)',
          processedAt: cancelledAt,
          refundScope: 'FULL',
          prorataBasisMinor: null,
          vendorBorneMinor: null,
          platformBorneMinor: null,
          createdAt: cancelledAt,
          updatedAt: cancelledAt,
        };

  history.sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime());
  return { order, packages, payment, refund, history };
}

interface HalfMonth {
  start: string;
  end: string;
  /** 00:00 of the first day, and of the day after the last, as UTC instants. */
  from: Date;
  to: Date;
}

function halfMonths(config: DemoSeedConfig): HalfMonth[] {
  return Object.keys(config.ordersPerMonth)
    .sort()
    .flatMap((key) => {
      const [year = 0, month = 0] = key.split('-').map(Number);
      const lastDay = new Date(Date.UTC(year, month, 0)).getUTCDate();
      return [
        { from: 1, to: 15 },
        { from: 16, to: lastDay },
      ].map(({ from, to }) => ({
        start: `${key}-${String(from).padStart(2, '0')}`,
        end: `${key}-${String(to).padStart(2, '0')}`,
        from: localInstant(year, month, from),
        to: localInstant(year, month, to + 1),
      }));
    });
}

/** One statement per carrier and half month, settled three days after it closes. */
function planReconciliations(
  orders: PlannedOrder[],
  config: DemoSeedConfig,
  id: (key: string) => string,
): PlannedReconciliation[] {
  const random = new SeededRandom(`${config.batch}:reconciliations`);
  const result: PlannedReconciliation[] = [];
  for (const period of halfMonths(config)) {
    for (const carrierCode of CARRIERS) {
      const parcels = orders.flatMap((order) =>
        order.packages
          .filter(({ shipment }) => {
            const at = shipment.codCollectedAt;
            return (
              shipment.carrierCode === carrierCode &&
              at !== null &&
              at >= period.from &&
              at < period.to
            );
          })
          .map((pack) => ({ order, pack })),
      );
      if (parcels.length === 0) continue;

      const collected = parcels.reduce((sum, { pack }) => sum + pack.shipment.codAmountMinor, 0);
      const fees = parcels.reduce((sum, { pack }) => sum + pack.shipment.shippingFeeMinor, 0);
      const settledAt = later(period.to, 3 * MS_PER_DAY - 9 * HOUR);
      const isSettled = settledAt <= config.asOf;
      const createdAt = new Date(
        Math.min(later(period.to, 10 * HOUR).getTime(), config.asOf.getTime()),
      );
      const reconciliationId = id(`reconciliation:${carrierCode}:${period.start}`);
      const net = collected - fees;
      for (const { pack } of parcels) pack.shipment.reconciliationId = reconciliationId;
      result.push({
        row: {
          id: reconciliationId,
          reconciliationCode: `REC-${carrierCode}-${period.end.replace(/-/g, '')}-${String(random.int(1000, 9999))}`,
          carrierCode,
          totalShipmentsCount: parcels.length,
          totalCodCollectedMinor: collected,
          totalShippingFeeDeductedMinor: fees,
          netExpectedPayoutMinor: net,
          actualReceivedAmountMinor: isSettled ? net : 0,
          discrepancyAmountMinor: 0,
          status: isSettled ? 'SETTLED' : 'MATCHED',
          bankTransferReference: isSettled
            ? `DEMO-${carrierCode}-${period.end.replace(/-/g, '')}`
            : null,
          settledAt: isSettled ? settledAt : null,
          notes: 'Bảng kê mô phỏng (plan/17)',
          createdAt,
          updatedAt: isSettled ? settledAt : createdAt,
        },
        parcels,
      });
    }
  }
  return result;
}

/**
 * One batch per half month, drawn five days after it closes: past the 72-hour
 * hold and after the carriers settle. The last batch stays a draft and the one
 * before it waits for approval.
 */
function planPayouts(
  catalogue: DemoCatalogue,
  orders: PlannedOrder[],
  reconciliations: PlannedReconciliation[],
  config: DemoSeedConfig,
  id: (key: string) => string,
): PlannedPayoutBatch[] {
  const payable = new Set(
    catalogue.products.filter(({ vendor }) => vendor.canBePaid).map(({ vendor }) => vendor.id),
  );
  const settledAt = new Map(reconciliations.map(({ row }) => [row.id, row.settledAt]));
  const drawn = halfMonths(config)
    .map((period) => ({ period, createdAt: later(period.to, 4 * MS_PER_DAY + 9 * HOUR) }))
    .filter(({ createdAt }) => createdAt <= config.asOf)
    .map(({ period, createdAt }) => {
      const lines = new Map<string, PlannedPayoutLine>();
      for (const order of orders) {
        for (const pack of order.packages) {
          const { subOrder, shipment } = pack;
          const at = subOrder.deliveredAt;
          if (at === null || at < period.from || at >= period.to) continue;
          if (!payable.has(subOrder.vendorId)) continue;
          if (order.order.selectedPaymentMethod === 'COD') {
            const settled = settledAt.get(shipment.reconciliationId ?? '') ?? null;
            if (settled === null || settled > createdAt) continue;
          }
          const line = lines.get(subOrder.vendorId) ?? {
            id: id(`payout-item:${period.start}:${subOrder.vendorId}`),
            vendorId: subOrder.vendorId,
            grossMinor: 0,
            commissionMinor: 0,
            netMinor: 0,
            packages: [],
          };
          line.commissionMinor += subOrder.commissionAmountMinor;
          line.netMinor += subOrder.vendorNetEarningMinor;
          line.grossMinor = line.netMinor + line.commissionMinor;
          line.packages.push({ order, pack });
          lines.set(subOrder.vendorId, line);
        }
      }
      return { period, createdAt, lines: [...lines.values()] };
    })
    .filter(({ lines }) => lines.length > 0);

  return drawn.map(({ period, createdAt, lines }, index) => {
    const fromEnd = drawn.length - 1 - index;
    const status = fromEnd === 0 ? 'DRAFT' : fromEnd === 1 ? 'PENDING_APPROVAL' : 'PAID';
    const batchId = id(`payout-batch:${period.start}`);
    return {
      id: batchId,
      code: `KCT-${period.end.replace(/-/g, '')}-${batchId.slice(0, 4).toUpperCase()}`,
      periodStart: period.start,
      periodEnd: period.end,
      status,
      createdAt,
      lockedAt: status === 'DRAFT' ? null : later(createdAt, 2 * HOUR),
      paidAt: status === 'PAID' ? later(createdAt, 26 * HOUR) : null,
      lines,
    };
  });
}

function planReviews(
  catalogue: DemoCatalogue,
  orders: PlannedOrder[],
  config: DemoSeedConfig,
  id: (key: string) => string,
): PlannedReview[] {
  const random = new SeededRandom(`${config.batch}:reviews`);
  const groupOf = new Map(
    Object.entries(PRODUCT_GROUPS).flatMap(([group, slugs]) =>
      slugs.map((slug) => [slug, group] as const),
    ),
  );
  const slugOf = new Map(catalogue.products.map((product) => [product.id, product.slug]));
  const uses = new Map<string, number>();
  const usedOnProduct = new Set<string>();
  const reviewedPairs = new Set<string>();
  const poorReviews = new Map<string, number>();
  const reviews: PlannedReview[] = [];

  const pickText = (productId: string, tier: ReviewTier): string | null => {
    const group = groupOf.get(slugOf.get(productId) ?? '');
    const isFree = (text: string): boolean =>
      (uses.get(text) ?? 0) < MAX_TEXT_USES && !usedOnProduct.has(`${productId}|${text}`);
    const own = (group === undefined ? [] : (GROUP_POOLS[group]?.[tier] ?? [])).filter(isFree);
    const generic = GENERIC_POOL[tier].filter(isFree);
    const pool = own.length > 0 && (generic.length === 0 || random.chance(0.7)) ? own : generic;
    if (pool.length === 0) return null;
    // Unused lines first, so repeats only appear once the pool runs dry.
    const fresh = pool.filter((text) => !uses.has(text));
    const text = random.pick(fresh.length > 0 ? fresh : pool);
    uses.set(text, (uses.get(text) ?? 0) + 1);
    usedOnProduct.add(`${productId}|${text}`);
    return text;
  };

  for (const { order, packages } of orders) {
    const completedAt = order.completedAt;
    if (order.status !== 'COMPLETED' || completedAt === null) continue;
    const reviewer = order.deliveryAddressSnapshot.recipientName;
    for (const item of packages.flatMap((pack) => pack.items)) {
      const pair = `${order.buyerId}|${item.productId}`;
      if (reviewedPairs.has(pair) || !random.chance(config.reviewRate)) continue;
      const createdAt = later(completedAt, random.between(0.05, 12) * MS_PER_DAY);
      if (createdAt > config.asOf) continue;
      const drawn = random.weighted([
        [5, 58],
        [4, 27],
        [3, 10],
        [2, 3],
        [1, 2],
      ]);
      const poor = poorReviews.get(item.productId) ?? 0;
      const rating = drawn <= 2 && poor >= MAX_POOR_REVIEWS_PER_PRODUCT ? 4 : drawn;
      const tier: ReviewTier =
        rating === 5
          ? 'good'
          : rating >= 4
            ? random.chance(0.45)
              ? 'good'
              : 'mixed'
            : rating === 3
              ? 'mixed'
              : 'bad';
      const content = pickText(item.productId, tier);
      if (content === null) continue;
      reviewedPairs.add(pair);
      if (rating <= 2) poorReviews.set(item.productId, poor + 1);

      const repliedAt = later(createdAt, random.between(3, 60) * HOUR);
      const hasReply = random.chance(rating <= 3 ? 0.85 : 0.33) && repliedAt <= config.asOf;
      const reply = hasReply
        ? random.pick(VENDOR_REPLIES[tier]).replace('{name}', shortName(reviewer))
        : null;
      reviews.push({
        id: id(`review:${pair}`),
        productId: item.productId,
        variantId: item.variantId,
        userId: order.buyerId,
        reviewerName: reviewer,
        rating,
        content,
        isVerifiedPurchase: true,
        helpfulCount: random.weighted([
          [0, 6],
          [1, 2],
          [2, 1],
          [4, 0.5],
        ]),
        vendorReply: reply,
        vendorReplyAt: hasReply ? repliedAt : null,
        createdAt,
        updatedAt: hasReply ? repliedAt : createdAt,
      });
    }
  }
  return reviews;
}

/** "Trần Ngọc Lan" is addressed as "Lan". */
function shortName(fullName: string): string {
  return fullName.split(' ').at(-1) ?? fullName;
}
