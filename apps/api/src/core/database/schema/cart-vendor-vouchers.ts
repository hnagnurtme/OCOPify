import { index, pgTable, timestamp, uniqueIndex, uuid } from 'drizzle-orm/pg-core';

import { carts } from './carts.js';
import { vendorVouchers } from './vendor-vouchers.js';
import { vendors } from './vendors.js';

export const cartVendorVouchers = pgTable(
  'cart_vendor_vouchers',
  {
    id: uuid('id').primaryKey().defaultRandom(),

    cartId: uuid('cart_id')
      .notNull()
      .references(() => carts.id, { onDelete: 'cascade' }),

    vendorId: uuid('vendor_id')
      .notNull()
      .references(() => vendors.id, { onDelete: 'cascade' }),

    vendorVoucherId: uuid('vendor_voucher_id')
      .notNull()
      .references(() => vendorVouchers.id, { onDelete: 'cascade' }),

    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('uq_cart_vendor_vouchers_cart_vendor').on(table.cartId, table.vendorId),
    index('idx_cart_vendor_vouchers_cart_id').on(table.cartId),
    index('idx_cart_vendor_vouchers_voucher_id').on(table.vendorVoucherId),
  ],
);

export type CartVendorVoucher = typeof cartVendorVouchers.$inferSelect;
export type NewCartVendorVoucher = typeof cartVendorVouchers.$inferInsert;
