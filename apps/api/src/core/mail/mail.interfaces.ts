export interface MailAttachment {
  filename: string;
  path?: string | undefined;
  content?: string | Buffer | undefined;
  cid?: string | undefined;
  contentType?: string | undefined;
}

export interface SendMailOptions {
  to: string | string[];
  subject: string;
  html: string;
  text?: string | undefined;
  from?: string | undefined;
  attachments?: MailAttachment[] | undefined;
}

export interface OtpEmailPayload {
  toEmail: string;
  recipientName: string;
  otp: string;
  ttlMinutes?: number;
}

export interface BankChangeOtpMailPayload extends OtpEmailPayload {
  bankName: string;
  /** The last four digits of the account being nominated, never more. */
  accountLast4: string;
}

/**
 * One transactional notice: vendor application accepted, rejected, or sent back
 * for more information.
 *
 * The words arrive already written and the CTA arrives as a **path**: the origin
 * is configuration, which `MailService` holds and the caller should not have to
 * be handed in order to be testable.
 */
export interface NotificationMailPayload {
  toEmail: string;
  recipientName: string;
  subject: string;
  preheader: string;
  headline: string;
  body: string;
  facts: readonly { label: string; value: string }[];
  ctaLabel: string;
  /** A path inside the SPA, starting with `/`. */
  ctaPath: string;
}

export interface OrderPlacedMailPayload {
  toEmail: string;
  recipientName: string;
  orderCode: string;
  subOrderCount: number;
  paymentMethod: string;
  grandTotalMinor: number;
  expiresAt: string;
}

export interface OrderPaidReceiptMailPayload {
  toEmail: string;
  recipientName: string;
  orderCode: string;
  amountMinor: number;
  provider: string;
  providerTxnId: string;
  ledgerTransactionRef: string;
  paidAt?: string;
}
