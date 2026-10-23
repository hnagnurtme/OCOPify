import { createHmac } from 'node:crypto';

import { BadRequestException, Injectable, Logger } from '@nestjs/common';

import type {
  CheckoutPaymentMethodCode,
  PaymentProviderCode,
} from '@/core/database/schema/index.js';
import {
  requestZalopayCreateOrder,
  requestZalopayQueryTransaction,
} from '@/integrations/zalopay/zalopay-http.client.js';
import type {
  ZalopayWebhookData,
  ZalopayWebhookPayload,
} from '@/integrations/zalopay/zalopay.interfaces.js';
import type {
  CreateGatewayPaymentInput,
  CreateGatewayPaymentResult,
  GatewayWebhookRequestPayload,
  PaymentGatewayPort,
  VerifiedWebhookEvent,
  VerifyWebhookInput,
} from '@/modules/payments/ports/payment-gateway.port.js';

import {
  buildZalopayAppTransId,
  createZalopayOrderMac,
  createZalopayQueryMac,
  parseZalopayAppTransId,
  verifyZalopayWebhookMac,
} from './zalopay-signature.util.js';
import { loadZalopayConfig } from './zalopay.config.js';

function readString(val: unknown, fallback = ''): string {
  if (typeof val === 'string') {
    return val.trim();
  }
  if (typeof val === 'number' || typeof val === 'boolean') {
    return String(val);
  }
  return fallback;
}

@Injectable()
export class ZalopayGatewayAdapter implements PaymentGatewayPort {
  private readonly logger = new Logger(ZalopayGatewayAdapter.name);
  public readonly providerCode: PaymentProviderCode = 'ZALOPAY';
  public readonly supportedMethods: readonly CheckoutPaymentMethodCode[] = ['ZALOPAY'];

  async createPaymentIntent(input: CreateGatewayPaymentInput): Promise<CreateGatewayPaymentResult> {
    const config = loadZalopayConfig();
    const now = new Date();
    const appTransId = buildZalopayAppTransId(now, input.numericPaymentCode);
    const appTime = now.getTime();
    const embedData = JSON.stringify({ redirecturl: input.returnUrl });
    const item = JSON.stringify(
      input.items.map((it) => ({
        id: it.name,
        name: it.name,
        price: it.priceMinor,
        quantity: it.quantity,
      })),
    );
    const description = `Thanh toan don hang ${input.orderCode} tai OCOPify`;
    const appUser = input.buyer.fullName || 'user';
    const amount = input.amountMinor;

    const mac = createZalopayOrderMac(
      {
        appId: config.appId,
        appTransId,
        appUser,
        amount,
        appTime,
        embedData,
        item,
      },
      config.key1,
    );

    const response = await requestZalopayCreateOrder(config.apiUrl, {
      app_id: config.appId,
      app_user: appUser,
      app_time: appTime,
      amount,
      app_trans_id: appTransId,
      embed_data: embedData,
      item,
      description,
      callback_url: input.webhookUrl,
      mac,
    });

    if (response.return_code !== 1) {
      this.logger.error(
        `ZaloPay /v2/create failed for order=${input.orderCode}: code=${String(response.return_code)}, sub=${String(response.sub_return_code)} (${response.return_message})`,
      );
      throw new BadRequestException(
        `Cổng ZaloPay từ chối tạo đơn: ${response.return_message} (${response.sub_return_message || ''})`,
      );
    }

    const redirectUrl = response.order_url ?? '';

    this.logger.log(
      `ZaloPay PaymentIntent created: order=${input.orderCode}, transId=${appTransId}, amount=${String(amount)} VND`,
    );

    return {
      provider: 'ZALOPAY',
      providerTxnId: appTransId,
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
        ...response,
        app_trans_id: appTransId,
      },
    };
  }

  verifyAndParseWebhook(input: VerifyWebhookInput): Promise<VerifiedWebhookEvent> {
    const config = loadZalopayConfig();
    const body = input.body;

    let dataString = '';
    if (typeof body['data'] === 'string') {
      dataString = body['data'];
    } else if (body['data'] !== undefined && body['data'] !== null) {
      dataString = JSON.stringify(body['data']);
    }

    const receivedMac = readString(body['mac']);

    const isValidSignature = verifyZalopayWebhookMac(dataString, receivedMac, config.key2);
    if (!isValidSignature) {
      this.logger.warn('ZaloPay Webhook signature validation failed.');
      return Promise.reject(
        new BadRequestException('Chữ ký HMAC-SHA256 của ZaloPay không hợp lệ.'),
      );
    }

    let parsedData: ZalopayWebhookData;
    try {
      parsedData = JSON.parse(dataString) as ZalopayWebhookData;
    } catch {
      return Promise.reject(
        new BadRequestException('Dữ liệu data trong Webhook ZaloPay không phải JSON hợp lệ.'),
      );
    }

    const appTransId = readString(parsedData.app_trans_id);
    const numericPaymentCode = parseZalopayAppTransId(appTransId);
    if (numericPaymentCode <= 0) {
      return Promise.reject(
        new BadRequestException(
          `Không thể xác định numericPaymentCode từ app_trans_id="${appTransId}".`,
        ),
      );
    }

    const amountMinor = parsedData.amount || 0;
    const zpTransId = readString(parsedData.zp_trans_id, appTransId);
    const serverTime = parsedData.server_time ? new Date(parsedData.server_time) : new Date();

    return Promise.resolve({
      provider: 'ZALOPAY',
      externalEventId: `zalopay:${String(numericPaymentCode)}:${zpTransId}`,
      eventType: 'PAYMENT_SUCCEEDED',
      numericPaymentCode,
      providerTxnId: zpTransId,
      amountMinor,
      paidAt: serverTime,
      signatureRaw: receivedMac,
      bankStatementDetails: {
        bankReferenceCode: zpTransId,
        counterAccountBankId: '970423',
        counterAccountBankName: 'ZaloPay',
        counterAccountNumberMasked: '****ZALOPAY',
        counterAccountName: parsedData.app_user || 'KHACH HANG ZALOPAY',
      },
      rawPayload: body,
    });
  }

  async queryTransaction(params: {
    providerTxnId: string;
    numericPaymentCode: number;
    amountMinor: number;
  }): Promise<VerifiedWebhookEvent | null> {
    const config = loadZalopayConfig();
    try {
      const appTransId = params.providerTxnId.includes('_')
        ? params.providerTxnId
        : buildZalopayAppTransId(new Date(), params.numericPaymentCode);

      const mac = createZalopayQueryMac(config.appId, appTransId, config.key1);

      const data = await requestZalopayQueryTransaction(config.apiUrl, {
        app_id: config.appId,
        app_trans_id: appTransId,
        mac,
      });

      if (!data) {
        return null;
      }

      if (data.return_code === 3) {
        // Giao dịch đang xử lý
        return null;
      }

      const isSucceeded = data.return_code === 1;
      const zpTransId = readString(data.zp_trans_id, appTransId);
      const paidAt = data.server_time ? new Date(data.server_time) : new Date();
      const amount = data.amount || params.amountMinor;

      return {
        provider: 'ZALOPAY',
        externalEventId: `zalopay:${String(params.numericPaymentCode)}:${zpTransId}`,
        eventType: isSucceeded ? 'PAYMENT_SUCCEEDED' : 'PAYMENT_FAILED',
        numericPaymentCode: params.numericPaymentCode,
        providerTxnId: zpTransId,
        amountMinor: amount,
        paidAt,
        signatureRaw: readString(data.zp_trans_token, mac),
        bankStatementDetails: {
          bankReferenceCode: zpTransId,
          counterAccountBankId: '970423',
          counterAccountBankName: 'ZaloPay',
          counterAccountNumberMasked: '****ZALOPAY',
          counterAccountName: 'KHACH HANG ZALOPAY',
        },
        rawPayload: data as unknown as Record<string, unknown>,
      };
    } catch (err) {
      const errMsg = err instanceof Error ? err.message : String(err);
      this.logger.warn(
        `ZaloPay query failed for paymentCode=${String(params.numericPaymentCode)}: ${errMsg}`,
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
      `ZaloPay does not require canceling pending redirect orders (paymentCode=${String(params.numericPaymentCode)}, reason=${params.reason})`,
    );
    return Promise.resolve();
  }

  buildSignedWebhookPayload(params: {
    numericPaymentCode: number;
    providerTxnId: string;
    amountMinor: number;
    orderCode: string;
  }): GatewayWebhookRequestPayload {
    const config = loadZalopayConfig();
    const now = new Date();
    const appTransId = params.providerTxnId.includes('_')
      ? params.providerTxnId
      : buildZalopayAppTransId(now, params.numericPaymentCode);

    const webhookData: ZalopayWebhookData = {
      app_id: config.appId,
      app_trans_id: appTransId,
      app_time: now.getTime(),
      app_user: 'demo_user',
      amount: params.amountMinor,
      embed_data: JSON.stringify({}),
      item: JSON.stringify([]),
      zp_trans_id: String(Date.now()),
      server_time: now.getTime(),
      channel: 38,
      merchant_user_id: 'merchant_user_01',
    };

    const dataString = JSON.stringify(webhookData);
    const mac = createHmac('sha256', config.key2)
      .update(Buffer.from(dataString, 'utf-8'))
      .digest('hex');

    const body: ZalopayWebhookPayload = {
      data: dataString,
      mac,
      type: 1,
    };

    return {
      headers: { 'content-type': 'application/json' },
      query: {},
      body: body as unknown as Record<string, unknown>,
    };
  }
}
