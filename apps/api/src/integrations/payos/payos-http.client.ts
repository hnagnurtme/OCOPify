export interface PayosCreatePaymentLinkRequest {
  orderCode: number;
  amount: number;
  description: string;
  buyerName?: string | undefined;
  buyerEmail?: string | undefined;
  buyerPhone?: string | undefined;
  items: {
    name: string;
    quantity: number;
    price: number;
  }[];
  cancelUrl: string;
  returnUrl: string;
  expiredAt: number;
  signature: string;
}

export interface PayosCreateLinkData {
  bin: string;
  accountNumber: string;
  accountName: string;
  amount: number;
  description: string;
  orderCode: number;
  currency: string;
  paymentLinkId: string;
  status: string;
  checkoutUrl: string;
  qrCode: string;
}

export interface PayosCreateLinkApiResponse {
  code: string;
  desc: string;
  data?: PayosCreateLinkData | undefined;
  signature?: string | undefined;
}

export interface PayosQueryTransactionItem {
  reference?: string | undefined;
  counterAccountBankId?: string | undefined;
  counterAccountBankName?: string | undefined;
  counterAccountNumber?: string | undefined;
  counterAccountName?: string | undefined;
  virtualAccountNumber?: string | undefined;
  description?: string | undefined;
}

export interface PayosQueryLinkApiResponse {
  code?: string | undefined;
  desc?: string | undefined;
  data?:
    | {
        id?: string | undefined;
        status?: string | undefined;
        amountPaid?: number | undefined;
        transactions?: PayosQueryTransactionItem[] | undefined;
      }
    | undefined;
}

export interface PayosCredentialsHeader {
  apiBaseUrl: string;
  clientId: string;
  apiKey: string;
}

export async function requestPayosCreatePaymentLink(
  credentials: PayosCredentialsHeader,
  payload: PayosCreatePaymentLinkRequest,
): Promise<PayosCreateLinkApiResponse> {
  const response = await fetch(`${credentials.apiBaseUrl}/v2/payment-requests`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-client-id': credentials.clientId,
      'x-api-key': credentials.apiKey,
    },
    body: JSON.stringify(payload),
  });

  return (await response.json()) as PayosCreateLinkApiResponse;
}

export async function requestPayosGetPaymentLink(
  credentials: PayosCredentialsHeader,
  numericPaymentCode: number,
): Promise<PayosQueryLinkApiResponse | null> {
  const response = await fetch(
    `${credentials.apiBaseUrl}/v2/payment-requests/${String(numericPaymentCode)}`,
    {
      method: 'GET',
      headers: {
        'x-client-id': credentials.clientId,
        'x-api-key': credentials.apiKey,
      },
    },
  );

  if (!response.ok) {
    return null;
  }

  return (await response.json()) as PayosQueryLinkApiResponse;
}

export async function requestPayosCancelPaymentLink(
  credentials: PayosCredentialsHeader,
  numericPaymentCode: number,
  cancellationReason: string,
): Promise<void> {
  await fetch(
    `${credentials.apiBaseUrl}/v2/payment-requests/${String(numericPaymentCode)}/cancel`,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-client-id': credentials.clientId,
        'x-api-key': credentials.apiKey,
      },
      body: JSON.stringify({ cancellationReason: cancellationReason.slice(0, 100) }),
    },
  ).catch(() => undefined);
}
