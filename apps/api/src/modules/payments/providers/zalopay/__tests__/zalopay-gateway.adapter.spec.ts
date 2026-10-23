import { createHmac } from 'node:crypto';

import { beforeEach, describe, expect, it, vi } from 'vitest';

import * as httpClient from '@/integrations/zalopay/zalopay-http.client.js';
import { ZalopayGatewayAdapter } from '@/modules/payments/providers/zalopay/zalopay-gateway.adapter.js';
import {
  buildZalopayAppTransId,
  createZalopayOrderMac,
  createZalopayQueryMac,
  formatZalopayDateGmt7,
  parseZalopayAppTransId,
  verifyZalopayRedirectChecksum,
  verifyZalopayWebhookMac,
} from '@/modules/payments/providers/zalopay/zalopay-signature.util.js';

describe('ZaloPay Signature & Utilities', () => {
  const key1 = 'sdngKKJmqEMzvh5QQcdD2A9XBSKUNaYn';
  const key2 = 'trMrHtvjo6myautxDUiAcYsVtaeQ8nhf';

  it('formats Date in GMT+7 yyMMdd', () => {
    const fixedUtc = new Date(Date.UTC(2026, 9, 22, 13, 0, 0)); // 2026-10-22 13:00 UTC -> 2026-10-22 20:00 GMT+7
    expect(formatZalopayDateGmt7(fixedUtc)).toBe('261022');
  });

  it('builds and parses app_trans_id correctly', () => {
    const fixedUtc = new Date(Date.UTC(2026, 9, 22, 13, 0, 0));
    const transId = buildZalopayAppTransId(fixedUtc, 10001);
    expect(transId).toBe('261022_10001');

    const paymentCode = parseZalopayAppTransId(transId);
    expect(paymentCode).toBe(10001);

    expect(parseZalopayAppTransId('261022_99999')).toBe(99999);
    expect(parseZalopayAppTransId('invalid_id')).toBe(0);
  });

  it('computes order MAC and query MAC consistently', () => {
    const orderMac = createZalopayOrderMac(
      {
        appId: 2554,
        appTransId: '261022_10001',
        appUser: 'test_user',
        amount: 50000,
        appTime: 1729600000000,
        embedData: '{}',
        item: '[]',
      },
      key1,
    );
    expect(orderMac).toBeDefined();
    expect(typeof orderMac).toBe('string');
    expect(orderMac.length).toBe(64); // SHA256 hex length

    const queryMac = createZalopayQueryMac(2554, '261022_10001', key1);
    expect(queryMac).toBeDefined();
    expect(queryMac.length).toBe(64);
  });

  it('verifies valid webhook MAC and rejects tampered data', () => {
    const dataString = JSON.stringify({
      app_id: 2554,
      app_trans_id: '261022_10001',
      amount: 50000,
    });

    const validMac = createHmac('sha256', key2)
      .update(Buffer.from(dataString, 'utf-8'))
      .digest('hex');

    expect(verifyZalopayWebhookMac(dataString, validMac, key2)).toBe(true);
    expect(verifyZalopayWebhookMac(dataString, 'bad_mac_hex_12345', key2)).toBe(false);
    expect(verifyZalopayWebhookMac('{"tampered":true}', validMac, key2)).toBe(false);
  });

  it('verifies redirect checksum from return URL', () => {
    const params: Record<string, string> = {
      appid: '2554',
      apptransid: '261022_10001',
      pmcid: '38',
      bankcode: 'ZALOPAY',
      amount: '50000',
      discountamount: '0',
      status: '1',
    };

    const signData = '2554|261022_10001|38|ZALOPAY|50000|0|1';
    const checksum = createHmac('sha256', key2)
      .update(Buffer.from(signData, 'utf-8'))
      .digest('hex');

    params['checksum'] = checksum;
    expect(verifyZalopayRedirectChecksum(params, key2)).toBe(true);

    params['amount'] = '100000'; // Tampered amount
    expect(verifyZalopayRedirectChecksum(params, key2)).toBe(false);
  });
});

describe('ZalopayGatewayAdapter', () => {
  let adapter: ZalopayGatewayAdapter;

  beforeEach(() => {
    adapter = new ZalopayGatewayAdapter();
    vi.restoreAllMocks();
  });

  it('creates payment intent with REDIRECT nextAction and order_url', async () => {
    const expiresAt = new Date(Date.now() + 15 * 60 * 1000);

    vi.spyOn(httpClient, 'requestZalopayCreateOrder').mockResolvedValue({
      return_code: 1,
      return_message: 'Giao dịch thành công',
      sub_return_code: 1,
      sub_return_message: '',
      order_url: 'https://qcgateway.zalopay.vn/openinapp?order=test123',
      zp_trans_token: 'ZP_TRANS_123',
    });

    const result = await adapter.createPaymentIntent({
      orderId: '00000000-0000-0000-0000-000000000001',
      orderCode: 'OCOP-20261022-ZALO01',
      paymentId: '00000000-0000-0000-0000-000000000002',
      numericPaymentCode: 2026102201,
      amountMinor: 50000,
      currency: 'VND',
      method: 'ZALOPAY',
      buyer: {
        id: 'user-1',
        fullName: 'Nguyen Van A',
        phone: '0901234567',
        email: 'test@ocopify.vn',
      },
      items: [
        {
          name: 'Che Shan Tuyet Ha Giang',
          quantity: 1,
          priceMinor: 50000,
        },
      ],
      returnUrl: 'http://localhost:5173/orders/OCOP-20261022-ZALO01',
      cancelUrl: 'http://localhost:5173/orders/OCOP-20261022-ZALO01',
      webhookUrl: 'http://localhost:3000/api/v1/webhooks/payments/zalopay',
      ipAddress: '127.0.0.1',
      expiresAt,
    });

    expect(result.provider).toBe('ZALOPAY');
    expect(result.nextAction.type).toBe('REDIRECT');
    if (result.nextAction.type === 'REDIRECT') {
      expect(result.nextAction.redirectUrl).toBe(
        'https://qcgateway.zalopay.vn/openinapp?order=test123',
      );
    }
  });

  it('verifies and parses webhook payload for successful payment', async () => {
    const payloadReq = adapter.buildSignedWebhookPayload({
      numericPaymentCode: 2026102201,
      providerTxnId: '261022_2026102201',
      amountMinor: 50000,
      orderCode: 'OCOP-20261022-ZALO01',
    });

    const verified = await adapter.verifyAndParseWebhook({
      headers: payloadReq.headers,
      query: {},
      body: payloadReq.body,
    });

    expect(verified.provider).toBe('ZALOPAY');
    expect(verified.eventType).toBe('PAYMENT_SUCCEEDED');
    expect(verified.numericPaymentCode).toBe(2026102201);
    expect(verified.amountMinor).toBe(50000);
    expect(verified.bankStatementDetails.counterAccountBankName).toBe('ZaloPay');
  });

  it('rejects webhook with forged signature with BadRequestException', async () => {
    const payloadReq = adapter.buildSignedWebhookPayload({
      numericPaymentCode: 2026102201,
      providerTxnId: '261022_2026102201',
      amountMinor: 50000,
      orderCode: 'OCOP-20261022-ZALO01',
    });

    // Tamper MAC
    payloadReq.body['mac'] = 'forged_mac_hex_12345';

    await expect(
      adapter.verifyAndParseWebhook({
        headers: {},
        query: {},
        body: payloadReq.body,
      }),
    ).rejects.toThrow('Chữ ký HMAC-SHA256 của ZaloPay không hợp lệ.');
  });

  it('queries transaction status via ZaloPay /v2/query API', async () => {
    vi.spyOn(httpClient, 'requestZalopayQueryTransaction').mockResolvedValue({
      return_code: 1,
      return_message: 'Giao dịch thành công',
      sub_return_code: 1,
      sub_return_message: '',
      is_processing: false,
      amount: 50000,
      zp_trans_id: 26102200001,
      server_time: 1729600000000,
    });

    const status = await adapter.queryTransaction({
      providerTxnId: '261022_2026102201',
      numericPaymentCode: 2026102201,
      amountMinor: 50000,
    });

    expect(status).not.toBeNull();
    expect(status?.eventType).toBe('PAYMENT_SUCCEEDED');
    expect(status?.providerTxnId).toBe('26102200001');
    expect(status?.amountMinor).toBe(50000);
  });
});
