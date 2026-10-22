import { sql } from 'drizzle-orm';
import {
  type AnyPgColumn,
  bigint,
  check,
  index,
  integer,
  pgTable,
  text,
  timestamp,
  uuid,
} from 'drizzle-orm/pg-core';

import { users } from './users.js';
import { vendors } from './vendors.js';

export type MediaAssetVisibility = 'PUBLIC' | 'PRIVATE';

export type MediaAssetStatus = 'PENDING' | 'VERIFIED' | 'PUBLISHED' | 'REJECTED';

export const mediaAssets = pgTable(
  'media_assets',
  {
    id: uuid('id').primaryKey().defaultRandom(),

    storageKey: text('storage_key').notNull().unique('uq_media_assets_storage_key'),

    originalFileName: text('original_file_name').notNull(),
    mimeType: text('mime_type').notNull(),

    sizeBytes: bigint('size_bytes', { mode: 'number' }).notNull(),

    width: integer('width'),
    height: integer('height'),

    visibility: text('visibility').$type<MediaAssetVisibility>().notNull().default('PRIVATE'),

    status: text('status').$type<MediaAssetStatus>().notNull().default('PENDING'),
    /*
     * The shop that owns the asset, or NULL for an asset the platform created.
     * Isolation follows the organisation, not the person who uploaded: a STAFF
     * member who leaves must not take the cooperative's logo with them
     * (DR-0025 Q26). The server sets it from `app.vendor_id`; no client sends
     * it.
     */
    vendorId: uuid('vendor_id').references((): AnyPgColumn => vendors.id, {
      onDelete: 'restrict',
    }),

    createdByUserId: uuid('created_by_user_id')
      .notNull()
      .references((): AnyPgColumn => users.id, {
        onDelete: 'restrict',
      }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),

    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),

    deletedAt: timestamp('deleted_at', { withTimezone: true }),
  },
  (table) => [
    check(
      'ck_media_assets_status',
      sql`${table.status} IN (
        'PENDING', 'VERIFIED', 'PUBLISHED', 'REJECTED'
      )`,
    ),

    check('ck_media_assets_visibility', sql`${table.visibility} IN ('PRIVATE', 'PUBLIC')`),

    check(
      'ck_media_assets_size_bytes',
      sql`${table.sizeBytes} > 0
        AND ${table.sizeBytes} <= 9007199254740991`,
    ),

    check(
      'ck_media_assets_dimensions',
      sql`
        (${table.width} IS NULL AND ${table.height} IS NULL)
        OR (
          ${table.width} IS NOT NULL
          AND ${table.height} IS NOT NULL
          AND ${table.width} > 0
          AND ${table.height} > 0
        )
      `,
    ),

    check(
      'ck_media_assets_published_image',
      sql`
        ${table.status} <> 'PUBLISHED'
        OR (
          ${table.visibility} = 'PUBLIC'
          AND ${table.mimeType} LIKE 'image/%'
          AND ${table.width} IS NOT NULL
          AND ${table.height} IS NOT NULL
        )
      `,
    ),

    check('ck_media_assets_storage_key', sql`length(btrim(${table.storageKey})) > 0`),

    index('idx_media_assets_created_by_user_id').on(table.createdByUserId),

    index('idx_media_assets_vendor_id')
      .on(table.vendorId)
      .where(sql`${table.vendorId} IS NOT NULL`),

    index('idx_media_assets_public')
      .on(table.visibility, table.status, table.id)
      .where(sql`${table.deletedAt} IS NULL`),
  ],
);

export type MediaAsset = typeof mediaAssets.$inferSelect;
export type NewMediaAsset = typeof mediaAssets.$inferInsert;
