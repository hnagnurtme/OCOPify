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

import { carts } from './carts.js';
import { platformVouchers } from './platform-vouchers.js';
import { users } from './users.js';

export type OrderStatus =
  | 'PENDING_PAYMENT'
  | 'PAID'
  | 'PROCESSING'
  | 'PARTIALLY_COMPLETED'
  | 'COMPLETED'
  | 'CANCELLED'
  | 'REFUNDED';

export type CheckoutPaymentMethodCode = 'VIETQR' | 'VNPAY' | 'MOMO' | 'ZALOPAY' | 'COD';

export interface OrderDeliveryAddressSnapshot {
  addressId: string;
  recipientName: string;
  recipientPhone: string;
  addressLine: string;
  wardCode: string;
  wardName: string;
  districtName?: string | null;
  provinceCode: string;
  provinceName: string;
  fullAddressText: string;
}

export const orders = pgTable(
  'orders',
  {
    id: uuid('id').primaryKey().defaultRandom(),

    orderCode: text('order_code').notNull(),

    numericOrderCode: bigint('numeric_order_code', { mode: 'number' }).notNull(),

    buyerId: uuid('buyer_id')
      .notNull()
      .references(() => users.id, { onDelete: 'restrict' }),

    cartId: uuid('cart_id').references(() => carts.id, { onDelete: 'set null' }),

    idempotencyKey: text('idempotency_key').notNull(),

    status: text('status').$type<OrderStatus>().notNull().default('PENDING_PAYMENT'),

    selectedPaymentMethod: text('selected_payment_method')
      .$type<CheckoutPaymentMethodCode>()
      .notNull(),

    merchandiseSubtotalMinor: bigint('merchandise_subtotal_minor', { mode: 'number' })
      .notNull()
      .default(0),

    shippingTotalMinor: bigint('shipping_total_minor', { mode: 'number' }).notNull().default(0),

    vendorDiscountTotalMinor: bigint('vendor_discount_total_minor', { mode: 'number' })
      .notNull()
      .default(0),

    platformDiscountTotalMinor: bigint('platform_discount_total_minor', { mode: 'number' })
      .notNull()
      .default(0),

    shippingDiscountTotalMinor: bigint('shipping_discount_total_minor', { mode: 'number' })
      .notNull()
      .default(0),

    totalDiscountMinor: bigint('total_discount_minor', { mode: 'number' }).notNull().default(0),

    grandTotalMinor: bigint('grand_total_minor', { mode: 'number' }).notNull(),

    currency: text('currency').notNull().default('VND'),

    appliedPlatformVoucherId: uuid('applied_platform_voucher_id').references(
      () => platformVouchers.id,
      { onDelete: 'set null' },
    ),
    appliedPlatformVoucherCodeSnapshot: text('applied_platform_voucher_code_snapshot'),

    deliveryAddressSnapshot: jsonb('delivery_address_snapshot')
      .$type<OrderDeliveryAddressSnapshot>()
      .notNull(),

    buyerNote: text('buyer_note'),

    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),

    paidAt: timestamp('paid_at', { withTimezone: true }),

    cancelledAt: timestamp('cancelled_at', { withTimezone: true }),

    cancelReason: text('cancel_reason'),

    completedAt: timestamp('completed_at', { withTimezone: true }),

    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),

    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    check(
      'ck_orders_status',
      sql`${table.status} IN ('PENDING_PAYMENT', 'PAID', 'PROCESSING', 'PARTIALLY_COMPLETED', 'COMPLETED', 'CANCELLED', 'REFUNDED')`,
    ),
    check(
      'ck_orders_payment_method',
      sql`${table.selectedPaymentMethod} IN ('VIETQR', 'VNPAY', 'MOMO', 'ZALOPAY', 'COD')`,
    ),
    check('ck_orders_currency_vnd', sql`${table.currency} = 'VND'`),
    check(
      'ck_orders_amounts_non_negative',
      sql`${table.merchandiseSubtotalMinor} >= 0 AND ${table.shippingTotalMinor} >= 0 AND ${table.totalDiscountMinor} >= 0 AND ${table.grandTotalMinor} >= 0`,
    ),
    uniqueIndex('uq_orders_order_code').on(table.orderCode),
    uniqueIndex('uq_orders_numeric_order_code').on(table.numericOrderCode),
    uniqueIndex('uq_orders_buyer_idempotency').on(table.buyerId, table.idempotencyKey),
    index('idx_orders_buyer_created_at').on(table.buyerId, table.createdAt),
    index('idx_orders_status_expires_at').on(table.status, table.expiresAt),
  ],
);

export type Order = typeof orders.$inferSelect;
export type NewOrder = typeof orders.$inferInsert;
