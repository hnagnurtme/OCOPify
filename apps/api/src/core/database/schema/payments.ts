import { sql } from 'drizzle-orm';
import {
  bigint,
  check,
  index,
  jsonb,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';

import { type CheckoutPaymentMethodCode, orders } from './orders.js';
import { users } from './users.js';

export type PaymentProviderCode = 'PAYOS' | 'VNPAY' | 'MOMO' | 'ZALOPAY';

export type PaymentStatus = 'PENDING' | 'SUCCEEDED' | 'FAILED' | 'EXPIRED' | 'CANCELLED';

export interface PaymentBankTransferSnapshot {
  bankName: string;
  accountNumber: string;
  accountHolderName: string;
  transferContent: string;
  bin?: string;
}

export interface PaymentStatementCounterparty {
  bankReferenceCode?: string;
  counterAccountBankId?: string;
  counterAccountBankName?: string;
  counterAccountNumberMasked?: string;
  counterAccountName?: string;
  virtualAccountNumber?: string;
  transferDescription?: string;
}

export const payments = pgTable(
  'payments',
  {
    id: uuid('id').primaryKey().defaultRandom(),

    orderId: uuid('order_id')
      .notNull()
      .references(() => orders.id, { onDelete: 'cascade' }),

    buyerId: uuid('buyer_id')
      .notNull()
      .references(() => users.id, { onDelete: 'restrict' }),

    numericPaymentCode: bigint('numeric_payment_code', { mode: 'number' }).notNull(), // Mã số duy nhất gửi sang cổng thanh toán cho từng lượt tạo QR/Link

    method: text('method').$type<CheckoutPaymentMethodCode>().notNull(),

    provider: text('provider').$type<PaymentProviderCode>().notNull(),

    amountMinor: bigint('amount_minor', { mode: 'number' }).notNull(),

    currency: text('currency').notNull().default('VND'),

    status: text('status').$type<PaymentStatus>().notNull().default('PENDING'),

    providerTxnId: text('provider_txn_id'),

    qrPayload: text('qr_payload'),

    qrImageUrl: text('qr_image_url'),

    redirectUrl: text('redirect_url'),

    bankTransferSnapshot: jsonb('bank_transfer_snapshot').$type<PaymentBankTransferSnapshot>(),

    // Lưu thông tin tài khoản ngân hàng của khách hàng đã chuyển tiền (nhận được từ Webhook IPN,...) để đối chiếu sao kê
    statementCounterparty: jsonb('statement_counterparty').$type<PaymentStatementCounterparty>(),

    rawInitResponse: jsonb('raw_init_response').$type<Record<string, unknown>>(),

    failureReason: text('failure_reason'),

    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    paidAt: timestamp('paid_at', { withTimezone: true }),
    cancelledAt: timestamp('cancelled_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    check('ck_payments_method', sql`${table.method} IN ('VIETQR', 'VNPAY', 'MOMO', 'ZALOPAY')`),
    check('ck_payments_provider', sql`${table.provider} IN ('PAYOS', 'VNPAY', 'MOMO', 'ZALOPAY')`),
    check(
      'ck_payments_status',
      sql`${table.status} IN ('PENDING', 'SUCCEEDED', 'FAILED', 'EXPIRED', 'CANCELLED')`,
    ),
    check('ck_payments_amount_positive', sql`${table.amountMinor} >= 0`),
    uniqueIndex('uq_payments_numeric_payment_code').on(table.numericPaymentCode),
    index('idx_payments_order_id').on(table.orderId),
    index('idx_payments_buyer_id').on(table.buyerId),
    index('idx_payments_provider_txn').on(table.provider, table.providerTxnId),
  ],
);

export type Payment = typeof payments.$inferSelect;
export type NewPayment = typeof payments.$inferInsert;
