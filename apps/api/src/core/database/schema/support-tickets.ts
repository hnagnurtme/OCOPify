import { sql } from 'drizzle-orm';
import { check, index, jsonb, pgTable, text, timestamp, uuid } from 'drizzle-orm/pg-core';

import { products } from './products.js';
import { users } from './users.js';
import { vendors } from './vendors.js';

export type SupportTicketCategory = 'COMPLAINT' | 'RETURN' | 'RTO' | 'INQUIRY';

export type SupportTicketStatus = 'OPEN' | 'IN_PROGRESS' | 'RESOLVED' | 'CLOSED' | 'ESCALATED';

export type SupportTicketAuthorSide = 'CUSTOMER' | 'VENDOR' | 'PLATFORM';

export interface SupportTicketMediaItem {
  type: 'IMAGE' | 'VIDEO';
  url: string;
}

/**
 * After-sales, modelled without `orders`.
 *
 * `order_ref` is free text and nullable, not a foreign key: there is no
 * `orders` table yet, and plenty of tickets never name an order — "the jar
 * arrived damp", "is the ATTP paper still valid". When the orders module
 * lands, one migration turns this into `order_id uuid` with a key; waiting for
 * that module instead would hold the whole after-sales screen behind a domain
 * with no schedule (plan/07 §4.1).
 */
export const supportTickets = pgTable(
  'support_tickets',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    vendorId: uuid('vendor_id')
      .notNull()
      .references(() => vendors.id, { onDelete: 'cascade' }),
    // NOT NULL by decision: a ticket with no identity has no reliable way back
    // to the person who opened it (DR-0025 Q30).
    customerUserId: uuid('customer_user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'restrict' }),
    orderRef: text('order_ref'),
    productId: uuid('product_id').references(() => products.id, { onDelete: 'set null' }),
    category: text('category').$type<SupportTicketCategory>().notNull(),
    subject: text('subject').notNull(),
    description: text('description').notNull(),
    status: text('status').$type<SupportTicketStatus>().notNull().default('OPEN'),
    resolutionNote: text('resolution_note'),
    resolvedAt: timestamp('resolved_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
    deletedAt: timestamp('deleted_at', { withTimezone: true }),
  },
  (table) => [
    check(
      'ck_support_tickets_category',
      sql`${table.category} IN ('COMPLAINT', 'RETURN', 'RTO', 'INQUIRY')`,
    ),
    check(
      'ck_support_tickets_status',
      sql`${table.status} IN ('OPEN', 'IN_PROGRESS', 'RESOLVED', 'CLOSED', 'ESCALATED')`,
    ),
    check('ck_support_tickets_subject', sql`length(btrim(${table.subject})) > 0`),
    check('ck_support_tickets_description', sql`length(btrim(${table.description})) > 0`),
    index('idx_support_tickets_vendor_status').on(table.vendorId, table.status, table.createdAt),
    index('idx_support_tickets_customer').on(table.customerUserId, table.createdAt),
    index('idx_support_tickets_category').on(table.vendorId, table.category),
  ],
);

/**
 * The conversation, one row per utterance.
 *
 * Not a single `text` column on the ticket: `ESCALATED` means the platform is
 * arbitrating, and arbitration needs to know who said what, in order.
 */
export const supportTicketMessages = pgTable(
  'support_ticket_messages',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    ticketId: uuid('ticket_id')
      .notNull()
      .references(() => supportTickets.id, { onDelete: 'cascade' }),
    authorUserId: uuid('author_user_id').references(() => users.id, { onDelete: 'set null' }),
    authorSide: text('author_side').$type<SupportTicketAuthorSide>().notNull(),
    body: text('body').notNull(),
    media: jsonb('media').$type<SupportTicketMediaItem[]>().default([]).notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    check(
      'ck_support_ticket_messages_side',
      sql`${table.authorSide} IN ('CUSTOMER', 'VENDOR', 'PLATFORM')`,
    ),
    check('ck_support_ticket_messages_body', sql`length(btrim(${table.body})) > 0`),
    index('idx_support_ticket_messages_ticket').on(table.ticketId, table.createdAt),
  ],
);

export type SupportTicket = typeof supportTickets.$inferSelect;
export type NewSupportTicket = typeof supportTickets.$inferInsert;
export type SupportTicketMessage = typeof supportTicketMessages.$inferSelect;
export type NewSupportTicketMessage = typeof supportTicketMessages.$inferInsert;
