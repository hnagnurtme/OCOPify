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
  uuid,
} from 'drizzle-orm/pg-core';

import { productVariants } from './product-variants.js';
import { products } from './products.js';
import { users } from './users.js';

/** Post-moderation (Q38): published at once, hidden later by a platform admin. */
export type ProductReviewStatus = 'APPROVED' | 'HIDDEN';

export interface ReviewMediaItem {
  type: 'IMAGE' | 'VIDEO';
  url: string;
  thumbnailUrl?: string | undefined;
}

export const productReviews = pgTable(
  'products_reviews',
  {
    id: uuid('id').primaryKey().defaultRandom(),

    productId: uuid('product_id')
      .notNull()
      .references(() => products.id, { onDelete: 'cascade' }),

    variantId: uuid('variant_id').references(() => productVariants.id, { onDelete: 'set null' }),

    userId: uuid('user_id').references(() => users.id, { onDelete: 'set null' }),

    reviewerName: text('reviewer_name').notNull(),

    reviewerAvatarUrl: text('reviewer_avatar_url'),

    rating: integer('rating').notNull(),

    content: text('content').notNull(),

    media: jsonb('media').$type<ReviewMediaItem[]>().default([]).notNull(),

    isVerifiedPurchase: boolean('is_verified_purchase').notNull().default(true),

    helpfulCount: integer('helpful_count').notNull().default(0),

    vendorReply: text('vendor_reply'),

    vendorReplyAt: timestamp('vendor_reply_at', { withTimezone: true }),

    status: text('status').$type<ProductReviewStatus>().notNull().default('APPROVED'),

    moderatedByUserId: uuid('moderated_by_user_id').references(() => users.id, {
      onDelete: 'set null',
    }),

    moderatedAt: timestamp('moderated_at', { withTimezone: true }),

    moderationReason: text('moderation_reason'),

    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
    deletedAt: timestamp('deleted_at', { withTimezone: true }),
  },
  (table) => [
    check('ck_product_reviews_rating', sql`${table.rating} >= 1 AND ${table.rating} <= 5`),
    check('ck_product_reviews_content', sql`length(btrim(${table.content})) > 0`),
    check('ck_product_reviews_status', sql`${table.status} IN ('APPROVED', 'HIDDEN')`),
    check(
      'ck_product_reviews_hidden_reason',
      sql`${table.status} <> 'HIDDEN' OR (${table.moderationReason} IS NOT NULL AND length(btrim(${table.moderationReason})) > 0 AND ${table.moderatedAt} IS NOT NULL)`,
    ),
    index('idx_product_reviews_product_id').on(table.productId),
    index('idx_product_reviews_rating').on(table.productId, table.rating),
    index('idx_product_reviews_status_created').on(table.productId, table.status, table.createdAt),
    index('idx_product_reviews_status_created_at').on(table.status, table.createdAt),
    index('idx_product_reviews_moderated_by')
      .on(table.moderatedByUserId)
      .where(sql`${table.moderatedByUserId} IS NOT NULL`),
  ],
);

export type ProductReview = typeof productReviews.$inferSelect;
export type NewProductReview = typeof productReviews.$inferInsert;
