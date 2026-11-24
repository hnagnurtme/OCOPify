/**
 * DR-0057 A7: a buyer ruled at fault for two refused parcels within a rolling
 * twelve months loses cash on delivery until the older one leaves the window.
 * The platform bears the round trip of a refused COD parcel (A6), so this is
 * the only brake on repeat refusals.
 */
export const COD_REFUSAL_LIMIT = 2;
export const COD_REFUSAL_WINDOW_MONTHS = 12;

export const COD_BLOCKED_REASON =
  'Tài khoản đã từ chối nhận hàng COD 2 lần trong 12 tháng gần nhất nên tạm thời không dùng được thanh toán khi nhận hàng. Vui lòng chọn thanh toán trực tuyến.';

/** Start of the rolling window, in calendar months back from `now` (UTC). */
export function codRefusalWindowStart(now: Date): Date {
  const start = new Date(now);
  start.setUTCMonth(start.getUTCMonth() - COD_REFUSAL_WINDOW_MONTHS);
  return start;
}

/** The reason COD is closed for this buyer, or `null` when it is open. */
export function codBlockReason(customerFaultRefusals: number): string | null {
  return customerFaultRefusals >= COD_REFUSAL_LIMIT ? COD_BLOCKED_REASON : null;
}
