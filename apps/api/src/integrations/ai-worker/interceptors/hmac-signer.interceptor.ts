import * as crypto from 'node:crypto';

const sha256Hex = (input: string): string =>
  crypto.createHash('sha256').update(input, 'utf8').digest('hex');

/**
 * Sorts query parameters by key and URL-encodes them so both NestJS and FastAPI
 * generate the exact same canonical string byte-for-byte.
 */
export function canonicalQuery(params: unknown): string {
  if (!params || typeof params !== 'object') return '';
  return Object.entries(params as Record<string, unknown>)
    .filter(([, v]) => v !== undefined && v !== null)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(String(v))}`)
    .join('&');
}

export interface SignedRequest {
  headers: Record<string, string>;
  bodyString: string;
}

export function signHmacRequest(
  method: string,
  urlStr: string,
  data: unknown,
  secretKey: string,
): SignedRequest {
  const bodyString =
    data === undefined || data === null
      ? ''
      : typeof data === 'string'
        ? data
        : JSON.stringify(data, (_, v: unknown) => (typeof v === 'bigint' ? Number(v) : v));

  const timestamp = Math.floor(Date.now() / 1000).toString();
  const nonce = crypto.randomUUID();
  const parsedUrl = new URL(urlStr);
  const path = parsedUrl.pathname;
  const query = canonicalQuery(Object.fromEntries(parsedUrl.searchParams.entries()));

  const canonical = [
    method.toUpperCase(),
    path,
    query,
    timestamp,
    nonce,
    sha256Hex(bodyString),
  ].join('\n');

  const signature = crypto.createHmac('sha256', secretKey).update(canonical, 'utf8').digest('hex');

  return {
    bodyString,
    headers: {
      'Content-Type': 'application/json',
      'X-Timestamp': timestamp,
      'X-Nonce': nonce,
      'X-Signature': signature,
    },
  };
}
