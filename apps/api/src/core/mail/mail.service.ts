import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import { Inject, Injectable, Logger } from '@nestjs/common';
import nodemailer, { type Transporter } from 'nodemailer';

import { AppConfig } from '@/config/index.js';

import type {
  MailAttachment,
  NotificationMailPayload,
  OrderPaidReceiptMailPayload,
  OrderPlacedMailPayload,
  OtpEmailPayload,
  SendMailOptions,
} from './mail.interfaces.js';

const DEFAULT_OTP_TTL_MINUTES = 5;

/** Placeholders whose value is already HTML and must not be escaped again. */
const RAW_PLACEHOLDERS = new Set([
  'content',
  'logoBlock',
  'supportBlock',
  'otpCells',
  /* Already-built HTML, with every value escaped before it was joined. */
  'factRows',
  'brandColor',
  'backgroundUrl',
]);

/**
 * Values interpolated into a template come from user input — `recipientName` is
 * the full name somebody typed at registration. Without this, a display name of
 * `<script>` travels into the recipient's inbox, and a name containing `</p>`
 * silently breaks the layout of every mail that account ever receives.
 */
function escapeHtml(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

@Injectable()
export class MailService {
  private readonly logger = new Logger(MailService.name);
  private transporter: Transporter | undefined;

  private readonly templateCache = new Map<string, string>();

  private readonly templatesDir = resolve(import.meta.dirname, 'templates');
  private readonly assetsDir = resolve(import.meta.dirname, 'assets');

  constructor(@Inject(AppConfig) private readonly config: AppConfig) {
    this.initTransporter();
  }

  private initTransporter(): void {
    const { smtp } = this.config;

    if (!smtp.user || !smtp.pass) {
      this.logger.warn(
        'SMTP_USER or SMTP_PASS is not configured. The OTP code will be logged to the console instead of being sent.',
      );
      return;
    }

    this.transporter = nodemailer.createTransport({
      host: smtp.host,
      port: smtp.port,
      secure: smtp.secure,
      auth: {
        user: smtp.user,
        pass: smtp.pass,
      },
    });
  }

  /**
   * Send email general method
   */
  async sendMail(options: SendMailOptions): Promise<boolean> {
    const { smtp } = this.config;
    const fromAddress = options.from ?? smtp.from;
    const recipientStr = Array.isArray(options.to) ? options.to.join(', ') : options.to;

    if (!this.transporter) {
      this.logger.log(`[Mail DEV MOCK] Send to [${recipientStr}] | Title: "${options.subject}"`);
      return true;
    }

    try {
      await this.transporter.sendMail({
        from: fromAddress,
        to: options.to,
        subject: options.subject,
        html: options.html,
        text: options.text,
        attachments: options.attachments,
      });

      this.logger.log(`Email sent successfully to [${recipientStr}]`);
      return true;
    } catch (error) {
      this.logger.error(`Failed to send email to [${recipientStr}]: ${String(error)}`);
      return false;
    }
  }

  /** Alias for backward compatibility */
  async sendEmail(options: SendMailOptions): Promise<boolean> {
    return this.sendMail(options);
  }

  /**
   * Send registration verification OTP email
   */
  async sendOtpMail(payload: OtpEmailPayload): Promise<void> {
    const { toEmail, recipientName, otp, ttlMinutes = DEFAULT_OTP_TTL_MINUTES } = payload;
    const appName = this.config.appName;

    this.logOtpInDevelopment('REGISTER-OTP', toEmail, otp, ttlMinutes);

    const subject = `[${appName}] Mã xác thực tài khoản của bạn: ${otp}`;

    const html = this.renderWithLayout(
      'otp-verification.html',
      {
        recipientName,
        otp,
        appName,
        ttlMinutes: ttlMinutes.toString(),
        otpCells: renderOtpCells(otp),
      },
      { subject, preheader: `Mã hết hạn sau ${String(ttlMinutes)} phút.` },
    );

    await this.sendMail({
      to: toEmail,
      subject,
      html,
      text: `Mã xác thực tài khoản ${appName} của bạn là ${otp}. Mã hết hạn sau ${String(ttlMinutes)} phút. Không chia sẻ mã này với bất kỳ ai.`,
      attachments: this.logoAttachment(),
    });
  }

  /**
   * Send reset password OTP email
   */
  async sendResetPasswordMail(payload: OtpEmailPayload): Promise<void> {
    const { toEmail, recipientName, otp, ttlMinutes = DEFAULT_OTP_TTL_MINUTES } = payload;
    const appName = this.config.appName;

    this.logOtpInDevelopment('RESET-PASSWORD', toEmail, otp, ttlMinutes);

    const subject = `[${appName}] Mã xác thực đặt lại mật khẩu: ${otp}`;

    const html = this.renderWithLayout(
      'reset-password.html',
      {
        recipientName,
        otp,
        appName,
        ttlMinutes: ttlMinutes.toString(),
        otpCells: renderOtpCells(otp),
      },
      { subject, preheader: `Mã hết hạn sau ${String(ttlMinutes)} phút.` },
    );

    await this.sendMail({
      to: toEmail,
      subject,
      html,
      text: `Mã đặt lại mật khẩu ${appName} của bạn là ${otp}. Mã hết hạn sau ${String(ttlMinutes)} phút. Nếu bạn không yêu cầu, hãy bỏ qua email này.`,
      attachments: this.logoAttachment(),
    });
  }

  /**
   * One template for every transactional notice, so changing the button's
   * colour is one edit rather than one per outcome. The deep link is built here
   * because `webOrigin` is configuration: the caller hands over
   * `/vendor/apply/status` and this is where it becomes a URL.
   */
  async sendNotificationMail(payload: NotificationMailPayload): Promise<boolean> {
    const ctaUrl = `${this.config.webOrigin}${payload.ctaPath}`;

    const html = this.renderWithLayout(
      'notification.html',
      {
        recipientName: payload.recipientName,
        headline: payload.headline,
        body: payload.body,
        factRows: renderFactRows(payload.facts),
        ctaLabel: payload.ctaLabel,
        ctaUrl,
      },
      { subject: payload.subject, preheader: payload.preheader },
    );

    const factLines = payload.facts.map((fact) => `${fact.label}: ${fact.value}`).join('\n');

    return this.sendMail({
      to: payload.toEmail,
      subject: payload.subject,
      html,
      /* The plain-text part carries the whole URL: a text client has no button. */
      text: `${payload.headline}\n\n${payload.body}\n\n${factLines}\n\n${payload.ctaLabel}: ${ctaUrl}`,
      attachments: this.logoAttachment(),
    });
  }

  /**
   * Send order placed confirmation email (with 15-minute stock reservation)
   */
  async sendOrderPlacedMail(payload: OrderPlacedMailPayload): Promise<boolean> {
    const ctaUrl = `${this.config.webOrigin}/orders/${payload.orderCode}`;
    const subject = `[${this.config.appName}] Xác nhận đơn hàng #${payload.orderCode} (Giữ kho 15 phút)`;
    const preheader = `Đơn hàng #${payload.orderCode} đang được giữ tồn kho riêng trong 15 phút.`;
    const grandTotal = `${payload.grandTotalMinor.toLocaleString('vi-VN')} ₫`;
    const expiresAt = new Date(payload.expiresAt).toLocaleTimeString('vi-VN', {
      hour: '2-digit',
      minute: '2-digit',
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
    });

    const html = this.renderWithLayout(
      'order-placed.html',
      {
        recipientName: payload.recipientName,
        orderCode: payload.orderCode,
        subOrderCount: payload.subOrderCount.toString(),
        paymentMethod: payload.paymentMethod,
        expiresAt,
        grandTotal,
        ctaUrl,
      },
      { subject, preheader },
    );

    return this.sendMail({
      to: payload.toEmail,
      subject,
      html,
      text: `Xác nhận đơn hàng #${payload.orderCode}\n\nXin chào ${payload.recipientName},\nĐơn hàng #${payload.orderCode} gồm ${String(payload.subOrderCount)} kiện hàng HTX đang được giữ tồn kho trong 15 phút (hết hạn lúc ${expiresAt}).\nTổng thanh toán: ${grandTotal}\n\nVui lòng hoàn tất thanh toán tại: ${ctaUrl}`,
      attachments: this.logoAttachment(),
    });
  }

  /**
   * Send payment receipt email (funds held in Escrow protection)
   */
  async sendOrderPaidReceiptMail(payload: OrderPaidReceiptMailPayload): Promise<boolean> {
    const ctaUrl = `${this.config.webOrigin}/orders/${payload.orderCode}`;
    const subject = `[${this.config.appName}] Biên lai thanh toán thành công đơn hàng #${payload.orderCode}`;
    const preheader = `Khoản thanh toán ${payload.amountMinor.toLocaleString('vi-VN')} ₫ đã vào Quỹ bảo vệ Escrow.`;
    const amount = `${payload.amountMinor.toLocaleString('vi-VN')} ₫`;
    const paidAt = payload.paidAt
      ? new Date(payload.paidAt).toLocaleTimeString('vi-VN', {
          hour: '2-digit',
          minute: '2-digit',
          day: '2-digit',
          month: '2-digit',
          year: 'numeric',
        })
      : new Date().toLocaleTimeString('vi-VN');

    const html = this.renderWithLayout(
      'order-paid-receipt.html',
      {
        recipientName: payload.recipientName,
        orderCode: payload.orderCode,
        amount,
        provider: payload.provider,
        providerTxnId: payload.providerTxnId,
        ledgerTransactionRef: payload.ledgerTransactionRef,
        paidAt,
        ctaUrl,
      },
      { subject, preheader },
    );

    return this.sendMail({
      to: payload.toEmail,
      subject,
      html,
      text: `Biên lai thanh toán thành công #${payload.orderCode}\n\nXin chào ${payload.recipientName},\nKhoản thanh toán ${amount} của bạn qua ${payload.provider} (Mã GD: ${payload.providerTxnId}) đã được hạch toán vào Quỹ bảo vệ Escrow.\n\nTheo dõi lộ trình kiện hàng tại: ${ctaUrl}`,
      attachments: this.logoAttachment(),
    });
  }

  /**
   * The code is a credential. It goes to the log only when no SMTP transport
   * exists at all — which is local development, where the alternative is that
   * registration cannot be completed. Anywhere that really sends mail, printing
   * it would hand every account to anyone who can read the logs
   * (docs/rules/07-security.md section A).
   */
  private logOtpInDevelopment(
    label: string,
    toEmail: string,
    otp: string,
    ttlMinutes: number,
  ): void {
    if (this.transporter) return;

    this.logger.debug(
      `[Mail DEV MOCK ${label}] OTP for [${toEmail}]: ${otp} (expires in ${String(ttlMinutes)} min)`,
    );
  }

  /** Renders a content template, then drops the result into the shared frame. */
  private renderWithLayout(
    fileName: string,
    variables: Record<string, string>,
    meta: { subject: string; preheader: string },
  ): string {
    const brand = this.config.mailBrand;
    const content = this.renderTemplateFromFile(fileName, variables);

    return this.renderTemplateFromFile('_layout.html', {
      content,
      subject: meta.subject,
      preheader: meta.preheader,
      appName: this.config.appName,
      year: new Date().getFullYear().toString(),
      brandColor: '#ffffff',
      backgroundUrl: '',
      logoBlock: renderLogoBlock(this.logoSrc(brand.logoUrl), this.config.appName),
      supportBlock: renderSupportBlock(brand.supportEmail),
    });
  }

  private renderTemplateFromFile(fileName: string, variables: Record<string, string>): string {
    let template = this.templateCache.get(fileName);

    if (template === undefined) {
      const templatePath = resolve(this.templatesDir, fileName);
      if (existsSync(templatePath)) {
        template = readFileSync(templatePath, 'utf8');
        this.templateCache.set(fileName, template);
      } else {
        this.logger.error(`Not found template file at [${templatePath}]`);
        template = `<p>Xin chào {{recipientName}}, mã xác thực của bạn là: <strong>{{otp}}</strong></p>`;
      }
    }

    let rendered = template;
    for (const [key, value] of Object.entries(variables)) {
      rendered = rendered.replaceAll(
        `{{${key}}}`,
        RAW_PLACEHOLDERS.has(key) ? value : escapeHtml(value),
      );
    }
    return rendered;
  }

  /**
   * A configured URL wins; otherwise default to the hosted CDN image so emails
   * display the logo without attaching downloadable files in Gmail.
   */
  private logoSrc(configuredUrl: string | undefined): string | undefined {
    if (configuredUrl !== undefined) return configuredUrl;
    return 'https://res.cloudinary.com/dks1edqey/image/upload/v1792158529/logo_OCOPify_2_r1su31.png';
  }

  private logoPath(): string {
    return resolve(this.assetsDir, 'logo-ocopify.png');
  }

  private logoAttachment(): MailAttachment[] | undefined {
    // When using a hosted CDN URL, we never attach a physical file to the message.
    // This avoids Gmail showing an attachment card/clip at the bottom of the mail.
    return undefined;
  }
}

/** Digit boxes: one bordered cell per character of the code. */
function renderOtpCells(otp: string): string {
  // Array.from with an index callback: the code is ASCII digits, but the spread
  // form trips the no-misused-spread rule and would split surrogate pairs.
  return Array.from(otp, (digit) => digit)
    .map(
      (digit) =>
        `<td style="padding: 0 6px 0 0"><div style="width: 44px; height: 52px; line-height: 52px; text-align: center; background-color: #eef3f0; border: 1px solid #dfe7e2; border-radius: 8px; font-size: 24px; font-weight: 700; color: #212823">${escapeHtml(digit)}</div></td>`,
    )
    .join('');
}

/**
 * The header band. A table rather than flexbox, because Outlook renders with
 * Word. The alt text is the product name, so a client that blocks images still
 * shows the brand instead of the word "image".
 */
function renderLogoBlock(logoSrc: string | undefined, appName: string): string {
  const name = escapeHtml(appName);

  if (logoSrc === undefined) {
    return `<span style="font-size: 22px; font-weight: 800; color: #1E4D2B; letter-spacing: -0.5px">🌿 ${name}</span>`;
  }

  return `<img src="${escapeHtml(logoSrc)}" alt="${name}" height="48" style="height: 48px; width: auto; display: block; border: 0;" />`;
}

function renderSupportBlock(supportEmail: string | undefined): string {
  if (supportEmail === undefined) return '';

  const address = escapeHtml(supportEmail);
  return `<div style="margin-bottom: 4px">Cần hỗ trợ? <a href="mailto:${address}" style="color: #566159">${address}</a></div>`;
}

/** The facts table: one row per fact, both halves escaped before they are joined. */
function renderFactRows(facts: readonly { label: string; value: string }[]): string {
  return facts
    .map(
      (fact) =>
        `<tr><td style="padding: 4px 16px 4px 0; color: #566159">${escapeHtml(fact.label)}</td><td style="padding: 4px 0"><strong>${escapeHtml(fact.value)}</strong></td></tr>`,
    )
    .join('');
}
