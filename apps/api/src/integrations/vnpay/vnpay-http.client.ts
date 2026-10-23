export interface VnpayQueryTransactionRequest {
  vnp_RequestId: string;
  vnp_Version: string;
  vnp_Command: string;
  vnp_TmnCode: string;
  vnp_TxnRef: string;
  vnp_OrderInfo: string;
  vnp_TransactionDate: string;
  vnp_CreateDate: string;
  vnp_IpAddr: string;
  vnp_SecureHash: string;
}

export interface VnpayQueryTransactionResponse {
  vnp_ResponseId?: string | undefined;
  vnp_Command?: string | undefined;
  vnp_ResponseCode?: string | undefined;
  vnp_Message?: string | undefined;
  vnp_TmnCode?: string | undefined;
  vnp_TxnRef?: string | undefined;
  vnp_Amount?: string | number | undefined;
  vnp_OrderInfo?: string | undefined;
  vnp_BankCode?: string | undefined;
  vnp_BankTranNo?: string | undefined;
  vnp_PayDate?: string | undefined;
  vnp_TransactionNo?: string | undefined;
  vnp_TransactionType?: string | undefined;
  vnp_TransactionStatus?: string | undefined;
  vnp_SecureHash?: string | undefined;
}

export async function requestVnpayQueryTransaction(
  apiUrl: string,
  payload: VnpayQueryTransactionRequest,
): Promise<VnpayQueryTransactionResponse | null> {
  const response = await fetch(apiUrl, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
    signal: AbortSignal.timeout(5000),
  });

  if (!response.ok) {
    return null;
  }

  return (await response.json()) as VnpayQueryTransactionResponse;
}
