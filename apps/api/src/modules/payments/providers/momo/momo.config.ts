export interface MomoProviderConfig {
  partnerCode: string;
  accessKey: string;
  secretKey: string;
  apiEndpoint: string;
  partnerName: string;
  storeId: string;
  hasMerchantCredentials: boolean;
}

function nonEmptyEnv(key: string, fallback: string): string {
  const raw = process.env[key]?.trim();
  return raw !== undefined && raw.length > 0 ? raw : fallback;
}

/**
 * Loads MoMo credentials and endpoints.
 * Defaults to the official sandbox values if variables are absent.
 */
export function loadMomoConfig(): MomoProviderConfig {
  const partnerCode = nonEmptyEnv('MOMO_PARTNER_CODE', 'MOMOBKUN20180529');
  const accessKey = nonEmptyEnv('MOMO_ACCESS_KEY', 'klm05TvNBzhg7h7j');
  const secretKey = nonEmptyEnv('MOMO_SECRET_KEY', 'at67qH6mk8w5Y1nAyMoYKMWACiEi2bsa');
  const apiEndpoint = nonEmptyEnv('MOMO_API_ENDPOINT', 'https://test-payment.momo.vn');
  const partnerName = nonEmptyEnv('MOMO_PARTNER_NAME', 'OCOPify');
  const storeId = nonEmptyEnv('MOMO_STORE_ID', 'OCOPifyStore');

  return {
    partnerCode,
    accessKey,
    secretKey,
    apiEndpoint,
    partnerName,
    storeId,
    hasMerchantCredentials: Boolean(process.env['MOMO_SECRET_KEY']?.trim()),
  };
}
