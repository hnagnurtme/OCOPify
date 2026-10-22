export interface MomoCreatePaymentRequest {
  partnerCode: string;
  partnerName?: string;
  storeId?: string;
  requestId: string;
  amount: number;
  orderId: string;
  orderInfo: string;
  redirectUrl: string;
  ipnUrl: string;
  requestType: 'captureWallet' | 'payWithMethod';
  extraData?: string;
  lang?: 'vi' | 'en';
  signature: string;
  autoCapture?: boolean;
}

export interface MomoCreatePaymentResponse {
  partnerCode: string;
  orderId: string;
  requestId: string;
  amount: number;
  responseTime: number;
  message: string;
  resultCode: number;
  payUrl?: string;
  shortLink?: string;
  deeplink?: string;
  qrCodeUrl?: string;
  signature?: string;
}

export interface MomoIpnWebhookPayload {
  partnerCode: string;
  orderId: string;
  requestId: string;
  amount: number;
  orderInfo: string;
  orderType: string;
  transId: number;
  resultCode: number;
  message: string;
  payType: string;
  responseTime: number;
  extraData: string;
  signature: string;
}

export interface MomoQueryTransactionRequest {
  partnerCode: string;
  requestId: string;
  orderId: string;
  lang?: 'vi' | 'en';
  signature: string;
}

export interface MomoQueryTransactionResponse {
  partnerCode: string;
  orderId: string;
  requestId: string;
  extraData?: string;
  amount: number;
  transId: number;
  payType: string;
  resultCode: number;
  message: string;
  responseTime: number;
  signature?: string;
}

export interface MomoRefundRequest {
  partnerCode: string;
  orderId: string;
  requestId: string;
  amount: number;
  transId: number;
  lang?: 'vi' | 'en';
  description: string;
  signature: string;
}

export interface MomoRefundResponse {
  partnerCode: string;
  orderId: string;
  requestId: string;
  amount: number;
  transId: number;
  resultCode: number;
  message: string;
  responseTime: number;
}
