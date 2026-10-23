import { createHmac, timingSafeEqual } from 'node:crypto';

/**
 * Format a Date object into GMT+7 yyMMdd string for ZaloPay app_trans_id prefix.
 */
export function formatZalopayDateGmt7(date: Date): string {
  const gmt7Date = new Date(date.getTime() + 7 * 60 * 60 * 1000);
  const yy = String(gmt7Date.getUTCFullYear()).slice(-2);
  const MM = String(gmt7Date.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(gmt7Date.getUTCDate()).padStart(2, '0');
  return `${yy}${MM}${dd}`;
}

/**
 * Builds ZaloPay app_trans_id formatted as yymmdd_xxxx (e.g. 261022_10001).
 * Length must be <= 40 characters.
 */
export function buildZalopayAppTransId(date: Date, numericPaymentCode: number): string {
  const yymmdd = formatZalopayDateGmt7(date);
  return `${yymmdd}_${String(numericPaymentCode)}`;
}

/**
 * Parses numericPaymentCode from ZaloPay app_trans_id (yymmdd_xxxx).
 */
export function parseZalopayAppTransId(appTransId: string): number {
  const parts = appTransId.trim().split('_');
  if (parts.length >= 2) {
    const code = Number(parts[parts.length - 1]);
    if (Number.isFinite(code) && code > 0) {
      return code;
    }
  }
  const fallback = Number(appTransId);
  return Number.isFinite(fallback) ? fallback : 0;
}

/**
 * Computes MAC for ZaloPay create order API (POST /v2/create) using key1.
 * signData = app_id|app_trans_id|app_user|amount|app_time|embed_data|item
 */
export function createZalopayOrderMac(
  params: {
    appId: number;
    appTransId: string;
    appUser: string;
    amount: number;
    appTime: number;
    embedData: string;
    item: string;
  },
  key1: string,
): string {
  const signData = `${String(params.appId)}|${params.appTransId}|${params.appUser}|${String(params.amount)}|${String(params.appTime)}|${params.embedData}|${params.item}`;
  return createHmac('sha256', key1).update(Buffer.from(signData, 'utf-8')).digest('hex');
}

/**
 * Verifies ZaloPay Webhook Callback MAC using key2.
 * expectedMac = HMAC-SHA256(dataString, key2)
 */
export function verifyZalopayWebhookMac(
  dataString: string,
  receivedMac: string,
  key2: string,
): boolean {
  if (!receivedMac || receivedMac.length === 0 || !dataString) {
    return false;
  }
  const expectedMac = createHmac('sha256', key2)
    .update(Buffer.from(dataString, 'utf-8'))
    .digest('hex');

  const receivedBuf = Buffer.from(receivedMac.toLowerCase(), 'utf-8');
  const expectedBuf = Buffer.from(expectedMac.toLowerCase(), 'utf-8');

  if (receivedBuf.length !== expectedBuf.length) {
    return false;
  }

  return timingSafeEqual(receivedBuf, expectedBuf);
}

/**
 * Computes MAC for ZaloPay query transaction API (POST /v2/query) using key1.
 * signData = app_id|app_trans_id|key1
 */
export function createZalopayQueryMac(appId: number, appTransId: string, key1: string): string {
  const signData = `${String(appId)}|${appTransId}|${key1}`;
  return createHmac('sha256', key1).update(Buffer.from(signData, 'utf-8')).digest('hex');
}

/**
 * Verifies ZaloPay Return URL Checksum when user is redirected back to web.
 * checksumData = appid|apptransid|pmcid|bankcode|amount|discountamount|status
 */
export function verifyZalopayRedirectChecksum(
  params: Record<string, string | undefined>,
  key2: string,
): boolean {
  const receivedChecksum = params['checksum'] ?? params['checkSum'];
  if (!receivedChecksum) {
    return false;
  }
  const appid = params['appid'] ?? params['app_id'] ?? '';
  const apptransid = params['apptransid'] ?? params['app_trans_id'] ?? '';
  const pmcid = params['pmcid'] ?? '';
  const bankcode = params['bankcode'] ?? '';
  const amount = params['amount'] ?? '';
  const discountamount = params['discountamount'] ?? '';
  const status = params['status'] ?? '';

  const signData = `${appid}|${apptransid}|${pmcid}|${bankcode}|${amount}|${discountamount}|${status}`;
  const expectedChecksum = createHmac('sha256', key2)
    .update(Buffer.from(signData, 'utf-8'))
    .digest('hex');

  const receivedBuf = Buffer.from(receivedChecksum.toLowerCase(), 'utf-8');
  const expectedBuf = Buffer.from(expectedChecksum.toLowerCase(), 'utf-8');

  if (receivedBuf.length !== expectedBuf.length) {
    return false;
  }

  return timingSafeEqual(receivedBuf, expectedBuf);
}
