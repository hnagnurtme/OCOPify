const CCCD_REGEX = /\b\d{9}\b|\b\d{12}\b/g;
const TAX_ID_REGEX = /\b\d{10}(-\d{3})?\b/g;
const VN_PHONE_REGEX = /(?:\+84|0)(?:3[2-9]|5[6|8|9]|7[0|6-9]|8[1-9]|9[0-9])\d{7}\b/g;
const EMAIL_REGEX = /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g;

const NUMERIC_KEYS = new Set([
  'net_revenue',
  'today_net_revenue',
  'yesterday_net_revenue',
  'day_before_yesterday_net_revenue',
  'seven_days_net_revenue',
  'this_month_net_revenue',
  'last_month_net_revenue',
  'today_orders_count',
  'yesterday_orders_count',
  'day_before_yesterday_orders_count',
  'orders_count',
  'cancellation_rate_pct',
  'today_gmv',
  'yesterday_gmv',
  'day_before_yesterday_gmv',
  'seven_days_gmv',
  'this_month_gmv',
  'last_month_gmv',
  'escrow_holding_total',
  'escrow_holding_amount',
  'unit_price_minor',
  'line_total_minor',
  'price_minor',
  'min_price_minor',
  'max_price_minor',
  'quantity',
  'stock',
  'sold_count',
  'orders',
  'total_minor',
  'totalMinor',
  'net_earning',
  'shipping_fee_minor',
  'grand_total_minor',
]);

function isFinancialNumericKey(key: string): boolean {
  if (NUMERIC_KEYS.has(key)) return true;
  return (
    key.endsWith('_revenue') ||
    key.endsWith('_minor') ||
    key.endsWith('_count') ||
    key.endsWith('_amount') ||
    key.endsWith('_earning') ||
    key.endsWith('_price') ||
    key.endsWith('_total') ||
    key.endsWith('_gmv')
  );
}

/**
 * Sanitizes a string by replacing potential PII tokens with redacted placeholders.
 */
export function sanitizePiiString(text: string): string {
  if (!text) return text;
  return text
    .replace(EMAIL_REGEX, '[REDACTED_EMAIL]')
    .replace(VN_PHONE_REGEX, '[REDACTED_PHONE]')
    .replace(TAX_ID_REGEX, '[REDACTED_TAX_ID]')
    .replace(CCCD_REGEX, '[REDACTED_CCCD]');
}

/**
 * Recursively traverses and sanitizes any string fields within an object or array.
 */
export function sanitizePiiPayload<T>(payload: T): T {
  if (payload === null || payload === undefined) {
    return payload;
  }

  if (typeof payload === 'number' || typeof payload === 'boolean') {
    return payload;
  }

  if (typeof payload === 'string') {
    return sanitizePiiString(payload) as unknown as T;
  }

  if (typeof payload === 'bigint') {
    return Number(payload) as unknown as T;
  }

  if (Array.isArray(payload)) {
    return payload.map((item: unknown) => sanitizePiiPayload(item)) as unknown as T;
  }

  if (typeof payload === 'object') {
    const rawObj = payload as Record<string, unknown>;
    const result: Record<string, unknown> = {};
    for (const [key, value] of Object.entries(rawObj)) {
      if (
        key === 'password' ||
        key === 'passwordHash' ||
        key === 'token' ||
        key === 'secret' ||
        key === 'legalRepCccd'
      ) {
        result[key] = '[REDACTED_SENSITIVE]';
      } else if (isFinancialNumericKey(key)) {
        if (typeof value === 'bigint') {
          result[key] = Number(value);
        } else if (typeof value === 'string' && /^\d+$/.test(value)) {
          result[key] = Number(value);
        } else {
          result[key] = value;
        }
      } else {
        result[key] = sanitizePiiPayload(value);
      }
    }
    return result as unknown as T;
  }

  return payload;
}
