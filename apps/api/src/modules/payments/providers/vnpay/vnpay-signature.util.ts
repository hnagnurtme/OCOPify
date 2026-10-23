import { createHmac, timingSafeEqual } from 'node:crypto';

/**
 * Safely converts an unknown value to a trimmed string.
 */
function readString(val: unknown, fallback = ''): string {
  if (typeof val === 'string') {
    return val.trim();
  }
  if (typeof val === 'number' || typeof val === 'boolean') {
    return String(val);
  }
  return fallback;
}

/**
 * Format a Date object into GMT+7 yyyyMMddHHmmss string for VNPay.
 */
export function formatVnpayDateGmt7(date: Date): string {
  const gmt7Date = new Date(date.getTime() + 7 * 60 * 60 * 1000);
  const yyyy = String(gmt7Date.getUTCFullYear());
  const MM = String(gmt7Date.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(gmt7Date.getUTCDate()).padStart(2, '0');
  const HH = String(gmt7Date.getUTCHours()).padStart(2, '0');
  const mm = String(gmt7Date.getUTCMinutes()).padStart(2, '0');
  const ss = String(gmt7Date.getUTCSeconds()).padStart(2, '0');
  return `${yyyy}${MM}${dd}${HH}${mm}${ss}`;
}

/**
 * Parse a GMT+7 yyyyMMddHHmmss string from VNPay (e.g. vnp_PayDate) into a Date object.
 */
export function parseVnpayDateGmt7(raw: string | undefined): Date {
  if (!raw || raw.length < 14) {
    return new Date();
  }
  const year = parseInt(raw.slice(0, 4), 10);
  const month = parseInt(raw.slice(4, 6), 10);
  const day = parseInt(raw.slice(6, 8), 10);
  const hour = parseInt(raw.slice(8, 10), 10);
  const minute = parseInt(raw.slice(10, 12), 10);
  const second = parseInt(raw.slice(12, 14), 10);

  // In GMT+7, UTC hour is (hour - 7)
  return new Date(Date.UTC(year, month - 1, day, hour - 7, minute, second));
}

/**
 * Normalizes IPv6 loopback (::1, ::ffff:127.0.0.1) or invalid IPs to valid IPv4 '127.0.0.1'.
 */
export function normalizeIpv4Address(ip: string | undefined): string {
  if (!ip) {
    return '127.0.0.1';
  }
  const trimmed = ip.trim();
  if (trimmed === '::1' || trimmed === 'localhost') {
    return '127.0.0.1';
  }
  if (trimmed.startsWith('::ffff:')) {
    return trimmed.replace('::ffff:', '');
  }
  if (/^\d{1,3}\.\d{1,3}\.\d{1,3}\.\d{1,3}$/.test(trimmed)) {
    return trimmed;
  }
  return '127.0.0.1';
}

/**
 * Encodes a query param according to RFC 1738 (spaces as '+' instead of '%20').
 */
export function encodeVnpayParam(val: string): string {
  return encodeURIComponent(val).replace(/%20/g, '+');
}

/**
 * Sorts object properties alphabetically (ASCII order) and encodes values for VNPay hash string.
 * Omits vnp_SecureHash and vnp_SecureHashType.
 */
export function buildVnpaySignData(params: Record<string, unknown>): {
  signData: string;
  sortedParams: Record<string, string>;
} {
  const sortedKeys = Object.keys(params)
    .filter((key) => {
      if (key === 'vnp_SecureHash' || key === 'vnp_SecureHashType') {
        return false;
      }
      const val = params[key];
      return val !== undefined && val !== null && readString(val).length > 0;
    })
    .sort();

  const sortedParams: Record<string, string> = {};
  const queryParts: string[] = [];

  for (const key of sortedKeys) {
    const val = readString(params[key]);
    sortedParams[key] = val;
    queryParts.push(`${encodeVnpayParam(key)}=${encodeVnpayParam(val)}`);
  }

  return {
    signData: queryParts.join('&'),
    sortedParams,
  };
}

/**
 * Calculates HMAC-SHA512 checksum using the provided hash secret.
 */
export function createVnpaySignature(signData: string, hashSecret: string): string {
  return createHmac('sha512', hashSecret).update(Buffer.from(signData, 'utf-8')).digest('hex');
}

/**
 * Builds the full VNPay payment redirect URL with signed query parameters.
 */
export function buildVnpayPaymentUrl(
  baseUrl: string,
  params: Record<string, unknown>,
  hashSecret: string,
): string {
  const { signData } = buildVnpaySignData(params);
  const secureHash = createVnpaySignature(signData, hashSecret);
  const separator = baseUrl.includes('?') ? '&' : '?';
  return `${baseUrl}${separator}${signData}&vnp_SecureHash=${secureHash}`;
}

/**
 * Verifies the incoming VNPay signature from return URL or IPN query/body.
 * Uses constant-time comparison (crypto.timingSafeEqual) against timing attacks.
 */
export function verifyVnpaySignature(
  rawParams: Record<string, unknown>,
  hashSecret: string,
): boolean {
  // Extract vnp_SecureHash (case-insensitive search)
  let receivedHash: string | undefined;
  const filteredParams: Record<string, unknown> = {};

  for (const [key, value] of Object.entries(rawParams)) {
    if (key.toLowerCase() === 'vnp_securehash') {
      receivedHash = typeof value === 'string' ? value.trim() : undefined;
    } else if (key.toLowerCase() === 'vnp_securehashtype') {
      // skip
    } else if (key.startsWith('vnp_')) {
      filteredParams[key] = value;
    }
  }

  if (!receivedHash || receivedHash.length === 0) {
    return false;
  }

  const { signData } = buildVnpaySignData(filteredParams);
  const expectedHash = createVnpaySignature(signData, hashSecret);

  const receivedBuf = Buffer.from(receivedHash.toLowerCase(), 'utf-8');
  const expectedBuf = Buffer.from(expectedHash.toLowerCase(), 'utf-8');

  if (receivedBuf.length !== expectedBuf.length) {
    return false;
  }

  return timingSafeEqual(receivedBuf, expectedBuf);
}
