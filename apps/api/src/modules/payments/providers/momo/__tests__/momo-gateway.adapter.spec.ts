import { BadRequestException } from '@nestjs/common';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import * as momoHttpClient from '@/integrations/momo/momo-http.client.js';
import type {
  MomoCreatePaymentResponse,
  MomoQueryTransactionResponse,
} from '@/integrations/momo/momo.interfaces.js';
import { MomoGatewayAdapter } from '@/modules/payments/providers/momo/momo-gateway.adapter.js';
import {
  buildCreatePaymentRawData,
  buildIpnRawData,
  buildQueryRawData,
  buildRefundRawData,
  signHmacSha256,
  verifyIpnSignature,
} from '@/modules/payments/providers/momo/momo-signature.util.js';
import type { MomoProviderConfig } from '@/modules/payments/providers/momo/momo.config.js';

describe('MoMo Signature & Utilities', () => {
  const secretKey = 'K951B6PE1waDMi640xX0huBt3CUBQUY5';
  const accessKey = 'F8BBA842ECF85';

  it('builds canonical create payment rawData in strict alphabetical order (10 fields)', () => {
    const rawData = buildCreatePaymentRawData({
      accessKey,
      amount: 50000,
      extraData: '2026102201',
      ipnUrl: 'https://api.ocop.vn/api/v1/webhooks/payments/momo',
      orderId: 'OCOP-20261022-01_2026102201',
      orderInfo: 'Thanh toan don hang OCOP-20261022-01',
      partnerCode: 'MOMO',
      redirectUrl: 'https://ocop.vn/orders/OCOP-20261022-01',
      requestId: 'REQ-12345',
      requestType: 'captureWallet',
    });

    const expected =
      `accessKey=${accessKey}` +
      '&amount=50000' +
      '&extraData=2026102201' +
      '&ipnUrl=https://api.ocop.vn/api/v1/webhooks/payments/momo' +
      '&orderId=OCOP-20261022-01_2026102201' +
      '&orderInfo=Thanh toan don hang OCOP-20261022-01' +
      '&partnerCode=MOMO' +
      '&redirectUrl=https://ocop.vn/orders/OCOP-20261022-01' +
      '&requestId=REQ-12345' +
      '&requestType=captureWallet';

    expect(rawData).toBe(expected);
  });

  it('builds canonical IPN webhook rawData in strict alphabetical order (13 fields)', () => {
    const rawData = buildIpnRawData({
      accessKey,
      amount: 50000,
      extraData: '2026102201',
      message: 'Giao dịch thành công.',
      orderId: 'OCOP-20261022-01_2026102201',
      orderInfo: 'Thanh toan don hang OCOP-20261022-01',
      orderType: 'momo_wallet',
      partnerCode: 'MOMO',
      payType: 'qr',
      requestId: 'REQ-12345',
      responseTime: 1729555200000,
      resultCode: 0,
      transId: 2983748291,
    });

    const expected =
      `accessKey=${accessKey}` +
      '&amount=50000' +
      '&extraData=2026102201' +
      '&message=Giao dịch thành công.' +
      '&orderId=OCOP-20261022-01_2026102201' +
      '&orderInfo=Thanh toan don hang OCOP-20261022-01' +
      '&orderType=momo_wallet' +
      '&partnerCode=MOMO' +
      '&payType=qr' +
      '&requestId=REQ-12345' +
      '&responseTime=1729555200000' +
      '&resultCode=0' +
      '&transId=2983748291';

    expect(rawData).toBe(expected);
  });

  it('builds canonical query rawData (4 fields)', () => {
    const rawData = buildQueryRawData({
      accessKey,
      orderId: 'OCOP-20261022-01',
      partnerCode: 'MOMO',
      requestId: 'REQ-999',
    });

    expect(rawData).toBe(
      `accessKey=${accessKey}&orderId=OCOP-20261022-01&partnerCode=MOMO&requestId=REQ-999`,
    );
  });

  it('builds canonical refund rawData (7 fields)', () => {
    const rawData = buildRefundRawData({
      accessKey,
      amount: 50000,
      description: 'Hoan tien don hang',
      orderId: 'REF-12345',
      partnerCode: 'MOMO',
      requestId: 'REQ-REF-1',
      transId: 2983748291,
    });

    expect(rawData).toBe(
      `accessKey=${accessKey}&amount=50000&description=Hoan tien don hang&orderId=REF-12345&partnerCode=MOMO&requestId=REQ-REF-1&transId=2983748291`,
    );
  });

  it('generates HMAC-SHA256 signature and verifies valid IPN payload', () => {
    const payload = {
      partnerCode: 'MOMO',
      orderId: 'OCOP-20261022-01_2026102201',
      requestId: 'REQ-12345',
      amount: 50000,
      orderInfo: 'Thanh toan don hang OCOP-20261022-01',
      orderType: 'momo_wallet',
      transId: 2983748291,
      resultCode: 0,
      message: 'Giao dịch thành công.',
      payType: 'qr',
      responseTime: 1729555200000,
      extraData: '2026102201',
      signature: '',
    };

    const rawData = buildIpnRawData({ ...payload, accessKey });
    payload.signature = signHmacSha256(rawData, secretKey);

    expect(verifyIpnSignature(payload, accessKey, secretKey)).toBe(true);

    // Tampered payload fails verification
    const tamperedPayload = { ...payload, amount: 999999 };
    expect(verifyIpnSignature(tamperedPayload, accessKey, secretKey)).toBe(false);
  });
});

describe('MomoGatewayAdapter', () => {
  let adapter: MomoGatewayAdapter;
  const mockConfig: MomoProviderConfig = {
    partnerCode: 'MOMO',
    accessKey: 'F8BBA842ECF85',
    secretKey: 'K951B6PE1waDMi640xX0huBt3CUBQUY5',
    apiEndpoint: 'https://test-payment.momo.vn',
    partnerName: 'OCOPify',
    storeId: 'OCOPifyStore',
    hasMerchantCredentials: true,
  };

  beforeEach(() => {
    vi.restoreAllMocks();
    adapter = new MomoGatewayAdapter(mockConfig);
  });

  it('creates payment intent successfully and returns REDIRECT nextAction with payUrl', async () => {
    const mockResponse: MomoCreatePaymentResponse = {
      partnerCode: 'MOMO',
      orderId: 'OCOP-20261022-TEST01_2026102201',
      requestId: 'REQ-1',
      amount: 75000,
      responseTime: 1729555200000,
      message: 'Thành công.',
      resultCode: 0,
      payUrl: 'https://test-payment.momo.vn/v2/gateway/pay?s=test_session_token_123',
      deeplink: 'momo://?action=payWithApp&s=test_session_token_123',
      qrCodeUrl: 'https://test-payment.momo.vn/qr?s=test_session_token_123',
    };

    const requestSpy = vi
      .spyOn(momoHttpClient, 'requestMomoCreatePayment')
      .mockResolvedValue(mockResponse);

    const expiresAt = new Date(Date.now() + 15 * 60 * 1000);
    const result = await adapter.createPaymentIntent({
      orderId: '00000000-0000-0000-0000-000000000001',
      orderCode: 'OCOP-20261022-TEST01',
      paymentId: '00000000-0000-0000-0000-000000000002',
      numericPaymentCode: 2026102201,
      amountMinor: 75000,
      currency: 'VND',
      method: 'MOMO',
      buyer: {
        id: 'user-1',
        fullName: 'Le Thi B',
        phone: '0987654321',
        email: 'lethib@ocopify.vn',
      },
      items: [
        {
          name: 'Nuoc mam Phu Quoc truyen thong',
          quantity: 1,
          priceMinor: 75000,
        },
      ],
      returnUrl: 'http://localhost:5173/orders/OCOP-20261022-TEST01',
      cancelUrl: 'http://localhost:5173/orders/OCOP-20261022-TEST01',
      webhookUrl: 'http://localhost:3000/api/v1/webhooks/payments/momo',
      ipAddress: '127.0.0.1',
      expiresAt,
    });

    expect(requestSpy).toHaveBeenCalledTimes(1);
    expect(result.provider).toBe('MOMO');
    expect(result.redirectUrl).toBe(
      'https://test-payment.momo.vn/v2/gateway/pay?s=test_session_token_123',
    );
    expect(result.nextAction.type).toBe('REDIRECT');
    if (result.nextAction.type === 'REDIRECT') {
      expect(result.nextAction.redirectUrl).toBe(
        'https://test-payment.momo.vn/v2/gateway/pay?s=test_session_token_123',
      );
    }
  });

  it('throws BadGatewayException when MoMo API returns non-zero resultCode', async () => {
    vi.spyOn(momoHttpClient, 'requestMomoCreatePayment').mockResolvedValue({
      partnerCode: 'MOMO',
      orderId: 'OCOP-20261022-TEST01_2026102201',
      requestId: 'REQ-1',
      amount: 75000,
      responseTime: 1729555200000,
      message: 'Access denied / Invalid Partner Code',
      resultCode: 99,
    });

    await expect(
      adapter.createPaymentIntent({
        orderId: '00000000-0000-0000-0000-000000000001',
        orderCode: 'OCOP-20261022-TEST01',
        paymentId: '00000000-0000-0000-0000-000000000002',
        numericPaymentCode: 2026102201,
        amountMinor: 75000,
        currency: 'VND',
        method: 'MOMO',
        buyer: {
          id: 'user-1',
          fullName: 'Le Thi B',
          phone: '0987654321',
        },
        items: [],
        returnUrl: 'http://localhost:5173/orders/OCOP-20261022-TEST01',
        cancelUrl: 'http://localhost:5173/orders/OCOP-20261022-TEST01',
        webhookUrl: 'http://localhost:3000/api/v1/webhooks/payments/momo',
        ipAddress: '127.0.0.1',
        expiresAt: new Date(),
      }),
    ).rejects.toThrow('MoMo tạo giao dịch thất bại: [99]');
  });

  it('verifies and parses valid IPN webhook payload (PAYMENT_SUCCEEDED)', async () => {
    const payloadReq = adapter.buildSignedWebhookPayload({
      numericPaymentCode: 2026102201,
      providerTxnId: '9876543210',
      amountMinor: 75000,
      orderCode: 'OCOP-20261022-TEST01',
    });

    const verified = await adapter.verifyAndParseWebhook({
      headers: payloadReq.headers,
      query: payloadReq.query,
      body: payloadReq.body,
    });

    expect(verified.provider).toBe('MOMO');
    expect(verified.eventType).toBe('PAYMENT_SUCCEEDED');
    expect(verified.numericPaymentCode).toBe(2026102201);
    expect(verified.amountMinor).toBe(75000);
    expect(verified.providerTxnId).toBe('9876543210');
    expect(verified.externalEventId).toBe('momo:9876543210');
    expect(verified.bankStatementDetails.counterAccountBankName).toBe('VÍ ĐIỆN TỬ MOMO');
  });

  it('verifies IPN webhook payload when customer cancels payment (PAYMENT_FAILED)', async () => {
    const payloadReq = adapter.buildSignedWebhookPayload({
      numericPaymentCode: 2026102201,
      providerTxnId: '9876543210',
      amountMinor: 75000,
      orderCode: 'OCOP-20261022-TEST01',
    });

    // Simulate user cancellation (MoMo resultCode 1006)
    const body = payloadReq.body;
    body['resultCode'] = 1006;
    body['message'] = 'Giao dịch bị hủy bởi người dùng.';

    // Re-sign with updated fields
    const rawData = buildIpnRawData({
      accessKey: mockConfig.accessKey,
      amount: 75000,
      extraData: String(body['extraData']),
      message: String(body['message']),
      orderId: String(body['orderId']),
      orderInfo: String(body['orderInfo']),
      orderType: String(body['orderType']),
      partnerCode: mockConfig.partnerCode,
      payType: String(body['payType']),
      requestId: String(body['requestId']),
      responseTime: Number(body['responseTime']),
      resultCode: 1006,
      transId: Number(body['transId']),
    });
    body['signature'] = signHmacSha256(rawData, mockConfig.secretKey);

    const verified = await adapter.verifyAndParseWebhook({
      headers: payloadReq.headers,
      query: {},
      body,
    });

    expect(verified.provider).toBe('MOMO');
    expect(verified.eventType).toBe('PAYMENT_FAILED');
    expect(verified.numericPaymentCode).toBe(2026102201);
  });

  it('rejects IPN webhook with invalid signature with BadRequestException', async () => {
    const payloadReq = adapter.buildSignedWebhookPayload({
      numericPaymentCode: 2026102201,
      providerTxnId: '9876543210',
      amountMinor: 75000,
      orderCode: 'OCOP-20261022-TEST01',
    });

    payloadReq.body['signature'] = 'FORGED_SIGNATURE_999';

    await expect(
      adapter.verifyAndParseWebhook({
        headers: {},
        query: {},
        body: payloadReq.body,
      }),
    ).rejects.toThrow(BadRequestException);
  });

  it('queries transaction status via MoMo query API', async () => {
    const mockQueryResponse: MomoQueryTransactionResponse = {
      partnerCode: 'MOMO',
      orderId: 'OCOP-20261022-TEST01_2026102201',
      requestId: 'REQ-QUERY-1',
      amount: 75000,
      transId: 9876543210,
      payType: 'qr',
      resultCode: 0,
      message: 'Giao dịch thành công.',
      responseTime: 1729555200000,
    };

    vi.spyOn(momoHttpClient, 'requestMomoQueryTransaction').mockResolvedValue(mockQueryResponse);

    const queryResult = await adapter.queryTransaction({
      providerTxnId: 'OCOP-20261022-TEST01_2026102201',
      numericPaymentCode: 2026102201,
      amountMinor: 75000,
    });

    expect(queryResult).not.toBeNull();
    expect(queryResult?.provider).toBe('MOMO');
    expect(queryResult?.eventType).toBe('PAYMENT_SUCCEEDED');
    expect(queryResult?.numericPaymentCode).toBe(2026102201);
    expect(queryResult?.amountMinor).toBe(75000);
  });

  it('returns null on query transaction when query API fails or returns null', async () => {
    vi.spyOn(momoHttpClient, 'requestMomoQueryTransaction').mockResolvedValue(null);

    const queryResult = await adapter.queryTransaction({
      providerTxnId: 'OCOP-20261022-TEST01_2026102201',
      numericPaymentCode: 2026102201,
      amountMinor: 75000,
    });

    expect(queryResult).toBeNull();
  });

  it('cancels payment intent cleanly as no-op', async () => {
    await expect(
      adapter.cancelPaymentIntent({
        providerTxnId: 'OCOP-20261022-TEST01_2026102201',
        numericPaymentCode: 2026102201,
        reason: 'Buyer closed window',
      }),
    ).resolves.toBeUndefined();
  });
});
