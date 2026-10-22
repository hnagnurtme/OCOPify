import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';

export const SUPPORT_TICKET_CATEGORIES = ['COMPLAINT', 'RETURN', 'RTO', 'INQUIRY'] as const;

export const SUPPORT_TICKET_STATUSES = [
  'OPEN',
  'IN_PROGRESS',
  'RESOLVED',
  'CLOSED',
  'ESCALATED',
] as const;

export const QuerySupportTicketsSchema = z
  .object({
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(20),
    category: z.enum(SUPPORT_TICKET_CATEGORIES).optional(),
    status: z.enum(SUPPORT_TICKET_STATUSES).optional(),
    search: z.string().trim().max(100).optional(),
  })
  .strict();

export class QuerySupportTicketsDto extends createZodDto(QuerySupportTicketsSchema) {}

/**
 * A shopper opens a ticket. `vendorId` is in the body because the shopper
 * chooses which shop they are writing to; `customerUserId` is not, because it
 * comes from the session (DR-0025 Q30).
 *
 * `orderRef` is free text: there is no `orders` table to point at yet, and
 * plenty of tickets never name an order at all (plan/07 §4.1).
 */
export const CreateSupportTicketSchema = z
  .object({
    vendorId: z.string().uuid(),
    productId: z.string().uuid().optional(),
    orderRef: z.string().trim().max(64).optional(),
    category: z.enum(SUPPORT_TICKET_CATEGORIES),
    subject: z.string().trim().min(1).max(255),
    description: z.string().trim().min(1).max(5000),
  })
  .strict();

export class CreateSupportTicketDto extends createZodDto(CreateSupportTicketSchema) {}

export const CreateSupportTicketMessageSchema = z
  .object({
    body: z.string().trim().min(1).max(5000),
  })
  .strict();

export class CreateSupportTicketMessageDto extends createZodDto(CreateSupportTicketMessageSchema) {}

export const UpdateSupportTicketStatusSchema = z
  .object({
    status: z.enum(SUPPORT_TICKET_STATUSES),
    resolutionNote: z.string().trim().max(2000).optional(),
  })
  .strict();

export class UpdateSupportTicketStatusDto extends createZodDto(UpdateSupportTicketStatusSchema) {}
