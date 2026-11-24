import { sql } from 'drizzle-orm';
import {
  bigint,
  boolean,
  char,
  check,
  foreignKey,
  index,
  integer,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';

import { mediaAssets } from './media-assets.js';
import { refunds } from './refunds.js';
import { shipments } from './shipments.js';
import { subOrders } from './sub-orders.js';
import { users } from './users.js';
import { vendors } from './vendors.js';

export type DisputeStatus =
  'PENDING' | 'APPROVED_NO_RETURN' | 'APPROVED_WITH_RETURN' | 'RETRIEVING' | 'REJECTED';

export type DisputeReasonCode =
  'QUALITY_ISSUE' | 'DAMAGED' | 'WRONG_ITEM' | 'MISSING_ITEM' | 'NEAR_EXPIRY' | 'OTHER';

/** `SYSTEM_CRON` is the Q51 auto-refund job; it decides without a user. */
export type DisputeDecisionActor = 'USER' | 'SYSTEM_CRON';

export type DisputeEvidenceKind =
  | 'PRODUCT_PHOTO'
  | 'PACKAGING_PHOTO'
  | 'EXPIRY_LABEL'
  | 'UNBOXING_VIDEO'
  | 'CHAT_SCREENSHOT'
  | 'OTHER';

export type DisputeEvidenceSide = 'BUYER' | 'VENDOR' | 'PLATFORM';

export type RtoAssessmentStatus = 'PENDING' | 'CUSTOMER_FAULT' | 'CARRIER_FAULT' | 'CLOSED';

/** Q53: MOCK_CARRIER until a real carrier API exists — TODO(Q53). */
export type CarrierCallSource = 'MOCK_CARRIER' | 'CARRIER_API' | 'MANUAL';

export type CarrierCallOutcome =
  | 'ANSWERED'
  | 'NO_ANSWER'
  | 'CUSTOMER_REFUSED'
  | 'WRONG_ADDRESS'
  | 'RESCHEDULED'
  | 'UNREACHABLE'
  | 'OTHER';

/**
 * One customer complaint about one sub-order (plan/10 step 3f, migration 0043).
 * Composite FKs pin vendor and buyer to the sub-order's own, and the return
 * shipment to the same vendor. Admin writes; vendor and buyer read their own.
 * TODO(Q51): fast-track threshold and the auto-refund job live in the service.
 * TODO(Q52): the rolling 12-month quota counts by (buyerId, createdAt).
 */
export const disputes = pgTable(
  'disputes',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    disputeCode: text('dispute_code').notNull(),
    subOrderId: uuid('sub_order_id').notNull(),
    vendorId: uuid('vendor_id')
      .notNull()
      .references(() => vendors.id, { onDelete: 'restrict' }),
    buyerId: uuid('buyer_id')
      .notNull()
      .references(() => users.id, { onDelete: 'restrict' }),
    refundId: uuid('refund_id').references(() => refunds.id, { onDelete: 'restrict' }),
    status: text('status').$type<DisputeStatus>().notNull().default('PENDING'),
    reasonCode: text('reason_code').$type<DisputeReasonCode>().notNull(),
    description: text('description'),
    claimedAmountMinor: bigint('claimed_amount_minor', { mode: 'number' }).notNull(),
    approvedAmountMinor: bigint('approved_amount_minor', { mode: 'number' }),
    currencyCode: char('currency_code', { length: 3 }).notNull().default('VND'),
    isFastTrack: boolean('is_fast_track').notNull().default(false),
    isNearExpiryException: boolean('is_near_expiry_exception').notNull().default(false),
    autoResolveAt: timestamp('auto_resolve_at', { withTimezone: true }),
    /** Spec 7.1: undecided after 7 days, the case approves itself (DR-0057 B7). */
    decideByAt: timestamp('decide_by_at', { withTimezone: true }),
    /** The buyer must hand the goods to the courier by then (DR-0057 B6). */
    retrievalPickByAt: timestamp('retrieval_pick_by_at', { withTimezone: true }),
    /** The vendor must inspect the returned goods by then (DR-0057 B5). */
    vendorReviewByAt: timestamp('vendor_review_by_at', { withTimezone: true }),
    returnShipmentId: uuid('return_shipment_id'),
    decidedAt: timestamp('decided_at', { withTimezone: true }),
    decidedByActor: text('decided_by_actor').$type<DisputeDecisionActor>(),
    decidedByUserId: uuid('decided_by_user_id').references(() => users.id, {
      onDelete: 'restrict',
    }),
    decisionNote: text('decision_note'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    foreignKey({
      name: 'fk_disputes_sub_order_vendor',
      columns: [table.subOrderId, table.vendorId],
      foreignColumns: [subOrders.id, subOrders.vendorId],
    }).onDelete('restrict'),
    foreignKey({
      name: 'fk_disputes_sub_order_buyer',
      columns: [table.subOrderId, table.buyerId],
      foreignColumns: [subOrders.id, subOrders.buyerId],
    }).onDelete('restrict'),
    foreignKey({
      name: 'fk_disputes_return_shipment_vendor',
      columns: [table.returnShipmentId, table.vendorId],
      foreignColumns: [shipments.id, shipments.vendorId],
    }).onDelete('restrict'),
    check('ck_disputes_code', sql`length(btrim(${table.disputeCode})) > 0`),
    check(
      'ck_disputes_status',
      sql`${table.status} IN ('PENDING', 'APPROVED_NO_RETURN', 'APPROVED_WITH_RETURN', 'RETRIEVING', 'REJECTED')`,
    ),
    check(
      'ck_disputes_reason_code',
      sql`${table.reasonCode} IN ('QUALITY_ISSUE', 'DAMAGED', 'WRONG_ITEM', 'MISSING_ITEM', 'NEAR_EXPIRY', 'OTHER')`,
    ),
    check(
      'ck_disputes_amounts',
      sql`${table.claimedAmountMinor} > 0 AND (${table.approvedAmountMinor} IS NULL OR (${table.approvedAmountMinor} >= 0 AND ${table.approvedAmountMinor} <= ${table.claimedAmountMinor}))`,
    ),
    check(
      'ck_disputes_fast_track',
      sql`NOT ${table.isFastTrack} OR ${table.autoResolveAt} IS NOT NULL`,
    ),
    check(
      'ck_disputes_decision',
      sql`((${table.status} = 'PENDING') = (${table.decidedAt} IS NULL)) AND ((${table.decidedAt} IS NULL) = (${table.decidedByActor} IS NULL)) AND (${table.decidedByActor} IS NULL OR ${table.decidedByActor} IN ('USER', 'SYSTEM_CRON')) AND ((${table.decidedByActor} IS NOT DISTINCT FROM 'USER') = (${table.decidedByUserId} IS NOT NULL))`,
    ),
    check(
      'ck_disputes_rejection_note',
      sql`${table.status} <> 'REJECTED' OR length(btrim(coalesce(${table.decisionNote}, ''))) > 0`,
    ),
    check(
      'ck_disputes_approved_amount',
      sql`${table.status} NOT IN ('APPROVED_NO_RETURN', 'APPROVED_WITH_RETURN', 'RETRIEVING') OR ${table.approvedAmountMinor} IS NOT NULL`,
    ),
    check(
      'ck_disputes_retrieving_shipment',
      sql`${table.status} <> 'RETRIEVING' OR ${table.returnShipmentId} IS NOT NULL`,
    ),
    uniqueIndex('uq_disputes_code').on(table.disputeCode),
    uniqueIndex('uq_disputes_refund')
      .on(table.refundId)
      .where(sql`${table.refundId} IS NOT NULL`),
    uniqueIndex('uq_disputes_open_sub_order')
      .on(table.subOrderId)
      .where(sql`${table.status} IN ('PENDING', 'APPROVED_WITH_RETURN', 'RETRIEVING')`),
    index('idx_disputes_status_created').on(table.status, table.createdAt),
    index('idx_disputes_auto_resolve')
      .on(table.autoResolveAt)
      .where(sql`${table.status} = 'PENDING' AND ${table.isFastTrack}`),
    index('idx_disputes_decide_by')
      .on(table.decideByAt)
      .where(sql`${table.status} = 'PENDING'`),
    index('idx_disputes_retrieving_deadlines')
      .on(table.retrievalPickByAt, table.vendorReviewByAt)
      .where(sql`${table.status} = 'RETRIEVING'`),
    index('idx_disputes_buyer_created').on(table.buyerId, table.createdAt),
    index('idx_disputes_vendor').on(table.vendorId, table.createdAt),
    index('idx_disputes_return_shipment')
      .on(table.returnShipmentId)
      .where(sql`${table.returnShipmentId} IS NOT NULL`),
    index('idx_disputes_decided_by')
      .on(table.decidedByUserId)
      .where(sql`${table.decidedByUserId} IS NOT NULL`),
  ],
);

/**
 * Evidence attached to a dispute, with its kind and the side that sent it.
 * Exactly one of an uploaded media asset or an external https URL (http only under the configured public media domain).
 */
export const disputeEvidence = pgTable(
  'dispute_evidence',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    disputeId: uuid('dispute_id')
      .notNull()
      .references(() => disputes.id, { onDelete: 'restrict' }),
    kind: text('kind').$type<DisputeEvidenceKind>().notNull(),
    submittedBySide: text('submitted_by_side').$type<DisputeEvidenceSide>().notNull(),
    submittedByUserId: uuid('submitted_by_user_id').references(() => users.id, {
      onDelete: 'set null',
    }),
    mediaAssetId: uuid('media_asset_id').references(() => mediaAssets.id, {
      onDelete: 'restrict',
    }),
    externalUrl: text('external_url'),
    caption: text('caption'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    check(
      'ck_dispute_evidence_kind',
      sql`${table.kind} IN ('PRODUCT_PHOTO', 'PACKAGING_PHOTO', 'EXPIRY_LABEL', 'UNBOXING_VIDEO', 'CHAT_SCREENSHOT', 'OTHER')`,
    ),
    check(
      'ck_dispute_evidence_side',
      sql`${table.submittedBySide} IN ('BUYER', 'VENDOR', 'PLATFORM')`,
    ),
    check(
      'ck_dispute_evidence_source',
      sql`(${table.mediaAssetId} IS NULL) <> (${table.externalUrl} IS NULL)`,
    ),
    check(
      'ck_dispute_evidence_url',
      sql`${table.externalUrl} IS NULL OR ${table.externalUrl} ~ '^https?://'`,
    ),
    index('idx_dispute_evidence_dispute').on(table.disputeId, table.createdAt),
    index('idx_dispute_evidence_media_asset')
      .on(table.mediaAssetId)
      .where(sql`${table.mediaAssetId} IS NOT NULL`),
    index('idx_dispute_evidence_submitted_by')
      .on(table.submittedByUserId)
      .where(sql`${table.submittedByUserId} IS NOT NULL`),
  ],
);

/**
 * Assessment of a failed delivery returned to the vendor (RTO). Customer fault
 * deducts the round-trip fees from the refund; carrier fault records the
 * carrier's compensation. One per shipment. Admin writes; vendor reads its own.
 */
export const rtoAssessments = pgTable(
  'rto_assessments',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    shipmentId: uuid('shipment_id').notNull(),
    subOrderId: uuid('sub_order_id').notNull(),
    vendorId: uuid('vendor_id')
      .notNull()
      .references(() => vendors.id, { onDelete: 'restrict' }),
    status: text('status').$type<RtoAssessmentStatus>().notNull().default('PENDING'),
    deliveryAttempts: integer('delivery_attempts').notNull().default(0),
    outboundFeeMinor: bigint('outbound_fee_minor', { mode: 'number' }).notNull().default(0),
    /** "Cước chiều về" — the carrier's return-leg fee. */
    returnFeeMinor: bigint('return_fee_minor', { mode: 'number' }).notNull().default(0),
    customerChargeMinor: bigint('customer_charge_minor', { mode: 'number' }),
    carrierCompensationMinor: bigint('carrier_compensation_minor', { mode: 'number' }),
    currencyCode: char('currency_code', { length: 3 }).notNull().default('VND'),
    note: text('note'),
    /** Undecided by then, the system rules customer fault (DR-0057 A4). */
    decideByAt: timestamp('decide_by_at', { withTimezone: true }),
    assessedAt: timestamp('assessed_at', { withTimezone: true }),
    assessedByActor: text('assessed_by_actor').$type<DisputeDecisionActor>(),
    assessedByUserId: uuid('assessed_by_user_id').references(() => users.id, {
      onDelete: 'restrict',
    }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    foreignKey({
      name: 'fk_rto_assessments_shipment_vendor',
      columns: [table.shipmentId, table.vendorId],
      foreignColumns: [shipments.id, shipments.vendorId],
    }).onDelete('restrict'),
    foreignKey({
      name: 'fk_rto_assessments_sub_order_vendor',
      columns: [table.subOrderId, table.vendorId],
      foreignColumns: [subOrders.id, subOrders.vendorId],
    }).onDelete('restrict'),
    check(
      'ck_rto_assessments_status',
      sql`${table.status} IN ('PENDING', 'CUSTOMER_FAULT', 'CARRIER_FAULT', 'CLOSED')`,
    ),
    check(
      'ck_rto_assessments_amounts',
      sql`${table.deliveryAttempts} >= 0 AND ${table.outboundFeeMinor} >= 0 AND ${table.returnFeeMinor} >= 0 AND coalesce(${table.customerChargeMinor}, 0) >= 0 AND coalesce(${table.carrierCompensationMinor}, 0) >= 0`,
    ),
    check(
      'ck_rto_assessments_assessment',
      sql`((${table.status} = 'PENDING') = (${table.assessedAt} IS NULL)) AND ((${table.assessedAt} IS NULL) = (${table.assessedByActor} IS NULL)) AND (${table.assessedByActor} IS NULL OR ${table.assessedByActor} IN ('USER', 'SYSTEM_CRON')) AND ((${table.assessedByActor} IS NOT DISTINCT FROM 'USER') = (${table.assessedByUserId} IS NOT NULL))`,
    ),
    check(
      'ck_rto_assessments_customer_fault',
      sql`${table.status} <> 'CUSTOMER_FAULT' OR ${table.customerChargeMinor} IS NOT NULL`,
    ),
    check(
      'ck_rto_assessments_carrier_fault',
      sql`${table.status} <> 'CARRIER_FAULT' OR ${table.carrierCompensationMinor} IS NOT NULL`,
    ),
    uniqueIndex('uq_rto_assessments_shipment').on(table.shipmentId),
    uniqueIndex('uq_rto_assessments_id_shipment').on(table.id, table.shipmentId),
    index('idx_rto_assessments_status_created').on(table.status, table.createdAt),
    index('idx_rto_assessments_decide_by')
      .on(table.decideByAt)
      .where(sql`${table.status} = 'PENDING'`),
    index('idx_rto_assessments_vendor').on(table.vendorId, table.status),
    index('idx_rto_assessments_sub_order').on(table.subOrderId),
    index('idx_rto_assessments_assessed_by')
      .on(table.assessedByUserId)
      .where(sql`${table.assessedByUserId} IS NOT NULL`),
  ],
);

/**
 * The courier's calls to the customer for one shipment (Q53). No phone
 * numbers are stored. Platform staff only.
 */
export const carrierCallLogs = pgTable(
  'carrier_call_logs',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    shipmentId: uuid('shipment_id')
      .notNull()
      .references(() => shipments.id, { onDelete: 'restrict' }),
    rtoAssessmentId: uuid('rto_assessment_id'),
    carrierCode: text('carrier_code').notNull(),
    source: text('source').$type<CarrierCallSource>().notNull().default('MOCK_CARRIER'),
    calledAt: timestamp('called_at', { withTimezone: true }).notNull(),
    outcome: text('outcome').$type<CarrierCallOutcome>().notNull(),
    durationSeconds: integer('duration_seconds').notNull().default(0),
    note: text('note'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    foreignKey({
      name: 'fk_carrier_call_logs_assessment_shipment',
      columns: [table.rtoAssessmentId, table.shipmentId],
      foreignColumns: [rtoAssessments.id, rtoAssessments.shipmentId],
    }).onDelete('restrict'),
    check(
      'ck_carrier_call_logs_source',
      sql`${table.source} IN ('MOCK_CARRIER', 'CARRIER_API', 'MANUAL')`,
    ),
    check(
      'ck_carrier_call_logs_outcome',
      sql`${table.outcome} IN ('ANSWERED', 'NO_ANSWER', 'CUSTOMER_REFUSED', 'WRONG_ADDRESS', 'RESCHEDULED', 'UNREACHABLE', 'OTHER')`,
    ),
    check('ck_carrier_call_logs_duration', sql`${table.durationSeconds} >= 0`),
    check('ck_carrier_call_logs_carrier_code', sql`length(btrim(${table.carrierCode})) > 0`),
    index('idx_carrier_call_logs_shipment_called').on(table.shipmentId, table.calledAt),
    index('idx_carrier_call_logs_assessment')
      .on(table.rtoAssessmentId)
      .where(sql`${table.rtoAssessmentId} IS NOT NULL`),
  ],
);

export type Dispute = typeof disputes.$inferSelect;
export type NewDispute = typeof disputes.$inferInsert;
export type DisputeEvidence = typeof disputeEvidence.$inferSelect;
export type NewDisputeEvidence = typeof disputeEvidence.$inferInsert;
export type RtoAssessment = typeof rtoAssessments.$inferSelect;
export type NewRtoAssessment = typeof rtoAssessments.$inferInsert;
export type CarrierCallLog = typeof carrierCallLogs.$inferSelect;
export type NewCarrierCallLog = typeof carrierCallLogs.$inferInsert;
