import { sql } from 'drizzle-orm';
import {
  boolean,
  check,
  index,
  integer,
  jsonb,
  pgTable,
  text,
  timestamp,
  unique,
  uuid,
} from 'drizzle-orm/pg-core';

import { products } from './products.js';
import { users } from './users.js';
import { vendors } from './vendors.js';

export type ChatSenderRole = 'CUSTOMER' | 'VENDOR';
export type ChatMessageType = 'TEXT' | 'IMAGE' | 'STICKER' | 'PRODUCT_CARD';

export interface ChatProductPayload {
  id: string;
  slug: string;
  name: string;
  thumbnailUrl?: string | null | undefined;
  priceMinor: number;
  ocopStarRating?: number | null | undefined;
}

export interface ChatMessageReaction {
  emoji: string;
  userId: string;
  userRole: 'CUSTOMER' | 'VENDOR';
  userName?: string | undefined;
  createdAt: string;
}

export const chatConversations = pgTable(
  'chat_conversations',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    customerId: uuid('customer_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    vendorId: uuid('vendor_id')
      .notNull()
      .references(() => vendors.id, { onDelete: 'cascade' }),
    lastProductId: uuid('last_product_id').references(() => products.id, {
      onDelete: 'set null',
    }),
    lastMessagePreview: text('last_message_preview').notNull().default(''),
    lastMessageAt: timestamp('last_message_at', { withTimezone: true }).notNull().defaultNow(),
    customerUnreadCount: integer('customer_unread_count').notNull().default(0),
    vendorUnreadCount: integer('vendor_unread_count').notNull().default(0),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    unique('uq_chat_conversations_customer_vendor').on(table.customerId, table.vendorId),
    check('ck_chat_conversations_customer_unread', sql`${table.customerUnreadCount} >= 0`),
    check('ck_chat_conversations_vendor_unread', sql`${table.vendorUnreadCount} >= 0`),
    index('idx_chat_conversations_customer_last_msg').on(table.customerId, table.lastMessageAt),
    index('idx_chat_conversations_vendor_last_msg').on(table.vendorId, table.lastMessageAt),
  ],
);

export const chatMessages = pgTable(
  'chat_messages',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    conversationId: uuid('conversation_id')
      .notNull()
      .references(() => chatConversations.id, { onDelete: 'cascade' }),
    senderRole: text('sender_role').$type<ChatSenderRole>().notNull(),
    senderUserId: uuid('sender_user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    messageType: text('message_type').$type<ChatMessageType>().notNull().default('TEXT'),
    content: text('content'),
    stickerId: text('sticker_id'),
    mediaUrls: jsonb('media_urls')
      .$type<string[]>()
      .notNull()
      .default(sql`'[]'::jsonb`),
    productPayload: jsonb('product_payload').$type<ChatProductPayload>(),
    orderCodeRef: text('order_code_ref'),
    reactions: jsonb('reactions')
      .$type<ChatMessageReaction[]>()
      .notNull()
      .default(sql`'[]'::jsonb`),
    isRead: boolean('is_read').notNull().default(false),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    check('ck_chat_messages_sender_role', sql`${table.senderRole} IN ('CUSTOMER', 'VENDOR')`),
    check(
      'ck_chat_messages_message_type',
      sql`${table.messageType} IN ('TEXT', 'IMAGE', 'STICKER', 'PRODUCT_CARD')`,
    ),
    index('idx_chat_messages_conversation_created').on(table.conversationId, table.createdAt),
    index('idx_chat_messages_unread').on(table.conversationId, table.isRead),
  ],
);

export type ChatConversation = typeof chatConversations.$inferSelect;
export type NewChatConversation = typeof chatConversations.$inferInsert;

export type ChatMessage = typeof chatMessages.$inferSelect;
export type NewChatMessage = typeof chatMessages.$inferInsert;
