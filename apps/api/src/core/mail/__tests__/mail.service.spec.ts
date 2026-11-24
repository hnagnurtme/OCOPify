import { Logger } from '@nestjs/common';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { AppConfig } from '@/config/index.js';
import { MailService } from '@/core/mail/mail.service.js';

interface ConfigOverrides {
  mailBrand?: AppConfig['mailBrand'];
  smtp?: AppConfig['smtp'];
}

function makeConfig(overrides: ConfigOverrides = {}): AppConfig {
  return {
    appName: 'OCOPify',
    smtp: {
      host: 'smtp.example.com',
      port: 465,
      secure: true,
      // Blank credentials keep the transporter undefined, so nothing is sent.
      user: '',
      pass: '',
      from: 'OCOPify <no-reply@ocopify.vn>',
    },
    mailBrand: {
      logoUrl: undefined,
      supportEmail: undefined,
    },
    webOrigin: 'https://ocopify.vn',
    ...overrides,
  } as unknown as AppConfig;
}

interface Sent {
  html: string;
  subject: string;
  text: string | undefined;
}

/** Captures what would have been sent, without touching nodemailer. */
function capture(service: MailService): Sent[] {
  const sent: Sent[] = [];
  vi.spyOn(service, 'sendMail').mockImplementation((options) => {
    sent.push({ html: options.html, subject: options.subject, text: options.text });
    return Promise.resolve(true);
  });
  return sent;
}

describe('MailService', () => {
  let service: MailService;
  let sent: Sent[];

  beforeEach(() => {
    service = new MailService(makeConfig());
    sent = capture(service);
  });

  describe('rendering', () => {
    it('drops the content template into the shared layout', async () => {
      await service.sendOtpMail({
        toEmail: 'htx@example.test',
        recipientName: 'An',
        otp: '123456',
      });

      const { html } = sent[0] ?? { html: '' };
      // From _layout.html, not from the content template.
      expect(html).toContain('<!doctype html>');
      expect(html).toContain('OCOPify');
      // From otp-verification.html.
      expect(html).toContain('123456');
    });

    it('renders one bordered cell per digit of the code', async () => {
      await service.sendOtpMail({
        toEmail: 'htx@example.test',
        recipientName: 'An',
        otp: '246813',
      });

      const { html } = sent[0] ?? { html: '' };
      const cells = html.match(/<td style="padding: 0 6px 0 0">/gu) ?? [];
      expect(cells).toHaveLength(6);
    });

    it('carries a preheader so the inbox list does not borrow the body', async () => {
      await service.sendOtpMail({
        toEmail: 'htx@example.test',
        recipientName: 'An',
        otp: '123456',
        ttlMinutes: 7,
      });

      expect(sent[0]?.html).toContain('Mã hết hạn sau 7 phút.');
    });

    it('sends a plain-text alternative beside the HTML', async () => {
      await service.sendResetPasswordMail({
        toEmail: 'htx@example.test',
        recipientName: 'An',
        otp: '123456',
      });

      expect(sent[0]?.text).toContain('123456');
    });

    it('leaves out the support line when no address is configured', async () => {
      await service.sendOtpMail({
        toEmail: 'htx@example.test',
        recipientName: 'An',
        otp: '123456',
      });

      expect(sent[0]?.html).not.toContain('Cần hỗ trợ?');
    });

    it('prints the support line as a mailto link when one is configured', async () => {
      const configured = new MailService(
        makeConfig({ mailBrand: { logoUrl: undefined, supportEmail: 'support@ocopify.vn' } }),
      );
      const captured = capture(configured);

      await configured.sendOtpMail({
        toEmail: 'htx@example.test',
        recipientName: 'An',
        otp: '123456',
      });

      expect(captured[0]?.html).toContain('mailto:support@ocopify.vn');
    });
  });

  /*
   * `recipientName` is a full name somebody typed at registration. Unescaped, a
   * name of `<script>` travels into an inbox, and a name containing `</p>`
   * breaks the layout of every mail that account receives.
   */
  describe('escaping', () => {
    it('escapes a display name before it reaches the template', async () => {
      await service.sendOtpMail({
        toEmail: 'htx@example.test',
        recipientName: '<script>alert(1)</script>',
        otp: '123456',
      });

      const { html } = sent[0] ?? { html: '' };
      expect(html).not.toContain('<script>');
      expect(html).toContain('&lt;script&gt;');
    });

    it('escapes both halves of every fact row', async () => {
      await service.sendNotificationMail({
        toEmail: 'htx@example.test',
        recipientName: 'An',
        subject: 'Hồ sơ đã được phê duyệt',
        preheader: 'Gian hàng của bạn đã mở',
        headline: 'Hồ sơ đã được phê duyệt',
        body: 'Gian hàng đã sẵn sàng.',
        facts: [{ label: '<b>Tên</b>', value: '<i>HTX A</i>' }],
        ctaLabel: 'Mở gian hàng',
        ctaPath: '/vendor',
      });

      const { html } = sent[0] ?? { html: '' };
      expect(html).not.toContain('<b>Tên</b>');
      expect(html).toContain('&lt;b&gt;Tên&lt;/b&gt;');
      expect(html).toContain('&lt;i&gt;HTX A&lt;/i&gt;');
    });

    it('does not double-escape the HTML the service itself built', async () => {
      await service.sendOtpMail({
        toEmail: 'htx@example.test',
        recipientName: 'An',
        otp: '123456',
      });

      // The digit cells are raw HTML on the allowlist; escaping them twice
      // would print the markup instead of rendering it.
      expect(sent[0]?.html).not.toContain('&lt;td style=');
    });
  });

  describe('notification mail', () => {
    it('turns the CTA path into a URL on the configured origin', async () => {
      await service.sendNotificationMail({
        toEmail: 'htx@example.test',
        recipientName: 'An',
        subject: 'Cần bổ sung thông tin',
        preheader: 'Một vài giấy tờ cần chỉnh lại',
        headline: 'Cần bổ sung thông tin',
        body: 'Vui lòng cập nhật hồ sơ.',
        facts: [],
        ctaLabel: 'Bổ sung hồ sơ',
        ctaPath: '/vendor/apply?step=2',
      });

      const { html, text } = sent[0] ?? { html: '', text: '' };
      expect(html).toContain('https://ocopify.vn/vendor/apply?step=2');
      // A text client has no button, so the URL has to be in the body.
      expect(text).toContain('https://ocopify.vn/vendor/apply?step=2');
    });

    it('renders order placed email with 15-minute stock reservation and deep link', async () => {
      await service.sendOrderPlacedMail({
        toEmail: 'buyer@example.test',
        recipientName: 'Nguyễn Văn A',
        orderCode: 'OCOP-20261020-804937',
        subOrderCount: 2,
        paymentMethod: 'VIETQR',
        grandTotalMinor: 1574000,
        expiresAt: new Date(Date.now() + 15 * 60 * 1000).toISOString(),
      });

      const { html, subject } = sent[0] ?? { html: '', subject: '' };
      expect(subject).toContain('OCOP-20261020-804937');
      expect(html).toContain('Xác nhận đơn hàng #OCOP-20261020-804937');
      expect(html).toContain('Nguyễn Văn A');
      expect(html).toContain('1.574.000 ₫');
      expect(html).toContain('2 kiện hàng');
      expect(html).toContain('https://ocopify.vn/orders/OCOP-20261020-804937');
    });

    it('renders order payment receipt email with concise order info and deep link', async () => {
      await service.sendOrderPaidReceiptMail({
        toEmail: 'buyer@example.test',
        recipientName: 'Nguyễn Văn A',
        orderCode: 'OCOP-20261020-804937',
        amountMinor: 1574000,
        provider: 'PAYOS',
        providerTxnId: 'txn-123456',
        ledgerTransactionRef: 'LEDGER-001',
      });

      const { html, subject } = sent[0] ?? { html: '', subject: '' };
      expect(subject).toContain('Biên lai thanh toán thành công đơn hàng #OCOP-20261020-804937');
      expect(html).toContain('Thanh toán thành công đơn hàng #OCOP-20261020-804937');
      expect(html).toContain('1.574.000 ₫');
      expect(html).toContain('PAYOS');
      expect(html).toContain('https://ocopify.vn/orders/OCOP-20261020-804937');
    });
  });

  /*
   * The OTP is a credential. It may reach the log only when there is no SMTP
   * transport at all — local development, where the alternative is that
   * registration cannot be completed.
   */
  describe('OTP logging', () => {
    it('logs the code at debug level when no transport is configured', async () => {
      // The prototype, not the instance: `logger` is private, and a spy there
      // would only compile by widening the service's own type.
      const debug = vi.spyOn(Logger.prototype, 'debug').mockImplementation(() => undefined);

      await service.sendOtpMail({
        toEmail: 'htx@example.test',
        recipientName: 'An',
        otp: '123456',
      });

      expect(debug).toHaveBeenCalledWith(expect.stringContaining('123456'));
    });

    it('never logs the code once a transport exists', async () => {
      /*
       * Real credentials, so `initTransporter` builds the transport and the
       * service takes the production branch. `createTransport` opens no socket
       * until something is sent, and `sendMail` is stubbed below, so nothing
       * leaves the test.
       */
      const configured = new MailService(
        makeConfig({
          smtp: {
            host: 'smtp.example.com',
            port: 465,
            secure: true,
            user: 'mailer',
            pass: 'secret',
            from: 'OCOPify <no-reply@ocopify.vn>',
          },
        }),
      );
      capture(configured);

      const debug = vi.spyOn(Logger.prototype, 'debug').mockImplementation(() => undefined);
      const log = vi.spyOn(Logger.prototype, 'log').mockImplementation(() => undefined);

      await configured.sendOtpMail({
        toEmail: 'htx@example.test',
        recipientName: 'An',
        otp: '123456',
      });

      for (const spy of [debug, log]) {
        for (const call of spy.mock.calls) {
          expect(JSON.stringify(call)).not.toContain('123456');
        }
      }
    });
  });
});

describe('MailService logging', () => {
  /**
   * Logs are shipped to Grafana Cloud (DR-0059), so a recipient address must
   * never appear in them whole.
   */
  it('masks every recipient address it logs', async () => {
    const service = new MailService(makeConfig());
    const log = vi.spyOn(Logger.prototype, 'log').mockImplementation(() => undefined);

    await service.sendMail({
      to: ['tranvana@gmail.com', 'b@ocopify.vn'],
      subject: 'Hi',
      html: '<p>Hi</p>',
    });

    const line = String(log.mock.calls[0]?.[0]);
    expect(line).toContain('tr*****@gmail.com');
    expect(line).toContain('b*****@ocopify.vn');
    expect(line).not.toContain('tranvana');
    log.mockRestore();
  });
});
