import { sql } from 'drizzle-orm';
import { boolean, check, index, pgTable, text, timestamp, uuid } from 'drizzle-orm/pg-core';

import { users } from './users.js';

export const userPaymentCards = pgTable(
  'user_payment_cards',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    cardBrand: text('card_brand').notNull(),
    cardNumberMasked: text('card_number_masked').notNull(),
    last4: text('last4').notNull(),
    expiryDate: text('expiry_date').notNull(),
    cardholderName: text('cardholder_name').notNull(),
    billingAddress: text('billing_address'),
    isDefault: boolean('is_default').notNull().default(false),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
    deletedAt: timestamp('deleted_at', { withTimezone: true }),
  },
  (table) => [
    check('ck_user_payment_cards_card_brand', sql`length(btrim(${table.cardBrand})) > 0`),
    check('ck_user_payment_cards_last4', sql`length(btrim(${table.last4})) = 4`),
    check('ck_user_payment_cards_cardholder_name', sql`length(btrim(${table.cardholderName})) > 0`),
    index('idx_user_payment_cards_user_id').on(table.userId),
  ],
);

export type UserPaymentCard = typeof userPaymentCards.$inferSelect;
export type NewUserPaymentCard = typeof userPaymentCards.$inferInsert;
