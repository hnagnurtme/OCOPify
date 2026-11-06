import { sql } from 'drizzle-orm';
import {
  bigint,
  check,
  index,
  integer,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';

import { orders } from './orders.js';
import { users } from './users.js';
import { vendorVouchers } from './vendor-vouchers.js';
import { vendors } from './vendors.js';

export type SubOrderStatus =
  | 'PENDING_PAYMENT'
  | 'AWAITING_CONFIRMATION'
  | 'CONFIRMED'
  | 'PACKING'
  | 'SHIPPING'
  | 'DELIVERED'
  | 'COMPLETED'
  | 'CANCELLED'
  | 'DISPUTED'
  | 'RETURNED';

export type EscrowStatus = 'HOLDING' | 'FROZEN' | 'RELEASED' | 'REFUNDED';

/**
 * Who ended a cancelled sub-order (Q33). The cancellation rate counts only
 * `VENDOR` and `SYSTEM_SLA`; `BUYER` includes a cancellation the vendor merely
 * approved. `null` is "not cancelled" or "no known initiator".
 */
export type SubOrderCancelInitiator =
  'BUYER' | 'VENDOR' | 'SYSTEM_SLA' | 'SYSTEM_PAYMENT' | 'ADMIN';

export type PayoutStatus = 'HOLDING' | 'ELIGIBLE' | 'PROCESSING' | 'PAID' | 'ON_HOLD';

export const subOrders = pgTable(
  'sub_orders',
  {
    id: uuid('id').primaryKey().defaultRandom(),

    subOrderCode: text('sub_order_code').notNull(),

    orderId: uuid('order_id')
      .notNull()
      .references(() => orders.id, { onDelete: 'cascade' }),

    vendorId: uuid('vendor_id')
      .notNull()
      .references(() => vendors.id, { onDelete: 'restrict' }),

    buyerId: uuid('buyer_id')
      .notNull()
      .references(() => users.id, { onDelete: 'restrict' }),

    packageIndex: integer('package_index').notNull().default(1),

    status: text('status').$type<SubOrderStatus>().notNull().default('PENDING_PAYMENT'),

    escrowStatus: text('escrow_status').$type<EscrowStatus>().notNull().default('HOLDING'),

    payoutStatus: text('payout_status').$type<PayoutStatus>().notNull().default('HOLDING'),

    rawSubtotalMinor: bigint('raw_subtotal_minor', { mode: 'number' }).notNull(),

    vendorVoucherId: uuid('vendor_voucher_id').references(() => vendorVouchers.id, {
      onDelete: 'set null',
    }),

    vendorVoucherCodeSnapshot: text('vendor_voucher_code_snapshot'),

    vendorDiscountMinor: bigint('vendor_discount_minor', { mode: 'number' }).notNull().default(0),

    subOrderValueMinor: bigint('sub_order_value_minor', { mode: 'number' }).notNull(),

    platformDiscountAllocatedMinor: bigint('platform_discount_allocated_minor', { mode: 'number' })
      .notNull()
      .default(0),

    shippingFeeMinor: bigint('shipping_fee_minor', { mode: 'number' }).notNull().default(0),

    shippingDiscountAllocatedMinor: bigint('shipping_discount_allocated_minor', { mode: 'number' })
      .notNull()
      .default(0),

    payableMinor: bigint('payable_minor', { mode: 'number' }).notNull(),

    commissionRateBps: integer('commission_rate_bps').notNull().default(800),

    commissionAmountMinor: bigint('commission_amount_minor', { mode: 'number' })
      .notNull()
      .default(0),

    vendorNetEarningMinor: bigint('vendor_net_earning_minor', { mode: 'number' })
      .notNull()
      .default(0),

    totalWeightGrams: integer('total_weight_grams').notNull().default(0),

    confirmByAt: timestamp('confirm_by_at', { withTimezone: true }),

    confirmedAt: timestamp('confirmed_at', { withTimezone: true }),

    shippedAt: timestamp('shipped_at', { withTimezone: true }),

    deliveredAt: timestamp('delivered_at', { withTimezone: true }),

    escrowReleaseAt: timestamp('escrow_release_at', { withTimezone: true }),

    completedAt: timestamp('completed_at', { withTimezone: true }),

    cancelledAt: timestamp('cancelled_at', { withTimezone: true }),

    cancelReason: text('cancel_reason'),

    cancelInitiator: text('cancel_initiator').$type<SubOrderCancelInitiator>(),

    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),

    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    check(
      'ck_sub_orders_status',
      sql`${table.status} IN ('PENDING_PAYMENT', 'AWAITING_CONFIRMATION', 'CONFIRMED', 'PACKING', 'SHIPPING', 'DELIVERED', 'COMPLETED', 'CANCELLED', 'DISPUTED', 'RETURNED')`,
    ),
    check(
      'ck_sub_orders_escrow_status',
      sql`${table.escrowStatus} IN ('HOLDING', 'FROZEN', 'RELEASED', 'REFUNDED')`,
    ),
    check(
      'ck_sub_orders_payout_status',
      sql`${table.payoutStatus} IN ('HOLDING', 'ELIGIBLE', 'PROCESSING', 'PAID', 'ON_HOLD')`,
    ),
    check(
      'ck_sub_orders_amounts_non_negative',
      sql`${table.rawSubtotalMinor} >= 0 AND ${table.vendorDiscountMinor} >= 0 AND ${table.subOrderValueMinor} >= 0 AND ${table.payableMinor} >= 0 AND ${table.commissionAmountMinor} >= 0 AND ${table.vendorNetEarningMinor} >= 0`,
    ),
    check(
      'ck_sub_orders_cancel_initiator',
      sql`${table.cancelInitiator} IS NULL OR ${table.cancelInitiator} IN ('BUYER', 'VENDOR', 'SYSTEM_SLA', 'SYSTEM_PAYMENT', 'ADMIN')`,
    ),
    uniqueIndex('uq_sub_orders_code').on(table.subOrderCode),
    // Targets of composite FKs that pin a row to the sub-order's vendor (0040).
    uniqueIndex('uq_sub_orders_id_vendor').on(table.id, table.vendorId),
    // Same, for the buyer (0043).
    uniqueIndex('uq_sub_orders_id_buyer').on(table.id, table.buyerId),
    index('idx_sub_orders_order_id').on(table.orderId),
    index('idx_sub_orders_vendor_status').on(table.vendorId, table.status),
    index('idx_sub_orders_vendor_payout').on(table.vendorId, table.payoutStatus),
    index('idx_sub_orders_buyer_id').on(table.buyerId),
    index('idx_sub_orders_escrow_release').on(table.escrowStatus, table.escrowReleaseAt),
  ],
);

export type SubOrder = typeof subOrders.$inferSelect;
export type NewSubOrder = typeof subOrders.$inferInsert;
