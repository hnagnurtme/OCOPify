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

    status: text('status').notNull().default('APPROVED'),

    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
    deletedAt: timestamp('deleted_at', { withTimezone: true }),
  },
  (table) => [
    check('ck_product_reviews_rating', sql`${table.rating} >= 1 AND ${table.rating} <= 5`),
    check('ck_product_reviews_content', sql`length(btrim(${table.content})) > 0`),
    index('idx_product_reviews_product_id').on(table.productId),
    index('idx_product_reviews_rating').on(table.productId, table.rating),
    index('idx_product_reviews_status_created').on(table.productId, table.status, table.createdAt),
  ],
);

export type ProductReview = typeof productReviews.$inferSelect;
export type NewProductReview = typeof productReviews.$inferInsert;
