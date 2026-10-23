import { BadRequestException, Injectable, Logger } from '@nestjs/common';

import type {
  CheckoutPaymentMethodCode,
  PaymentProviderCode,
} from '@/core/database/schema/index.js';
import {
  requestPayosCancelPaymentLink,
  requestPayosCreatePaymentLink,
  requestPayosGetPaymentLink,
} from '@/integrations/payos/payos-http.client.js';
import type {
  CreateGatewayPaymentInput,
  CreateGatewayPaymentResult,
  GatewayWebhookRequestPayload,
  PaymentGatewayPort,
  VerifiedWebhookEvent,
  VerifyWebhookInput,
} from '@/modules/payments/ports/payment-gateway.port.js';

import {
  buildVietQrEmvPayload,
  createPayosPaymentRequestSignature,
  createPayosWebhookDataSignature,
  verifyPayosWebhookSignature,
} from './payos-signature.util.js';
import { loadPayosConfig, resolveBankNameByBin } from './payos.config.js';

function readString(val: unknown, fallback: string): string {
  if (typeof val === 'string' && val.trim().length > 0) {
    return val.trim();
  }
  if (typeof val === 'number') {
    return String(val);
  }
  return fallback;
}

function readNumber(val: unknown, fallback: number): number {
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
export class PayosGatewayAdapter implements PaymentGatewayPort {
  private readonly logger = new Logger(PayosGatewayAdapter.name);
  public readonly providerCode: PaymentProviderCode = 'PAYOS';
  public readonly supportedMethods: readonly CheckoutPaymentMethodCode[] = ['VIETQR'];

  async createPaymentIntent(input: CreateGatewayPaymentInput): Promise<CreateGatewayPaymentResult> {
    const config = loadPayosConfig();
    const shortOrderDigits = String(input.numericPaymentCode).slice(-5);
    const transferContent = `OCOP${shortOrderDigits}`;

    const signature = createPayosPaymentRequestSignature(
      {
        amount: input.amountMinor,
        cancelUrl: input.cancelUrl,
        description: transferContent,
        orderCode: input.numericPaymentCode,
        returnUrl: input.returnUrl,
      },
      config.checksumKey,
    );

    if (config.hasMerchantCredentials) {
      try {
        const expiredAtUnix = Math.floor(input.expiresAt.getTime() / 1000);
        const result = await requestPayosCreatePaymentLink(
          {
            apiBaseUrl: config.apiBaseUrl,
            clientId: config.clientId,
            apiKey: config.apiKey,
          },
          {
            orderCode: input.numericPaymentCode,
            amount: input.amountMinor,
            description: transferContent,
            buyerName: input.buyer.fullName,
            buyerEmail: input.buyer.email ?? undefined,
            buyerPhone: input.buyer.phone,
            items: input.items.map((item) => ({
              name: item.name.slice(0, 50),
              quantity: item.quantity,
              price: item.priceMinor,
            })),
            cancelUrl: input.cancelUrl,
            returnUrl: input.returnUrl,
            expiredAt: expiredAtUnix,
            signature,
          },
        );

        if (result.code === '00' && result.data) {
          const resolvedBankName = resolveBankNameByBin(result.data.bin, config.bankName);
          const qrImageUrl = `https://img.vietqr.io/image/${result.data.bin}-${result.data.accountNumber}-compact2.png?amount=${String(result.data.amount)}&addInfo=${encodeURIComponent(result.data.description)}&accountName=${encodeURIComponent(result.data.accountName)}`;

          return {
            provider: 'PAYOS',
            providerTxnId: result.data.paymentLinkId,
            qrPayload: result.data.qrCode,
            qrImageUrl,
            redirectUrl: result.data.checkoutUrl,
            bankTransferSnapshot: {
              bankName: resolvedBankName,
              accountNumber: result.data.accountNumber,
              accountHolderName: result.data.accountName,
              transferContent: result.data.description,
              bin: result.data.bin,
            },
            nextAction: {
              type: 'QR_CODE',
              qrPayload: result.data.qrCode,
              qrImageUrl,
              bankName: resolvedBankName,
              accountNumber: result.data.accountNumber,
              accountHolderName: result.data.accountName,
              transferContent: result.data.description,
              amountMinor: result.data.amount,
              expiresAt: input.expiresAt.toISOString(),
              checkoutUrl: result.data.checkoutUrl,
            },
            rawInitResponse: result as unknown as Record<string, unknown>,
          };
        }

        this.logger.warn(
          `PayOS API returned code=${result.code} (${result.desc}), using direct EMVCo VietQR payload`,
        );
      } catch (err) {
        this.logger.warn(
          `PayOS API network error (${err instanceof Error ? err.message : String(err)}), using direct EMVCo VietQR payload`,
        );
      }
    }

    const qrPayload = buildVietQrEmvPayload({
      bankBin: config.bankBin,
      accountNumber: config.accountNumber,
      amountMinor: input.amountMinor,
      transferContent,
    });

    const qrImageUrl = `https://img.vietqr.io/image/${config.bankBin}-${config.accountNumber}-compact2.png?amount=${String(input.amountMinor)}&addInfo=${encodeURIComponent(transferContent)}&accountName=${encodeURIComponent(config.accountHolderName)}`;
    const providerTxnId = `payos_link_${String(input.numericPaymentCode)}`;

    const bankTransferSnapshot = {
      bankName: config.bankName,
      accountNumber: config.accountNumber,
      accountHolderName: config.accountHolderName,
      transferContent,
      bin: config.bankBin,
    };

    return {
      provider: 'PAYOS',
      providerTxnId,
      qrPayload,
      qrImageUrl,
      redirectUrl: null,
      bankTransferSnapshot,
      nextAction: {
        type: 'QR_CODE',
        qrPayload,
        qrImageUrl,
        bankName: config.bankName,
        accountNumber: config.accountNumber,
        accountHolderName: config.accountHolderName,
        transferContent,
        amountMinor: input.amountMinor,
        expiresAt: input.expiresAt.toISOString(),
        checkoutUrl: null,
      },
      rawInitResponse: {
        channel: 'NAPAS247_EMVCO_VIETQR',
        orderCode: input.numericPaymentCode,
        paymentLinkId: providerTxnId,
        signature,
        bankTransferSnapshot,
      },
    };
  }

  verifyAndParseWebhook(input: VerifyWebhookInput): Promise<VerifiedWebhookEvent> {
    const config = loadPayosConfig();
    const body = input.body;
    const data = body['data'] as Record<string, unknown> | undefined;
    const signature = typeof body['signature'] === 'string' ? body['signature'] : '';

    if (!data || !signature) {
      throw new BadRequestException('PayOS Webhook thiếu trường data hoặc signature.');
    }

    const isValid = verifyPayosWebhookSignature(data, signature, config.checksumKey);
    if (!isValid) {
      throw new BadRequestException('Chữ ký HMAC-SHA256 của PayOS Webhook không hợp lệ.');
    }

    const numericPaymentCode = readNumber(data['orderCode'], 0);
    const amountMinor = readNumber(data['amount'], 0);
    const reference = readString(data['reference'], `FT${String(numericPaymentCode)}`);
    const paymentLinkId = readString(data['paymentLinkId'], reference);
    const code = readString(data['code'], readString(body['code'], '00'));
    const isSucceeded = code === '00';

    const counterBankBin = readString(data['counterAccountBankId'], '970436');
    const counterBankName = readString(
      data['counterAccountBankName'],
      resolveBankNameByBin(counterBankBin, 'Ngân hàng nội địa Napas'),
    );

    return Promise.resolve({
      provider: 'PAYOS',
      externalEventId: `${paymentLinkId}:${reference}`,
      eventType: isSucceeded ? 'PAYMENT_SUCCEEDED' : 'PAYMENT_FAILED',
      numericPaymentCode,
      providerTxnId: paymentLinkId,
      amountMinor,
      paidAt: new Date(),
      signatureRaw: signature,
      bankStatementDetails: {
        bankReferenceCode: reference,
        counterAccountBankId: counterBankBin,
        counterAccountBankName: counterBankName,
        counterAccountNumberMasked: readString(data['counterAccountNumber'], '****6789'),
        counterAccountName: readString(data['counterAccountName'], 'KHACH HANG OCOPIFY'),
        virtualAccountNumber: readString(data['virtualAccountNumber'], config.accountNumber),
        transferDescription: readString(
          data['description'],
          `OCOP${String(numericPaymentCode).slice(-5)}`,
        ),
      },
      rawPayload: body,
    });
  }

  async queryTransaction(params: {
    providerTxnId: string;
    numericPaymentCode: number;
    amountMinor: number;
  }): Promise<VerifiedWebhookEvent | null> {
    const config = loadPayosConfig();
    if (!config.hasMerchantCredentials) {
      return null;
    }

    try {
      const result = await requestPayosGetPaymentLink(
        {
          apiBaseUrl: config.apiBaseUrl,
          clientId: config.clientId,
          apiKey: config.apiKey,
        },
        params.numericPaymentCode,
      );

      if (result?.code !== '00' || result.data?.status !== 'PAID') {
        return null;
      }

      const firstTx = result.data.transactions?.[0];
      const reference = firstTx?.reference ?? `FT${String(params.numericPaymentCode)}`;
      const counterBankBin = firstTx?.counterAccountBankId ?? '970436';
      const rawBankName = firstTx?.counterAccountBankName?.trim();
      const counterBankName =
        rawBankName !== undefined && rawBankName.length > 0
          ? rawBankName
          : resolveBankNameByBin(counterBankBin, 'Ngân hàng nội địa Napas');

      return {
        provider: 'PAYOS',
        externalEventId: `${params.providerTxnId}:${reference}`,
        eventType: 'PAYMENT_SUCCEEDED',
        numericPaymentCode: params.numericPaymentCode,
        providerTxnId: result.data.id ?? params.providerTxnId,
        amountMinor: result.data.amountPaid ?? params.amountMinor,
        paidAt: new Date(),
        signatureRaw: 'QUERIED_DIRECTLY_FROM_PAYOS_API',
        bankStatementDetails: {
          bankReferenceCode: reference,
          counterAccountBankId: counterBankBin,
          counterAccountBankName: counterBankName,
          counterAccountNumberMasked: firstTx?.counterAccountNumber ?? '****6789',
          counterAccountName: firstTx?.counterAccountName ?? 'KHACH HANG OCOPIFY',
          virtualAccountNumber: firstTx?.virtualAccountNumber ?? config.accountNumber,
          transferDescription:
            firstTx?.description ?? `OCOP${String(params.numericPaymentCode).slice(-5)}`,
        },
        rawPayload: result as unknown as Record<string, unknown>,
      };
    } catch (err) {
      this.logger.warn(
        `PayOS queryTransaction error: ${err instanceof Error ? err.message : String(err)}`,
      );
      return null;
    }
  }

  async cancelPaymentIntent(params: {
    providerTxnId: string;
    numericPaymentCode: number;
    reason: string;
  }): Promise<void> {
    const config = loadPayosConfig();
    if (!config.hasMerchantCredentials) {
      return;
    }

    await requestPayosCancelPaymentLink(
      {
        apiBaseUrl: config.apiBaseUrl,
        clientId: config.clientId,
        apiKey: config.apiKey,
      },
      params.numericPaymentCode,
      params.reason,
    );
  }

  buildSignedWebhookPayload(params: {
    numericPaymentCode: number;
    providerTxnId: string;
    amountMinor: number;
    orderCode: string;
  }): GatewayWebhookRequestPayload {
    const config = loadPayosConfig();
    const shortDigits = String(params.numericPaymentCode).slice(-5);
    const data: Record<string, unknown> = {
      orderCode: params.numericPaymentCode,
      amount: params.amountMinor,
      description: `OCOP${shortDigits}`,
      accountNumber: config.accountNumber,
      reference: `FT${String(params.numericPaymentCode)}`,
      transactionDateTime: new Date().toISOString(),
      currency: 'VND',
      paymentLinkId: params.providerTxnId,
      code: '00',
      desc: 'Thành công',
      counterAccountBankId: '970436',
      counterAccountBankName: 'Vietcombank',
      counterAccountName: 'NGUYEN VAN A',
      counterAccountNumber: '0123456789',
      virtualAccountName: config.accountHolderName,
      virtualAccountNumber: config.accountNumber,
    };

    const signature = createPayosWebhookDataSignature(data, config.checksumKey);

    return {
      headers: { 'content-type': 'application/json' },
      query: {},
      body: {
        code: '00',
        desc: 'success',
        success: true,
        data,
        signature,
      },
    };
  }
}
