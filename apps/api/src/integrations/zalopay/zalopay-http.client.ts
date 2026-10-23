import type {
  ZalopayCreateOrderRequest,
  ZalopayCreateOrderResponse,
  ZalopayQueryOrderRequest,
  ZalopayQueryOrderResponse,
} from './zalopay.interfaces.js';

export async function requestZalopayCreateOrder(
  apiUrl: string,
  payload: ZalopayCreateOrderRequest,
): Promise<ZalopayCreateOrderResponse> {
  const url = `${apiUrl.replace(/\/+$/, '')}/v2/create`;
  const response = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
    signal: AbortSignal.timeout(10000),
  });

  if (!response.ok) {
    const errorBody = await response.text();
    throw new Error(
      `ZaloPay /v2/create HTTP error: status=${String(response.status)}, body=${errorBody}`,
    );
  }

  return (await response.json()) as ZalopayCreateOrderResponse;
}

export async function requestZalopayQueryTransaction(
  apiUrl: string,
  payload: ZalopayQueryOrderRequest,
): Promise<ZalopayQueryOrderResponse | null> {
  const url = `${apiUrl.replace(/\/+$/, '')}/v2/query`;
  try {
    const response = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(10000),
    });

    if (!response.ok) {
      return null;
    }

    return (await response.json()) as ZalopayQueryOrderResponse;
  } catch {
    return null;
  }
}
