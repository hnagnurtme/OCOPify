export interface PayosProviderConfig {
  clientId: string;
  apiKey: string;
  checksumKey: string;
  apiBaseUrl: string;
  bankBin: string;
  bankName: string;
  accountNumber: string;
  accountHolderName: string;
  hasMerchantCredentials: boolean;
}

const NAPAS_BIN_TO_BANK_NAME: Readonly<Record<string, string>> = {
  '970422': 'MBBank (Ngân hàng Quân Đội)',
  '970436': 'Vietcombank',
  '970415': 'VietinBank',
  '970418': 'BIDV',
  '970405': 'Agribank',
  '970407': 'Techcombank',
  '970432': 'VPBank',
  '970416': 'ACB',
  '970423': 'TPBank',
  '970448': 'OCB',
  '970437': 'HDBank',
  '970441': 'VIB',
  '970443': 'SHB',
  '970403': 'Sacombank',
  '970426': 'MSB',
  '970454': 'VietCapitalBank (BVBank)',
  '970438': 'BaoVietBank',
};

function nonEmptyEnv(key: string, fallback: string): string {
  const raw = process.env[key]?.trim();
  return raw !== undefined && raw.length > 0 ? raw : fallback;
}

export function resolveBankNameByBin(bin: string, fallbackName: string): string {
  return NAPAS_BIN_TO_BANK_NAME[bin.trim()] ?? fallbackName;
}

export function loadPayosConfig(): PayosProviderConfig {
  const clientId = nonEmptyEnv('PAYOS_CLIENT_ID', '');
  const apiKey = nonEmptyEnv('PAYOS_API_KEY', '');
  const rawChecksum = nonEmptyEnv('PAYOS_CHECKSUM_KEY', '');
  const checksumKey =
    rawChecksum.length > 0 ? rawChecksum : 'ocopify_payos_webhook_checksum_key_v2';

  const bankBin = nonEmptyEnv('PAYOS_BANK_BIN', '970422');
  const defaultBankName = nonEmptyEnv('PAYOS_BANK_NAME', resolveBankNameByBin(bankBin, 'MBBank'));

  return {
    clientId,
    apiKey,
    checksumKey,
    apiBaseUrl: nonEmptyEnv('PAYOS_API_BASE_URL', 'https://api-merchant.payos.vn'),
    bankBin,
    bankName: defaultBankName,
    accountNumber: nonEmptyEnv('PAYOS_ACCOUNT_NUMBER', '1234567890'),
    accountHolderName: nonEmptyEnv('PAYOS_ACCOUNT_HOLDER_NAME', 'CONG TY OCOPIFY'),
    hasMerchantCredentials:
      clientId.length > 0 &&
      apiKey.length > 0 &&
      rawChecksum.length > 0 &&
      process.env['NODE_ENV'] !== 'test',
  };
}
