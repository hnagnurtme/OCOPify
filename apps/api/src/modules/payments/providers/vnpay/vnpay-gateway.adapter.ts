import { createHmac } from 'node:crypto';

import { BadRequestException, Injectable, Logger } from '@nestjs/common';

import type {
  CheckoutPaymentMethodCode,
  PaymentProviderCode,
} from '@/core/database/schema/index.js';
import { requestVnpayQueryTransaction } from '@/integrations/vnpay/vnpay-http.client.js';
import type {
  CreateGatewayPaymentInput,
  CreateGatewayPaymentResult,
  GatewayWebhookRequestPayload,
  PaymentGatewayPort,
  VerifiedWebhookEvent,
  VerifyWebhookInput,
} from '@/modules/payments/ports/payment-gateway.port.js';

import {
  buildVnpayPaymentUrl,
  buildVnpaySignData,
  createVnpaySignature,
  formatVnpayDateGmt7,
  normalizeIpv4Address,
  parseVnpayDateGmt7,
  verifyVnpaySignature,
} from './vnpay-signature.util.js';
import { loadVnpayConfig } from './vnpay.config.js';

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
export class VnpayGatewayAdapter implements PaymentGatewayPort {
  private readonly logger = new Logger(VnpayGatewayAdapter.name);
  public readonly providerCode: PaymentProviderCode = 'VNPAY';
  public readonly supportedMethods: readonly CheckoutPaymentMethodCode[] = ['VNPAY'];

  createPaymentIntent(input: CreateGatewayPaymentInput): Promise<CreateGatewayPaymentResult> {
    const config = loadVnpayConfig();
    const createDate = formatVnpayDateGmt7(new Date());
    const expireDate = formatVnpayDateGmt7(input.expiresAt);
    const amountMinorTimes100 = input.amountMinor * 100;

    const params: Record<string, string> = {
      vnp_Version: '2.1.0',
      vnp_Command: 'pay',
      vnp_TmnCode: config.tmnCode,
      vnp_Amount: String(amountMinorTimes100),
      vnp_CreateDate: createDate,
      vnp_CurrCode: 'VND',
      vnp_IpAddr: normalizeIpv4Address(input.ipAddress),
      vnp_Locale: 'vn',
      vnp_OrderInfo: `Thanh toan don hang ${input.orderCode} tai OCOPify`,
      vnp_OrderType: 'other',
      vnp_ReturnUrl: input.returnUrl,
      vnp_TxnRef: String(input.numericPaymentCode),
      vnp_ExpireDate: expireDate,
    };

    const redirectUrl = buildVnpayPaymentUrl(config.paymentUrl, params, config.hashSecret);

    this.logger.log(
      `VNPay PaymentIntent created for order=${input.orderCode}, numericCode=${String(input.numericPaymentCode)}, amount=${String(input.amountMinor)} VND`,
    );

    return Promise.resolve({
      provider: 'VNPAY',
      providerTxnId: String(input.numericPaymentCode),
      qrPayload: null,
      qrImageUrl: null,
      redirectUrl,
      bankTransferSnapshot: null,
      nextAction: {
        type: 'REDIRECT',
        redirectUrl,
        expiresAt: input.expiresAt.toISOString(),
      },
      rawInitResponse: {
        ...params,
        redirectUrl,
      },
    });
  }

  verifyAndParseWebhook(input: VerifyWebhookInput): Promise<VerifiedWebhookEvent> {
    const config = loadVnpayConfig();
    // Merge query and body params since VNPay IPN calls GET, while relay/tests may POST body
    const rawMerged: Record<string, unknown> = {
      ...input.query,
      ...input.body,
    };

    const isValidSignature = verifyVnpaySignature(rawMerged, config.hashSecret);
    if (!isValidSignature) {
      this.logger.warn('VNPay Webhook signature validation failed (Code 97).');
      return Promise.reject(
        new BadRequestException('Chữ ký HMAC-SHA512 của VNPay không hợp lệ (Code 97).'),
      );
    }

    const txnRefRaw = readString(rawMerged['vnp_TxnRef'] ?? rawMerged['vnp_txnref']);
    const numericPaymentCode = Number(txnRefRaw);
    if (!Number.isFinite(numericPaymentCode) || numericPaymentCode <= 0) {
      return Promise.reject(new BadRequestException('Mã giao dịch vnp_TxnRef không hợp lệ.'));
    }

    const amountRaw = readNumber(rawMerged['vnp_Amount'] ?? rawMerged['vnp_amount']);
    const amountMinor = Math.round(amountRaw / 100);

    const responseCode = readString(rawMerged['vnp_ResponseCode'] ?? rawMerged['vnp_responsecode']);
    const transactionStatus = readString(
      rawMerged['vnp_TransactionStatus'] ?? rawMerged['vnp_transactionstatus'],
    );

    const isSucceeded =
      responseCode === '00' && (transactionStatus === '00' || transactionStatus === '');

    const transactionNo = readString(
      rawMerged['vnp_TransactionNo'] ?? rawMerged['vnp_transactionno'],
      txnRefRaw,
    );
    const payDateRaw = readString(rawMerged['vnp_PayDate'] ?? rawMerged['vnp_paydate']);
    const paidAt = parseVnpayDateGmt7(payDateRaw);

    const bankCode = readString(rawMerged['vnp_BankCode'] ?? rawMerged['vnp_bankcode'], 'VNPAY');
    const bankTranNo = readString(
      rawMerged['vnp_BankTranNo'] ?? rawMerged['vnp_banktranno'],
      transactionNo,
    );
    const signatureRaw = readString(rawMerged['vnp_SecureHash'] ?? rawMerged['vnp_securehash']);

    return Promise.resolve({
      provider: 'VNPAY',
      externalEventId: `vnpay:${String(numericPaymentCode)}:${transactionNo}`,
      eventType: isSucceeded ? 'PAYMENT_SUCCEEDED' : 'PAYMENT_FAILED',
      numericPaymentCode,
      providerTxnId: transactionNo,
      amountMinor,
      paidAt,
      signatureRaw,
      bankStatementDetails: {
        bankReferenceCode: bankTranNo,
        counterAccountBankId: '970419',
        counterAccountBankName: bankCode,
        counterAccountNumberMasked: '****ATM',
        counterAccountName: 'KHACH HANG VNPAY',
      },
      rawPayload: rawMerged,
    });
  }

  async queryTransaction(params: {
    providerTxnId: string;
    numericPaymentCode: number;
    amountMinor: number;
  }): Promise<VerifiedWebhookEvent | null> {
    const config = loadVnpayConfig();
    try {
      const requestId = String(Date.now());
      const createDate = formatVnpayDateGmt7(new Date());
      const transactionDate = createDate;

      // VNPay querydr hash format: requestId|version|command|tmnCode|txnRef|transDate|createDate|ipAddr|orderInfo
      const hashData = `${requestId}|2.1.0|querydr|${config.tmnCode}|${String(params.numericPaymentCode)}|${transactionDate}|${createDate}|127.0.0.1|Truy van trang thai don hang ${String(params.numericPaymentCode)}`;
      const checksum = createHmac('sha512', config.hashSecret)
        .update(Buffer.from(hashData, 'utf-8'))
        .digest('hex');

      const data = await requestVnpayQueryTransaction(config.apiUrl, {
        vnp_RequestId: requestId,
        vnp_Version: '2.1.0',
        vnp_Command: 'querydr',
        vnp_TmnCode: config.tmnCode,
        vnp_TxnRef: String(params.numericPaymentCode),
        vnp_OrderInfo: `Truy van trang thai don hang ${String(params.numericPaymentCode)}`,
        vnp_TransactionDate: transactionDate,
        vnp_CreateDate: createDate,
        vnp_IpAddr: '127.0.0.1',
        vnp_SecureHash: checksum,
      });

      if (!data) {
        return null;
      }

      const responseCode = readString(data.vnp_ResponseCode);
      const transactionStatus = readString(data.vnp_TransactionStatus);

      const isSucceeded = responseCode === '00' && transactionStatus === '00';
      const amount = Math.round(readNumber(data.vnp_Amount) / 100);
      const transactionNo = readString(data.vnp_TransactionNo, params.providerTxnId);

      return {
        provider: 'VNPAY',
        externalEventId: `vnpay:${String(params.numericPaymentCode)}:${transactionNo}`,
        eventType: isSucceeded ? 'PAYMENT_SUCCEEDED' : 'PAYMENT_FAILED',
        numericPaymentCode: params.numericPaymentCode,
        providerTxnId: transactionNo,
        amountMinor: amount > 0 ? amount : params.amountMinor,
        paidAt: parseVnpayDateGmt7(readString(data.vnp_PayDate)),
        signatureRaw: readString(data.vnp_SecureHash),
        bankStatementDetails: {
          bankReferenceCode: readString(data.vnp_BankTranNo, transactionNo),
          counterAccountBankId: '970419',
          counterAccountBankName: readString(data.vnp_BankCode, 'VNPAY'),
          counterAccountNumberMasked: '****ATM',
          counterAccountName: 'KHACH HANG VNPAY',
        },
        rawPayload: data as Record<string, unknown>,
      };
    } catch (err) {
      const errMsg = err instanceof Error ? err.message : String(err);
      this.logger.warn(
        `VNPay querydr failed for paymentCode=${String(params.numericPaymentCode)}: ${errMsg}`,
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
      `VNPay does not require canceling pending redirect orders (paymentCode=${String(params.numericPaymentCode)}, reason=${params.reason})`,
    );
    return Promise.resolve();
  }

  buildSignedWebhookPayload(params: {
    numericPaymentCode: number;
    providerTxnId: string;
    amountMinor: number;
    orderCode: string;
  }): GatewayWebhookRequestPayload {
    const config = loadVnpayConfig();
    const payDate = formatVnpayDateGmt7(new Date());

    const payload: Record<string, string> = {
      vnp_TmnCode: config.tmnCode,
      vnp_Amount: String(params.amountMinor * 100),
      vnp_BankCode: 'NCB',
      vnp_BankTranNo: `VNP${String(Date.now())}`,
      vnp_CardType: 'ATM',
      vnp_PayDate: payDate,
      vnp_OrderInfo: `Thanh toan don hang ${params.orderCode} tai OCOPify`,
      vnp_TransactionNo: params.providerTxnId || String(Date.now()),
      vnp_ResponseCode: '00',
      vnp_TransactionStatus: '00',
      vnp_TxnRef: String(params.numericPaymentCode),
      vnp_SecureHashType: 'SHA512',
    };

    const { signData } = buildVnpaySignData(payload);
    payload['vnp_SecureHash'] = createVnpaySignature(signData, config.hashSecret);

    return {
      headers: {},
      query: payload,
      body: payload,
    };
  }
}
