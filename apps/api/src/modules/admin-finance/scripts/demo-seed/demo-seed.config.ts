/** Address of every demo buyer. `.invalid` never resolves (RFC 2606), so no mail can leave. */
export const DEMO_EMAIL_DOMAIN = 'ocopify.invalid';
export const DEMO_SEED_AUDIT_ACTION = 'DEMO_SEED_APPLIED';
export const DEMO_NOTE = 'Dữ liệu mô phỏng (plan/17)';

export interface DemoSeedConfig {
  /** Names the batch; also the random seed of its orders and reviews. */
  batch: string;
  /** Nothing is dated after this moment. */
  asOf: Date;
  /** All batches share these buyers. */
  buyerCount: number;
  /** Orders per calendar month (`YYYY-MM`, Asia/Ho_Chi_Minh). The month of `asOf` is cut pro rata. */
  ordersPerMonth: Readonly<Record<string, number>>;
  cancelRate: number;
  /** Share of delivered packages the buyer confirms. */
  confirmRate: number;
  /** Share of (buyer, product) pairs in completed orders that get a review. */
  reviewRate: number;
}

/** The shops are real producers: chance must not pile poor ratings on one product. */
export const MAX_POOR_REVIEWS_PER_PRODUCT = 1;

export const DEFAULT_DEMO_BATCH = 'demo-2026-12';

export function defaultDemoSeedConfig(asOf: Date, batch = DEFAULT_DEMO_BATCH): DemoSeedConfig {
  return {
    batch,
    asOf,
    buyerCount: 60,
    ordersPerMonth: {
      '2026-08': 45,
      '2026-09': 60,
      '2026-10': 80,
      '2026-11': 100,
      '2026-12': 135,
    },
    cancelRate: 0.1,
    confirmRate: 0.94,
    reviewRate: 0.52,
  };
}

export function demoEmail(index: number): string {
  return `demo+${String(index).padStart(3, '0')}@${DEMO_EMAIL_DOMAIN}`;
}
