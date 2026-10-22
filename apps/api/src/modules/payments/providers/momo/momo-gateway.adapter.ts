import {
  BadGatewayException,
  BadRequestException,
  Injectable,
  Logger,
  Optional,
} from '@nestjs/common';

import type {
  CheckoutPaymentMethodCode,
  PaymentProviderCode,
} from '@/core/database/schema/index.js';
import {
  requestMomoCreatePayment,
  requestMomoQueryTransaction,
} from '@/integrations/momo/momo-http.client.js';
import type {
  MomoCreatePaymentRequest,
  MomoIpnWebhookPayload,
} from '@/integrations/momo/momo.interfaces.js';
import type {
  CreateGatewayPaymentInput,
  CreateGatewayPaymentResult,
  GatewayWebhookRequestPayload,
  PaymentGatewayPort,
  VerifiedWebhookEvent,
  VerifyWebhookInput,
} from '@/modules/payments/ports/payment-gateway.port.js';

import {
  buildCreatePaymentRawData,
  buildIpnRawData,
  buildQueryRawData,
  signHmacSha256,
  verifyIpnSignature,
} from './momo-signature.util.js';
import { loadMomoConfig, type MomoProviderConfig } from './momo.config.js';

function readString(val: unknown, fallback = ''): string {
  if (typeof val === 'string') {
    return val.trim();
  }
  if (typeof val === 'number' || typeof val === 'boolean') {
    return String(val);
  }
  return fallback;
}

function readNumber(val: unknown, fallback = 0): number {
  if (typeof val === 'number' && Number.isFinite(val)) {
    return val;
  }
  if (typeof val === 'string' && val.trim().length > 0) {
    const parsed = Number(val);
    if (Number.isFinite(parsed)) {
      return parsed;
    }
  }
  return fallback;
}

@Injectable()
export class MomoGatewayAdapter implements PaymentGatewayPort {
  private readonly logger = new Logger(MomoGatewayAdapter.name);
  public readonly providerCode: PaymentProviderCode = 'MOMO';
  public readonly supportedMethods: readonly CheckoutPaymentMethodCode[] = ['MOMO'];
  private readonly configOverride: MomoProviderConfig | undefined;

  constructor(@Optional() config?: MomoProviderConfig) {
    this.configOverride = config;
  }

  private getConfig(): MomoProviderConfig {
    return this.configOverride ?? loadMomoConfig();
  }

  async createPaymentIntent(input: CreateGatewayPaymentInput): Promise<CreateGatewayPaymentResult> {
    const config = this.getConfig();
    const orderId = `${input.orderCode}_${String(input.numericPaymentCode)}`;
    const requestId = `${orderId}_${String(Date.now())}`;
    const extraData = String(input.numericPaymentCode);
    const orderInfo = `Thanh toán đơn hàng ${input.orderCode} tại OCOPify`;

    const rawData = buildCreatePaymentRawData({
      accessKey: config.accessKey,
      amount: input.amountMinor,
      extraData,
      ipnUrl: input.webhookUrl,
      orderId,
      orderInfo,
      partnerCode: config.partnerCode,
      redirectUrl: input.returnUrl,
      requestId,
      requestType: 'captureWallet',
    });

    const signature = signHmacSha256(rawData, config.secretKey);

    const requestPayload: MomoCreatePaymentRequest = {
      partnerCode: config.partnerCode,
      partnerName: config.partnerName,
      storeId: config.storeId,
      requestId,
      amount: input.amountMinor,
      orderId,
      orderInfo,
      redirectUrl: input.returnUrl,
      ipnUrl: input.webhookUrl,
      lang: 'vi',
      extraData,
      requestType: 'captureWallet',
      signature,
    };

    this.logger.log(
      `Creating MoMo payment for order=${input.orderCode}, numericCode=${String(input.numericPaymentCode)}, amount=${String(input.amountMinor)} VND`,
    );

    const response = await requestMomoCreatePayment(config.apiEndpoint, requestPayload);

    if (response.resultCode !== 0) {
      this.logger.error(
        `MoMo Create Payment API rejected: [${String(response.resultCode)}] ${response.message}`,
      );
      throw new BadGatewayException(
        `MoMo tạo giao dịch thất bại: [${String(response.resultCode)}] ${response.message}`,
      );
    }

    const payUrl = response.payUrl ?? response.shortLink ?? response.deeplink ?? '';

    return {
      provider: 'MOMO',
      providerTxnId: response.orderId,
      qrPayload: response.qrCodeUrl ?? null,
      qrImageUrl: response.qrCodeUrl ?? null,
      redirectUrl: payUrl,
      bankTransferSnapshot: null,
      nextAction: {
        type: 'REDIRECT',
        redirectUrl: payUrl,
        expiresAt: input.expiresAt.toISOString(),
      },
      rawInitResponse: response as unknown as Record<string, unknown>,
    };
  }

  verifyAndParseWebhook(input: VerifyWebhookInput): Promise<VerifiedWebhookEvent> {
    const config = this.getConfig();
    const rawMerged: Record<string, unknown> = {
      ...input.query,
      ...input.body,
    };

    const payload: MomoIpnWebhookPayload = {
      partnerCode: readString(rawMerged['partnerCode'], config.partnerCode),
      orderId: readString(rawMerged['orderId']),
      requestId: readString(rawMerged['requestId']),
      amount: readNumber(rawMerged['amount']),
      orderInfo: readString(rawMerged['orderInfo']),
      orderType: readString(rawMerged['orderType'], 'momo_wallet'),
      transId: readNumber(rawMerged['transId']),
      resultCode: readNumber(rawMerged['resultCode']),
      message: readString(rawMerged['message']),
      payType: readString(rawMerged['payType'], 'qr'),
      responseTime: readNumber(rawMerged['responseTime'], Date.now()),
      extraData: readString(rawMerged['extraData']),
      signature: readString(rawMerged['signature']),
    };

    const isValidSignature = verifyIpnSignature(payload, config.accessKey, config.secretKey);

    if (!isValidSignature) {
      this.logger.warn(`MoMo Webhook signature verification failed for orderId=${payload.orderId}`);
      return Promise.reject(
        new BadRequestException('Chữ ký HMAC-SHA256 của MoMo không hợp lệ (Signature Mismatch).'),
      );
    }

    let numericPaymentCode = 0;
    if (payload.extraData && payload.extraData.trim().length > 0) {
      const parsedExtra = Number(payload.extraData.trim());
      if (Number.isFinite(parsedExtra) && parsedExtra > 0) {
        numericPaymentCode = parsedExtra;
      }
    }

    if (numericPaymentCode <= 0 && payload.orderId) {
      const parsedDirect = Number(payload.orderId);
      if (Number.isFinite(parsedDirect) && parsedDirect > 0) {
        numericPaymentCode = parsedDirect;
      } else {
        const parts = payload.orderId.split(/[-_]/);
        const lastPart = Number(parts[parts.length - 1]);
        if (Number.isFinite(lastPart) && lastPart > 0) {
          numericPaymentCode = lastPart;
        }
      }
    }

    if (!Number.isFinite(numericPaymentCode) || numericPaymentCode <= 0) {
      return Promise.reject(
        new BadRequestException('Mã giao dịch orderId/extraData của MoMo không hợp lệ.'),
      );
    }

    const isSucceeded = payload.resultCode === 0;
    const transIdStr = String(payload.transId || payload.requestId || payload.orderId);
    const paidAt = new Date(payload.responseTime > 0 ? payload.responseTime : Date.now());

    return Promise.resolve({
      provider: 'MOMO',
      externalEventId: `momo:${transIdStr}`,
      eventType: isSucceeded ? 'PAYMENT_SUCCEEDED' : 'PAYMENT_FAILED',
      numericPaymentCode,
      providerTxnId: transIdStr,
      amountMinor: payload.amount,
      paidAt,
      signatureRaw: payload.signature,
      bankStatementDetails: {
        bankReferenceCode: transIdStr,
        counterAccountBankId: 'MOMO',
        counterAccountBankName: 'VÍ ĐIỆN TỬ MOMO',
        counterAccountNumberMasked: '****MOMO',
        counterAccountName: 'KHACH HANG MOMO',
      },
      rawPayload: rawMerged,
    });
  }

  async queryTransaction(params: {
    providerTxnId: string;
    numericPaymentCode: number;
    amountMinor: number;
  }): Promise<VerifiedWebhookEvent | null> {
    const config = this.getConfig();
    try {
      const requestId = `${String(params.numericPaymentCode)}_q_${String(Date.now())}`;
      const orderId = params.providerTxnId;

      const rawData = buildQueryRawData({
        accessKey: config.accessKey,
        orderId,
        partnerCode: config.partnerCode,
        requestId,
      });

      const signature = signHmacSha256(rawData, config.secretKey);

      const response = await requestMomoQueryTransaction(config.apiEndpoint, {
        partnerCode: config.partnerCode,
        requestId,
        orderId,
        signature,
        lang: 'vi',
      });

      if (!response) {
        return null;
      }

      const isSucceeded = response.resultCode === 0;
      const transIdStr = String(response.transId || response.requestId || response.orderId);

      return {
        provider: 'MOMO',
        externalEventId: `momo:${transIdStr}`,
        eventType: isSucceeded ? 'PAYMENT_SUCCEEDED' : 'PAYMENT_FAILED',
        numericPaymentCode: params.numericPaymentCode,
        providerTxnId: transIdStr,
        amountMinor: response.amount || params.amountMinor,
        paidAt: new Date(response.responseTime || Date.now()),
        signatureRaw: response.signature ?? '',
        bankStatementDetails: {
          bankReferenceCode: transIdStr,
          counterAccountBankId: 'MOMO',
          counterAccountBankName: 'VÍ ĐIỆN TỬ MOMO',
          counterAccountNumberMasked: '****MOMO',
          counterAccountName: 'KHACH HANG MOMO',
        },
        rawPayload: response as unknown as Record<string, unknown>,
      };
    } catch (err) {
      const errMsg = err instanceof Error ? err.message : String(err);
      this.logger.warn(
        `MoMo querydr failed for paymentCode=${String(params.numericPaymentCode)}: ${errMsg}`,
      );
      return null;
    }
  }

  cancelPaymentIntent(params: {
    providerTxnId: string;
    numericPaymentCode: number;
    reason: string;
  }): Promise<void> {
    this.logger.log(
      `MoMo does not require canceling pending redirect orders (paymentCode=${String(params.numericPaymentCode)}, reason=${params.reason})`,
    );
    return Promise.resolve();
  }

  buildSignedWebhookPayload(params: {
    numericPaymentCode: number;
    providerTxnId: string;
    amountMinor: number;
    orderCode: string;
  }): GatewayWebhookRequestPayload {
    const config = this.getConfig();
    const transId = Number(params.providerTxnId) || Date.now();
    const responseTime = Date.now();
    const orderId = `${params.orderCode}_${String(params.numericPaymentCode)}`;
    const extraData = String(params.numericPaymentCode);
    const message = 'Giao dịch thành công.';
    const orderInfo = `Thanh toán đơn hàng ${params.orderCode} tại OCOPify`;
    const orderType = 'momo_wallet';
    const payType = 'qr';
    const requestId = `${orderId}_req_${String(Date.now())}`;
    const resultCode = 0;

    const rawData = buildIpnRawData({
      accessKey: config.accessKey,
      amount: params.amountMinor,
      extraData,
      message,
      orderId,
      orderInfo,
      orderType,
      partnerCode: config.partnerCode,
      payType,
      requestId,
      responseTime,
      resultCode,
      transId,
    });

    const signature = signHmacSha256(rawData, config.secretKey);

    const payload: MomoIpnWebhookPayload = {
      partnerCode: config.partnerCode,
      orderId,
      requestId,
      amount: params.amountMinor,
      orderInfo,
      orderType,
      transId,
      resultCode,
      message,
      payType,
      responseTime,
      extraData,
      signature,
    };

    return {
      headers: { 'content-type': 'application/json' },
      query: {},
      body: payload as unknown as Record<string, unknown>,
    };
  }
}
