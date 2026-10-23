export interface ZalopayProviderConfig {
  appId: number;
  key1: string;
  key2: string;
  apiUrl: string;
  hasMerchantCredentials: boolean;
}

function nonEmptyEnv(key: string, fallback: string): string {
  const raw = process.env[key]?.trim();
  return raw !== undefined && raw.length > 0 ? raw : fallback;
}

/**
 * Loads ZaloPay credentials and endpoints.
 * Defaults to the official sandbox values if variables are absent.
 */
export function loadZalopayConfig(): ZalopayProviderConfig {
  const rawAppId = nonEmptyEnv('ZALOPAY_APP_ID', '2554');
  const rawKey1 = nonEmptyEnv('ZALOPAY_KEY1', 'sdngKKJmqEMzvh5QQcdD2A9XBSKUNaYn');
  const rawKey2 = nonEmptyEnv('ZALOPAY_KEY2', 'trMrHtvjo6myautxDUiAcYsVtaeQ8nhf');
  const apiUrl = nonEmptyEnv('ZALOPAY_API_URL', 'https://sb-openapi.zalopay.vn');

  const appId = Number(rawAppId);

  return {
    appId: Number.isFinite(appId) && appId > 0 ? appId : 2554,
    key1: rawKey1,
    key2: rawKey2,
    apiUrl,
    hasMerchantCredentials: rawKey1.length > 0 && rawKey2.length > 0,
  };
}
