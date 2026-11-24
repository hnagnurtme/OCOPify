/**
 * Who bears a refund (spec 7.1, DR-0057 C1): the shop bears the whole amount,
 * and the platform hands back the commission it would have earned on the
 * refunded part. So of `amount`, the platform's share is the commission rate
 * applied to it, and the shop's share is the rest.
 */
export interface RefundShare {
  vendorBorneMinor: number;
  platformBorneMinor: number;
}

export function refundShare(amountMinor: number, commissionRateBps: number): RefundShare {
  const platformBorneMinor = Math.floor((amountMinor * commissionRateBps) / 10_000);
  return { vendorBorneMinor: amountMinor - platformBorneMinor, platformBorneMinor };
}
