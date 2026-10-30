import { sql } from 'drizzle-orm';
import { boolean, check, index, pgTable, text, timestamp, uuid } from 'drizzle-orm/pg-core';

import { users } from './users.js';

export type UserNotificationCategory = 'ORDER' | 'PROMOTION' | 'SYSTEM';
export type UserNotificationActionType = 'VIEW_ORDER' | 'USE_VOUCHER' | 'EXPLORE_VENDOR';

export const userNotifications = pgTable(
  'user_notifications',
  {
    id: uuid('id').primaryKey().defaultRandom(),

    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),

    category: text('category').$type<UserNotificationCategory>().notNull().default('ORDER'),

    title: text('title').notNull(),

    content: text('content').notNull(),

    actionType: text('action_type')
      .$type<UserNotificationActionType>()
      .notNull()
      .default('VIEW_ORDER'),

    actionLink: text('action_link').notNull(),

    referenceId: text('reference_id'),

    isRead: boolean('is_read').notNull().default(false),

    readAt: timestamp('read_at', { withTimezone: true }),

    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    check(
      'ck_user_notifications_category',
      sql`${table.category} IN ('ORDER', 'PROMOTION', 'SYSTEM')`,
    ),
    check(
      'ck_user_notifications_action_type',
      sql`${table.actionType} IN ('VIEW_ORDER', 'USE_VOUCHER', 'EXPLORE_VENDOR')`,
    ),
    check('ck_user_notifications_title', sql`length(btrim(${table.title})) > 0`),
    check('ck_user_notifications_content', sql`length(btrim(${table.content})) > 0`),
    check('ck_user_notifications_action_link', sql`length(btrim(${table.actionLink})) > 0`),

    index('idx_user_notifications_user_created').on(table.userId, table.createdAt),
    index('idx_user_notifications_user_unread')
      .on(table.userId, table.isRead)
      .where(sql`${table.isRead} = false`),
  ],
);

export type UserNotification = typeof userNotifications.$inferSelect;
export type NewUserNotification = typeof userNotifications.$inferInsert;
