import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';

import { SUPPORT_TICKET_CATEGORIES, SUPPORT_TICKET_STATUSES } from './dto/support-ticket.dto.js';

export const SupportTicketMessageSchema = z.object({
  id: z.string(),
  authorSide: z.enum(['CUSTOMER', 'VENDOR', 'PLATFORM']),
  authorUserId: z.union([z.string(), z.null()]),
  body: z.string(),
  createdAt: z.string(),
});

export const SupportTicketSchema = z.object({
  id: z.string(),
  vendorId: z.string(),
  customerUserId: z.string(),
  productId: z.union([z.string(), z.null()]),
  /** Free text until an `orders` table exists to point at (plan/07 §4.1). */
  orderRef: z.union([z.string(), z.null()]),
  category: z.enum(SUPPORT_TICKET_CATEGORIES),
  subject: z.string(),
  description: z.string(),
  status: z.enum(SUPPORT_TICKET_STATUSES),
  resolutionNote: z.union([z.string(), z.null()]),
  resolvedAt: z.union([z.string(), z.null()]),
  createdAt: z.string(),
  updatedAt: z.string(),
});

export const SupportTicketDetailSchema = SupportTicketSchema.extend({
  messages: z.array(SupportTicketMessageSchema),
  /**
   * What this caller may move the ticket to, decided by the same table the
   * service enforces — so a client never draws a button that answers 409.
   */
  allowedTransitions: z.array(z.enum(SUPPORT_TICKET_STATUSES)),
});

export class SupportTicketDetailResponseDto extends createZodDto(
  z.object({ data: SupportTicketDetailSchema }),
) {}

export class SupportTicketPageResponseDto extends createZodDto(
  z.object({
    data: z.array(SupportTicketSchema),
    meta: z.object({
      page: z.number().int(),
      limit: z.number().int(),
      total: z.number().int(),
      totalPages: z.number().int(),
      counts: z.object({
        COMPLAINT: z.number().int(),
        RETURN: z.number().int(),
        RTO: z.number().int(),
        INQUIRY: z.number().int(),
      }),
    }),
  }),
) {}

export class SupportTicketMessageResponseDto extends createZodDto(
  z.object({ data: SupportTicketMessageSchema }),
) {}
