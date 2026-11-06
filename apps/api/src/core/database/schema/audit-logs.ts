import { index, jsonb, pgTable, text, timestamp, uuid } from 'drizzle-orm/pg-core';

import { users } from './users.js';
import { vendors } from './vendors.js';

/**
 * Who did what, when, from where, and what the record looked like either side
 * of the change (docs/rules/07-security.md E4).
 *
 * `actorId` is nullable and `onDelete: 'set null'`: deleting a user must not
 * delete the evidence of what they did.
 */
export const auditLogs = pgTable(
  'audit_logs',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    actorId: uuid('actor_id').references(() => users.id, { onDelete: 'set null' }),
    vendorId: uuid('vendor_id').references(() => vendors.id, { onDelete: 'set null' }),
    action: text('action').notNull(),
    resourceType: text('resource_type').notNull(),
    resourceId: text('resource_id'),
    ipAddress: text('ip_address'),
    beforeState: jsonb('before_state'),
    afterState: jsonb('after_state'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('idx_audit_logs_vendor_id').on(table.vendorId),
    index('idx_audit_logs_actor_id').on(table.actorId),
    index('idx_audit_logs_created_at').on(table.createdAt),
    // Latest entry of one action on one resource: the admin product queue's
    // `submittedAt` (products.repository.ts) looks up
    // (resource_type, resource_id, action) and wants the newest created_at.
    index('idx_audit_logs_resource_action_created').on(
      table.resourceType,
      table.resourceId,
      table.action,
      table.createdAt.desc(),
    ),
  ],
);

export type AuditLog = typeof auditLogs.$inferSelect;
export type NewAuditLog = typeof auditLogs.$inferInsert;
