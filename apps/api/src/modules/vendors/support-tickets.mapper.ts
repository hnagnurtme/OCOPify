import type { z } from 'zod';

import type { SupportTicketStatus } from '@/core/database/schema/support-tickets.js';

import type {
  SupportTicketEntity,
  SupportTicketMessageEntity,
} from './support-tickets.repository.js';
import type {
  SupportTicketDetailSchema,
  SupportTicketMessageSchema,
  SupportTicketSchema,
} from './support-tickets.response.js';

export type SupportTicketSummary = z.infer<typeof SupportTicketSchema>;
export type SupportTicketDetail = z.infer<typeof SupportTicketDetailSchema>;
export type SupportTicketMessageView = z.infer<typeof SupportTicketMessageSchema>;

/**
 * The transition table of `plan/07` §4.3, written once.
 *
 * Spelling it out as data rather than as `if`s scattered through the service
 * is what makes "CLOSED is a dead end" checkable by reading four lines, and it
 * is the same table the detail response hands to the client so no screen draws
 * a button that would answer 409.
 */
export const SUPPORT_TICKET_TRANSITIONS: Record<SupportTicketStatus, SupportTicketStatus[]> = {
  OPEN: ['IN_PROGRESS', 'RESOLVED', 'ESCALATED'],
  IN_PROGRESS: ['RESOLVED', 'ESCALATED'],
  // Reopened when the customer is not satisfied with the answer.
  RESOLVED: ['CLOSED', 'OPEN'],
  // Only the platform may end an escalation (DR-0025 Q31).
  ESCALATED: ['RESOLVED', 'CLOSED'],
  CLOSED: [],
};

/**
 * What one caller may do next.
 *
 * A shop keeps reading and answering an escalated ticket; what it loses is the
 * right to end the dispute it escalated — otherwise escalation would mean
 * nothing (DR-0025 Q31).
 */
export function allowedTransitionsFor(
  status: SupportTicketStatus,
  actor: 'VENDOR' | 'PLATFORM',
): SupportTicketStatus[] {
  if (status === 'ESCALATED' && actor !== 'PLATFORM') return [];
  return SUPPORT_TICKET_TRANSITIONS[status];
}

export function toSupportTicketSummary(entity: SupportTicketEntity): SupportTicketSummary {
  return {
    id: entity.id,
    vendorId: entity.vendorId,
    customerUserId: entity.customerUserId,
    productId: entity.productId,
    orderRef: entity.orderRef,
    category: entity.category,
    subject: entity.subject,
    description: entity.description,
    status: entity.status,
    resolutionNote: entity.resolutionNote,
    resolvedAt: entity.resolvedAt?.toISOString() ?? null,
    createdAt: entity.createdAt.toISOString(),
    updatedAt: entity.updatedAt.toISOString(),
  };
}

export function toSupportTicketMessage(
  entity: SupportTicketMessageEntity,
): SupportTicketMessageView {
  return {
    id: entity.id,
    authorSide: entity.authorSide,
    authorUserId: entity.authorUserId,
    body: entity.body,
    createdAt: entity.createdAt.toISOString(),
  };
}

export function toSupportTicketDetail(
  entity: SupportTicketEntity,
  messages: SupportTicketMessageEntity[],
  actor: 'VENDOR' | 'PLATFORM' | 'CUSTOMER',
): SupportTicketDetail {
  return {
    ...toSupportTicketSummary(entity),
    messages: messages.map(toSupportTicketMessage),
    allowedTransitions:
      actor === 'CUSTOMER'
        ? []
        : allowedTransitionsFor(entity.status, actor === 'PLATFORM' ? 'PLATFORM' : 'VENDOR'),
  };
}
