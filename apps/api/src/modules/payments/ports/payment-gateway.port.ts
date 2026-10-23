import type {
  CheckoutPaymentMethodCode,
  PaymentBankTransferSnapshot,
  PaymentProviderCode,
  PaymentStatementCounterparty,
} from '@/core/database/schema/index.js';

export const PAYMENT_GATEWAY_ADAPTERS = Symbol('PAYMENT_GATEWAY_ADAPTERS');

export interface CreateGatewayPaymentItemInput {
  name: string;
  quantity: number;
  priceMinor: number;
}

export interface CreateGatewayPaymentInput {
  orderId: string;
  orderCode: string;
  paymentId: string;
  numericPaymentCode: number;
  amountMinor: number;
  currency: string;
  method: CheckoutPaymentMethodCode;
  buyer: {
    id: string;
    fullName: string;
    phone: string;
    email?: string | null;
  };
  items: CreateGatewayPaymentItemInput[];
  returnUrl: string;
  cancelUrl: string;
  webhookUrl: string;
  ipAddress: string;
  expiresAt: Date;
}

export type PaymentNextAction =
  | {
      type: 'QR_CODE';
      qrPayload: string;
      qrImageUrl: string;
      bankName: string;
      accountNumber: string;
      accountHolderName: string;
      transferContent: string;
      amountMinor: number;
      expiresAt: string;
      checkoutUrl: string | null;
    }
  | {
      type: 'REDIRECT';
      redirectUrl: string;
      expiresAt: string;
    };

export interface CreateGatewayPaymentResult {
  provider: PaymentProviderCode;
  providerTxnId: string;
  qrPayload: string | null;
  qrImageUrl: string | null;
  redirectUrl: string | null;
  bankTransferSnapshot: PaymentBankTransferSnapshot | null;
  nextAction: PaymentNextAction;
  rawInitResponse: Record<string, unknown>;
}

export interface VerifyWebhookInput {
  headers: Record<string, string | string[] | undefined>;
  query?: Record<string, string | undefined>;
  body: Record<string, unknown>;
  rawBody?: string;
}

export interface VerifiedWebhookEvent {
  provider: PaymentProviderCode;
  externalEventId: string;
  eventType: 'PAYMENT_SUCCEEDED' | 'PAYMENT_FAILED';
  numericPaymentCode: number;
  providerTxnId: string;
  amountMinor: number;
  paidAt: Date;
  signatureRaw: string;
  bankStatementDetails: PaymentStatementCounterparty;
  rawPayload: Record<string, unknown>;
}

export interface GatewayWebhookRequestPayload {
  headers: Record<string, string>;
  query: Record<string, string>;
  body: Record<string, unknown>;
}

export interface PaymentGatewayPort {
  readonly providerCode: PaymentProviderCode;
  readonly supportedMethods: readonly CheckoutPaymentMethodCode[];

  createPaymentIntent(input: CreateGatewayPaymentInput): Promise<CreateGatewayPaymentResult>;

  verifyAndParseWebhook(input: VerifyWebhookInput): Promise<VerifiedWebhookEvent>;

  queryTransaction(params: {
    providerTxnId: string;
    numericPaymentCode: number;
    amountMinor: number;
  }): Promise<VerifiedWebhookEvent | null>;

  cancelPaymentIntent(params: {
    providerTxnId: string;
    numericPaymentCode: number;
    reason: string;
  }): Promise<void>;

  buildSignedWebhookPayload(params: {
    numericPaymentCode: number;
    providerTxnId: string;
    amountMinor: number;
    orderCode: string;
  }): GatewayWebhookRequestPayload;
}
