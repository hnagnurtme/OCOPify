export interface VnpayProviderConfig {
  tmnCode: string;
  hashSecret: string;
  paymentUrl: string;
  apiUrl: string;
  hasMerchantCredentials: boolean;
}

function nonEmptyEnv(key: string, fallback: string): string {
  const raw = process.env[key]?.trim();
  return raw !== undefined && raw.length > 0 ? raw : fallback;
}

/**
 * Loads VNPay credentials and endpoints.
 * Defaults to the official sandbox values if variables are absent.
 */
export function loadVnpayConfig(): VnpayProviderConfig {
  const rawTmnCode = nonEmptyEnv('VNPAY_TMN_CODE', '');
  const rawHashSecret = nonEmptyEnv('VNPAY_HASH_SECRET', '');

  return {
    tmnCode: rawTmnCode.length > 0 ? rawTmnCode : 'CGXZLS0Z',
    hashSecret: rawHashSecret.length > 0 ? rawHashSecret : 'XNBCJFAKAZQSGTARRLGCHVZWCIOIGSHN',
    paymentUrl: nonEmptyEnv(
      'VNPAY_PAYMENT_URL',
      nonEmptyEnv('VNPAY_URL', 'https://sandbox.vnpayment.vn/paymentv2/vpcpay.html'),
    ),
    apiUrl: nonEmptyEnv(
      'VNPAY_API_URL',
      'https://sandbox.vnpayment.vn/merchant_webapi/api/transaction',
    ),
    hasMerchantCredentials: rawTmnCode.length > 0 && rawHashSecret.length > 0,
  };
}
