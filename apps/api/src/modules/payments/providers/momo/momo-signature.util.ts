import * as crypto from 'node:crypto';

import type { MomoIpnWebhookPayload } from '@/integrations/momo/momo.interfaces.js';

/**
 * Builds the canonical raw signature string for MoMo /v2/gateway/api/create.
 * Parameters must be sorted alphabetically:
 * accessKey -> amount -> extraData -> ipnUrl -> orderId -> orderInfo -> partnerCode -> redirectUrl -> requestId -> requestType
 */
export function buildCreatePaymentRawData(params: {
  accessKey: string;
  amount: number | string;
  extraData?: string;
  ipnUrl: string;
  orderId: string;
  orderInfo: string;
  partnerCode: string;
  redirectUrl: string;
  requestId: string;
  requestType: string;
}): string {
  const extraData = params.extraData ?? '';
  return (
    `accessKey=${params.accessKey}` +
    `&amount=${String(params.amount)}` +
    `&extraData=${extraData}` +
    `&ipnUrl=${params.ipnUrl}` +
    `&orderId=${params.orderId}` +
    `&orderInfo=${params.orderInfo}` +
    `&partnerCode=${params.partnerCode}` +
    `&redirectUrl=${params.redirectUrl}` +
    `&requestId=${params.requestId}` +
    `&requestType=${params.requestType}`
  );
}

/**
 * Builds the canonical raw signature string for MoMo IPN Webhook verification.
 * 13 fields in strict alphabetical order:
 * accessKey -> amount -> extraData -> message -> orderId -> orderInfo -> orderType -> partnerCode -> payType -> requestId -> responseTime -> resultCode -> transId
 */
export function buildIpnRawData(
  payload: Omit<MomoIpnWebhookPayload, 'signature'> & { accessKey: string },
): string {
  const extraData = payload.extraData;
  return (
    `accessKey=${payload.accessKey}` +
    `&amount=${String(payload.amount)}` +
    `&extraData=${extraData}` +
    `&message=${payload.message}` +
    `&orderId=${payload.orderId}` +
    `&orderInfo=${payload.orderInfo}` +
    `&orderType=${payload.orderType}` +
    `&partnerCode=${payload.partnerCode}` +
    `&payType=${payload.payType}` +
    `&requestId=${payload.requestId}` +
    `&responseTime=${String(payload.responseTime)}` +
    `&resultCode=${String(payload.resultCode)}` +
    `&transId=${String(payload.transId)}`
  );
}

/**
 * Builds the canonical raw signature string for MoMo /v2/gateway/api/query.
 * 4 fields in alphabetical order:
 * accessKey -> orderId -> partnerCode -> requestId
 */
export function buildQueryRawData(params: {
  accessKey: string;
  orderId: string;
  partnerCode: string;
  requestId: string;
}): string {
  return (
    `accessKey=${params.accessKey}` +
    `&orderId=${params.orderId}` +
    `&partnerCode=${params.partnerCode}` +
    `&requestId=${params.requestId}`
  );
}

/**
 * Builds the canonical raw signature string for MoMo /v2/gateway/api/refund.
 * 7 fields in alphabetical order:
 * accessKey -> amount -> description -> orderId -> partnerCode -> requestId -> transId
 */
export function buildRefundRawData(params: {
  accessKey: string;
  amount: number | string;
  description: string;
  orderId: string;
  partnerCode: string;
  requestId: string;
  transId: number | string;
}): string {
  return (
    `accessKey=${params.accessKey}` +
    `&amount=${String(params.amount)}` +
    `&description=${params.description}` +
    `&orderId=${params.orderId}` +
    `&partnerCode=${params.partnerCode}` +
    `&requestId=${params.requestId}` +
    `&transId=${String(params.transId)}`
  );
}

/**
 * Generates an HMAC-SHA256 signature from raw data string using the secret key.
 */
export function signHmacSha256(rawData: string, secretKey: string): string {
  return crypto.createHmac('sha256', secretKey).update(rawData, 'utf8').digest('hex');
}

/**
 * Validates the MoMo IPN signature using timing-safe comparison.
 */
export function verifyIpnSignature(
  payload: MomoIpnWebhookPayload,
  accessKey: string,
  secretKey: string,
): boolean {
  if (!payload.signature) return false;

  const rawData = buildIpnRawData({ ...payload, accessKey });
  const expectedSignature = signHmacSha256(rawData, secretKey);

  try {
    const sigBuffer = Buffer.from(payload.signature, 'utf8');
    const expectedBuffer = Buffer.from(expectedSignature, 'utf8');

    if (sigBuffer.length !== expectedBuffer.length) {
      return false;
    }

    return crypto.timingSafeEqual(sigBuffer, expectedBuffer);
  } catch {
    return false;
  }
}
