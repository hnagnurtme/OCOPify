import { sql } from 'drizzle-orm';
import { check, index, pgTable, text, timestamp, unique, uuid } from 'drizzle-orm/pg-core';

import { users } from './users.js';

export const OAUTH_PROVIDERS = ['GOOGLE'] as const;
export type OAuthProvider = (typeof OAUTH_PROVIDERS)[number];

/**
 * External OAuth2 / OIDC identities linked to an OCOPify user.
 *
 * Keyed by `(provider, provider_account_id)` — Google's immutable `sub` claim —
 * rather than email, so a Google Workspace email change never breaks sign-in.
 */
export const userOauthAccounts = pgTable(
  'user_oauth_accounts',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    provider: text('provider').notNull(),
    /** Immutable provider subject identifier (e.g. Google OIDC `sub`). */
    providerAccountId: text('provider_account_id').notNull(),
    /** Email reported by the provider at link or last sign-in time. */
    providerEmail: text('provider_email').notNull(),
    linkedAt: timestamp('linked_at', { withTimezone: true }).notNull().defaultNow(),
    lastUsedAt: timestamp('last_used_at', { withTimezone: true }).notNull().defaultNow(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    unique('uq_user_oauth_accounts_provider_account').on(table.provider, table.providerAccountId),
    unique('uq_user_oauth_accounts_user_provider').on(table.userId, table.provider),
    check('ck_user_oauth_accounts_provider', sql`${table.provider} IN ('GOOGLE')`),
    index('idx_user_oauth_accounts_user_id').on(table.userId),
  ],
);

export type UserOauthAccount = typeof userOauthAccounts.$inferSelect;
export type NewUserOauthAccount = typeof userOauthAccounts.$inferInsert;
