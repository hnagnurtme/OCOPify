import { createHmac, timingSafeEqual } from 'node:crypto';

export function createPayosPaymentRequestSignature(
  params: {
    amount: number;
    cancelUrl: string;
    description: string;
    orderCode: number;
    returnUrl: string;
  },
  checksumKey: string,
): string {
  const canonical = [
    `amount=${String(params.amount)}`,
    `cancelUrl=${params.cancelUrl}`,
    `description=${params.description}`,
    `orderCode=${String(params.orderCode)}`,
    `returnUrl=${params.returnUrl}`,
  ].join('&');

  return createHmac('sha256', checksumKey).update(canonical, 'utf8').digest('hex');
}

export function createPayosWebhookDataSignature(
  data: Record<string, unknown>,
  checksumKey: string,
): string {
  const sortedKeys = Object.keys(data).sort();
  const pairs: string[] = [];

  for (const key of sortedKeys) {
    const rawVal = data[key];
    if (rawVal === undefined) {
      continue;
    }
    if (rawVal === null || rawVal === 'null' || rawVal === 'NULL') {
      pairs.push(`${key}=`);
    } else if (typeof rawVal === 'object') {
      pairs.push(`${key}=${JSON.stringify(rawVal)}`);
    } else if (
      typeof rawVal === 'string' ||
      typeof rawVal === 'number' ||
      typeof rawVal === 'boolean'
    ) {
      pairs.push(`${key}=${String(rawVal)}`);
    }
  }

  const canonical = pairs.join('&');
  return createHmac('sha256', checksumKey).update(canonical, 'utf8').digest('hex');
}

export function verifyPayosWebhookSignature(
  data: Record<string, unknown>,
  signatureHex: string,
  checksumKey: string,
): boolean {
  if (signatureHex.length !== 64) {
    return false;
  }
  const expectedHex = createPayosWebhookDataSignature(data, checksumKey);
  try {
    return timingSafeEqual(Buffer.from(expectedHex, 'hex'), Buffer.from(signatureHex, 'hex'));
  } catch {
    return false;
  }
}

function computeCrc16Ccitt(payload: string): string {
  let crc = 0xffff;
  for (let i = 0; i < payload.length; i++) {
    crc ^= payload.charCodeAt(i) << 8;
    for (let j = 0; j < 8; j++) {
      if ((crc & 0x8000) !== 0) {
        crc = ((crc << 1) ^ 0x1021) & 0xffff;
      } else {
        crc = (crc << 1) & 0xffff;
      }
    }
  }
  return crc.toString(16).toUpperCase().padStart(4, '0');
}

function tlv(id: string, value: string): string {
  const len = value.length.toString().padStart(2, '0');
  return `${id}${len}${value}`;
}

export function buildVietQrEmvPayload(params: {
  bankBin: string;
  accountNumber: string;
  amountMinor: number;
  transferContent: string;
}): string {
  const beneficiaryInfo = tlv('00', params.bankBin) + tlv('01', params.accountNumber);
  const napasConsumerAccount =
    tlv('00', 'A000000727') + tlv('01', beneficiaryInfo) + tlv('02', 'QRIBFTTA');

  const additionalData = tlv('08', params.transferContent);

  const bodyWithoutCrc =
    tlv('00', '01') +
    tlv('01', '12') +
    tlv('38', napasConsumerAccount) +
    tlv('53', '704') +
    tlv('54', String(params.amountMinor)) +
    tlv('58', 'VN') +
    tlv('62', additionalData) +
    '6304';

  const crcHex = computeCrc16Ccitt(bodyWithoutCrc);
  return `${bodyWithoutCrc}${crcHex}`;
}
