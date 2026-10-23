import { Injectable } from '@nestjs/common';
import { and, asc, count, desc, eq, ilike, isNull, or, sql, type SQL } from 'drizzle-orm';

import { type Tx } from '@/core/database/drizzle.module.js';
import {
  supportTicketMessages,
  supportTickets,
  type SupportTicketAuthorSide,
  type SupportTicketCategory,
  type SupportTicketStatus,
} from '@/core/database/schema/support-tickets.js';

import {
  type CreateSupportTicketDto,
  type QuerySupportTicketsDto,
} from './dto/support-ticket.dto.js';

export type SupportTicketEntity = typeof supportTickets.$inferSelect;
export type SupportTicketMessageEntity = typeof supportTicketMessages.$inferSelect;

export interface SupportTicketPage {
  items: SupportTicketEntity[];
  total: number;
}

export type SupportTicketCategoryCounts = Record<SupportTicketCategory, number>;

@Injectable()
export class SupportTicketsRepository {
  private filters(dto: QuerySupportTicketsDto, scope: SQL): SQL | undefined {
    const filters: SQL[] = [scope, isNull(supportTickets.deletedAt)];

    if (dto.category !== undefined) filters.push(eq(supportTickets.category, dto.category));
    if (dto.status !== undefined) filters.push(eq(supportTickets.status, dto.status));
    if (dto.search !== undefined && dto.search !== '') {
      const pattern = `%${dto.search}%`;
      const search = or(
        ilike(supportTickets.subject, pattern),
        ilike(supportTickets.orderRef, pattern),
      );
      if (search !== undefined) filters.push(search);
    }

    return and(...filters);
  }

  async findPage(dto: QuerySupportTicketsDto, scope: SQL, tx: Tx): Promise<SupportTicketPage> {
    const where = this.filters(dto, scope);

    const [items, [totalRow]] = await Promise.all([
      tx
        .select()
        .from(supportTickets)
        .where(where)
        .orderBy(desc(supportTickets.createdAt), desc(supportTickets.id))
        .limit(dto.limit)
        .offset((dto.page - 1) * dto.limit),
      tx.select({ value: count() }).from(supportTickets).where(where),
    ]);

    return { items, total: totalRow?.value ?? 0 };
  }

  /** The three tab counters, read in one pass rather than three requests. */
  async countByCategory(scope: SQL, tx: Tx): Promise<SupportTicketCategoryCounts> {
    const rows = await tx
      .select({ category: supportTickets.category, value: count() })
      .from(supportTickets)
      .where(and(scope, isNull(supportTickets.deletedAt)))
      .groupBy(supportTickets.category);

    const counts: SupportTicketCategoryCounts = {
      COMPLAINT: 0,
      RETURN: 0,
      RTO: 0,
      INQUIRY: 0,
    };
    for (const row of rows) counts[row.category] = row.value;
    return counts;
  }

  async findById(id: string, tx: Tx): Promise<SupportTicketEntity | null> {
    const [row] = await tx
      .select()
      .from(supportTickets)
      .where(and(eq(supportTickets.id, id), isNull(supportTickets.deletedAt)))
      .limit(1);

    return row ?? null;
  }

  async lockById(id: string, tx: Tx): Promise<SupportTicketEntity | null> {
    const [row] = await tx
      .select()
      .from(supportTickets)
      .where(and(eq(supportTickets.id, id), isNull(supportTickets.deletedAt)))
      .for('update');

    return row ?? null;
  }

  async findMessages(ticketId: string, tx: Tx): Promise<SupportTicketMessageEntity[]> {
    return tx
      .select()
      .from(supportTicketMessages)
      .where(eq(supportTicketMessages.ticketId, ticketId))
      .orderBy(asc(supportTicketMessages.createdAt), asc(supportTicketMessages.id));
  }

  async insertTicket(
    customerUserId: string,
    dto: CreateSupportTicketDto,
    tx: Tx,
  ): Promise<SupportTicketEntity> {
    const [inserted] = await tx
      .insert(supportTickets)
      .values({
        vendorId: dto.vendorId,
        customerUserId,
        productId: dto.productId ?? null,
        orderRef: dto.orderRef ?? null,
        category: dto.category,
        subject: dto.subject,
        description: dto.description,
        status: 'OPEN',
      })
      .returning();

    if (!inserted) throw new Error('Không thể tạo phiếu hỗ trợ');
    return inserted;
  }

  async insertMessage(
    ticketId: string,
    authorUserId: string,
    authorSide: SupportTicketAuthorSide,
    body: string,
    tx: Tx,
  ): Promise<SupportTicketMessageEntity> {
    const [inserted] = await tx
      .insert(supportTicketMessages)
      .values({ ticketId, authorUserId, authorSide, body })
      .returning();

    if (!inserted) throw new Error('Không thể gửi tin nhắn trong phiếu hỗ trợ');
    return inserted;
  }

  async setStatus(
    id: string,
    status: SupportTicketStatus,
    resolutionNote: string | null,
    tx: Tx,
  ): Promise<SupportTicketEntity | null> {
    const now = new Date();
    const [updated] = await tx
      .update(supportTickets)
      .set({
        status,
        ...(resolutionNote === null ? {} : { resolutionNote }),
        resolvedAt: status === 'RESOLVED' ? now : null,
        updatedAt: now,
      })
      .where(and(eq(supportTickets.id, id), isNull(supportTickets.deletedAt)))
      .returning();

    return updated ?? null;
  }

  /** Touches `updated_at` so a ticket with a new message sorts as active. */
  async touch(id: string, tx: Tx): Promise<void> {
    await tx.update(supportTickets).set({ updatedAt: new Date() }).where(eq(supportTickets.id, id));
  }

  vendorScope(vendorId: string): SQL {
    return eq(supportTickets.vendorId, vendorId);
  }

  customerScope(userId: string): SQL {
    return eq(supportTickets.customerUserId, userId);
  }

  /** Used by the buyer flow to refuse a ticket aimed at a shop nobody can see. */
  async isVendorOpenForTickets(vendorId: string, tx: Tx): Promise<boolean> {
    const result = await tx.execute<{ ok: boolean }>(sql`SELECT EXISTS (
      SELECT 1 FROM public.vendors v
      WHERE v.id = ${vendorId}
        AND v.is_active = true
        AND v.deleted_at IS NULL
    ) AS ok`);

    return result.rows[0]?.ok === true;
  }
}
