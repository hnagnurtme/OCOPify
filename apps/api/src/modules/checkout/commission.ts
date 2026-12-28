/**
 * Platform commission by product category (spec 6.3: 3–5%, per line, on the
 * value after the shop's voucher). DR-0066.
 *
 * Keyed by category slug. A category without a rate uses its parent's, then
 * the default. Changing a rate affects new orders only: the amount and the
 * effective rate are stored on `sub_orders` when the order is placed.
 */
export const DEFAULT_COMMISSION_BPS = 400;

export const CATEGORY_COMMISSION_BPS: Readonly<Record<string, number>> = {
  // Food: thin margins, 3%.
  'thuc-pham': 300,
  'trai-cay-say': 300,
  'dac-san-da-nang': 300,
  'dac-san-vung-mien': 300,

  // Drinks, tea and herbs: 4%.
  'do-uong': 400,
  'thao-duoc-va-tra': 400,
  'tra-tui-loc': 400,
  'thuc-uong-tu-mat-ong': 400,
  'nuoc-yen-sao': 400,
  'dong-trung-kho': 400,

  // Crafts, textiles, tourism, gift sets and spirits: 5%.
  'thu-cong-my-nghe': 500,
  'vai-va-may-mac': 500,
  'du-lich-cong-dong': 500,
  'set-qua-ocop': 500,
  'set-qua-suc-khoe': 500,
  'set-qua-ruou': 500,
  'dong-trung-de': 500,
};

export function commissionBpsFor(slug: string | null, parentSlug: string | null): number {
  return (
    (slug === null ? undefined : CATEGORY_COMMISSION_BPS[slug]) ??
    (parentSlug === null ? undefined : CATEGORY_COMMISSION_BPS[parentSlug]) ??
    DEFAULT_COMMISSION_BPS
  );
}

export interface CommissionLine {
  lineTotalMinor: number;
  rateBps: number;
}

/**
 * Commission of one package. The shop's voucher is spread over the lines in
 * proportion to their value, with cumulative rounding so that the shares add
 * up to `valueAfterVoucherMinor`.
 *
 * `rateBps` is the effective rate of the package, rounded down: a refund share
 * computed from it can never exceed the commission that was charged.
 */
export function packageCommission(
  lines: readonly CommissionLine[],
  valueAfterVoucherMinor: number,
): { amountMinor: number; rateBps: number } {
  const subtotal = lines.reduce((sum, line) => sum + line.lineTotalMinor, 0);
  if (subtotal <= 0 || valueAfterVoucherMinor <= 0) return { amountMinor: 0, rateBps: 0 };

  let seenMinor = 0;
  let allocatedMinor = 0;
  let amountMinor = 0;
  for (const line of lines) {
    seenMinor += line.lineTotalMinor;
    const allocatedUpToHere = Math.floor((valueAfterVoucherMinor * seenMinor) / subtotal);
    amountMinor += Math.floor(((allocatedUpToHere - allocatedMinor) * line.rateBps) / 10_000);
    allocatedMinor = allocatedUpToHere;
  }

  const rates = new Set(lines.map((line) => line.rateBps));
  const [onlyRate] = rates;
  return {
    amountMinor,
    rateBps:
      rates.size === 1 && onlyRate !== undefined
        ? onlyRate
        : Math.floor((amountMinor * 10_000) / valueAfterVoucherMinor),
  };
}
