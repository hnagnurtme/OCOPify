import type {
  MomoCreatePaymentRequest,
  MomoCreatePaymentResponse,
  MomoQueryTransactionRequest,
  MomoQueryTransactionResponse,
  MomoRefundRequest,
  MomoRefundResponse,
} from './momo.interfaces.js';

export async function requestMomoCreatePayment(
  endpoint: string,
  payload: MomoCreatePaymentRequest,
): Promise<MomoCreatePaymentResponse> {
  const url = `${endpoint.replace(/\/+$/, '')}/v2/gateway/api/create`;
  const response = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
    signal: AbortSignal.timeout(10000),
  });

  if (!response.ok) {
    const errorText = await response.text();
    throw new Error(`MoMo Create Payment API error (${String(response.status)}): ${errorText}`);
  }

  return (await response.json()) as MomoCreatePaymentResponse;
}

export async function requestMomoQueryTransaction(
  endpoint: string,
  payload: MomoQueryTransactionRequest,
): Promise<MomoQueryTransactionResponse | null> {
  const url = `${endpoint.replace(/\/+$/, '')}/v2/gateway/api/query`;
  const response = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
    signal: AbortSignal.timeout(5000),
  });

  if (!response.ok) {
    return null;
  }

  return (await response.json()) as MomoQueryTransactionResponse;
}

export async function requestMomoRefund(
  endpoint: string,
  payload: MomoRefundRequest,
): Promise<MomoRefundResponse> {
  const url = `${endpoint.replace(/\/+$/, '')}/v2/gateway/api/refund`;
  const response = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
    signal: AbortSignal.timeout(10000),
  });

  if (!response.ok) {
    const errorText = await response.text();
    throw new Error(`MoMo Refund API error (${String(response.status)}): ${errorText}`);
  }

  return (await response.json()) as MomoRefundResponse;
}
