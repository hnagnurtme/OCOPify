import { describe, expect, it } from 'vitest';

import { VnpayGatewayAdapter } from '@/modules/payments/providers/vnpay/vnpay-gateway.adapter.js';
import {
  buildVnpaySignData,
  createVnpaySignature,
  encodeVnpayParam,
  formatVnpayDateGmt7,
  normalizeIpv4Address,
  parseVnpayDateGmt7,
  verifyVnpaySignature,
} from '@/modules/payments/providers/vnpay/vnpay-signature.util.js';

describe('VNPay Signature & Utilities', () => {
  const secretKey = 'TEST_SECRET_KEY';

  it('correctly encodes parameters according to RFC 1738 (spaces to +)', () => {
    expect(encodeVnpayParam('Thanh toan don hang')).toBe('Thanh+toan+don+hang');
    expect(encodeVnpayParam('email@test.com')).toBe('email%40test.com');
  });

  it('normalizes IPv6 loopback addresses to 127.0.0.1', () => {
    expect(normalizeIpv4Address('::1')).toBe('127.0.0.1');
    expect(normalizeIpv4Address('::ffff:127.0.0.1')).toBe('127.0.0.1');
    expect(normalizeIpv4Address('localhost')).toBe('127.0.0.1');
    expect(normalizeIpv4Address('192.168.1.100')).toBe('192.168.1.100');
    expect(normalizeIpv4Address(undefined)).toBe('127.0.0.1');
  });

  it('formats Date in GMT+7 yyyyMMddHHmmss', () => {
    const fixedUtc = new Date(Date.UTC(2026, 9, 20, 17, 5, 30)); // 2026-10-20 17:05:30 UTC -> 2026-10-21 00:05:30 GMT+7
    expect(formatVnpayDateGmt7(fixedUtc)).toBe('20261021000530');
  });

  it('parses GMT+7 yyyyMMddHHmmss string back to Date', () => {
    const dateStr = '20261021000530';
    const parsed = parseVnpayDateGmt7(dateStr);
    expect(parsed.toISOString()).toBe('2026-10-20T17:05:30.000Z');
  });

  it('sorts parameters alphabetically by ASCII key and builds signData', () => {
    const params = {
      vnp_Version: '2.1.0',
      vnp_Command: 'pay',
      vnp_TmnCode: 'GDMI6QQY',
      vnp_Amount: '10000000',
    };
    const { signData } = buildVnpaySignData(params);
    expect(signData).toBe(
      'vnp_Amount=10000000&vnp_Command=pay&vnp_TmnCode=GDMI6QQY&vnp_Version=2.1.0',
    );
  });

  it('verifies valid VNPay signature and rejects forged signatures', () => {
    const params: Record<string, unknown> = {
      vnp_Amount: '10000000',
      vnp_Command: 'pay',
      vnp_TmnCode: 'GDMI6QQY',
      vnp_TxnRef: '123456',
    };
    const { signData } = buildVnpaySignData(params);
    const validHash = createVnpaySignature(signData, secretKey);

    params['vnp_SecureHash'] = validHash;
    expect(verifyVnpaySignature(params, secretKey)).toBe(true);

    params['vnp_Amount'] = '20000000'; // Tampered amount
    expect(verifyVnpaySignature(params, secretKey)).toBe(false);
  });
});

describe('VnpayGatewayAdapter', () => {
  const adapter = new VnpayGatewayAdapter();

  it('creates payment intent with REDIRECT action and signed URL', async () => {
    const expiresAt = new Date(Date.now() + 15 * 60 * 1000);
    const result = await adapter.createPaymentIntent({
      orderId: '00000000-0000-0000-0000-000000000001',
      orderCode: 'OCOP-20261021-TEST01',
      paymentId: '00000000-0000-0000-0000-000000000002',
      numericPaymentCode: 2026102101,
      amountMinor: 50000, // 50,000 VND
      currency: 'VND',
      method: 'VNPAY',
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
      returnUrl: 'http://localhost:5173/orders/OCOP-20261021-TEST01',
      cancelUrl: 'http://localhost:5173/orders/OCOP-20261021-TEST01',
      webhookUrl: 'http://localhost:3000/api/v1/webhooks/payments/vnpay',
      ipAddress: '::1',
      expiresAt,
    });

    expect(result.provider).toBe('VNPAY');
    expect(result.nextAction.type).toBe('REDIRECT');
    if (result.nextAction.type === 'REDIRECT') {
      expect(result.nextAction.redirectUrl).toContain('vnp_Amount=5000000'); // 50,000 * 100
      expect(result.nextAction.redirectUrl).toContain('vnp_TxnRef=2026102101');
      expect(result.nextAction.redirectUrl).toContain('vnp_SecureHash=');
    }
  });

  it('verifies and parses webhook payload for successful payment', async () => {
    const payloadReq = adapter.buildSignedWebhookPayload({
      numericPaymentCode: 2026102101,
      providerTxnId: '14598214',
      amountMinor: 50000,
      orderCode: 'OCOP-20261021-TEST01',
    });

    const verified = await adapter.verifyAndParseWebhook({
      headers: {},
      query: payloadReq.query,
      body: {},
    });

    expect(verified.provider).toBe('VNPAY');
    expect(verified.eventType).toBe('PAYMENT_SUCCEEDED');
    expect(verified.numericPaymentCode).toBe(2026102101);
    expect(verified.amountMinor).toBe(50000);
    expect(verified.providerTxnId).toBe('14598214');
    expect(verified.bankStatementDetails.counterAccountBankName).toBe('NCB');
  });

  it('rejects webhook with invalid signature by throwing BadRequestException', async () => {
    const payloadReq = adapter.buildSignedWebhookPayload({
      numericPaymentCode: 2026102101,
      providerTxnId: '14598214',
      amountMinor: 50000,
      orderCode: 'OCOP-20261021-TEST01',
    });

    // Tamper hash
    payloadReq.query['vnp_SecureHash'] = 'BAD_HASH_12345';

    await expect(
      adapter.verifyAndParseWebhook({
        headers: {},
        query: payloadReq.query,
        body: {},
      }),
    ).rejects.toThrow('Chữ ký HMAC-SHA512 của VNPay không hợp lệ (Code 97).');
  });
});
