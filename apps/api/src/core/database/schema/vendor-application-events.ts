import { bigserial, index, jsonb, pgTable, text, timestamp, uuid } from 'drizzle-orm/pg-core';

import { users } from './users.js';
import { vendorApplications } from './vendor-applications.js';

// Bảng Audit Log ghi nhận mọi biến động trạng thái của hồ sơ Onboarding
export const vendorApplicationEvents = pgTable(
  'vendor_application_events',
  {
    id: bigserial('id', { mode: 'number' }).primaryKey(),
    applicationId: uuid('application_id')
      .notNull()
      .references(() => vendorApplications.id, { onDelete: 'cascade' }),
    actorId: uuid('actor_id')
      .notNull()
      .references(() => users.id),
    eventType: text('event_type').notNull(),
    payload: jsonb('payload').notNull().default({}),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index('idx_vendor_app_events_app_id').on(table.applicationId)],
);

export type VendorApplicationEvent = typeof vendorApplicationEvents.$inferSelect;
export type NewVendorApplicationEvent = typeof vendorApplicationEvents.$inferInsert;
