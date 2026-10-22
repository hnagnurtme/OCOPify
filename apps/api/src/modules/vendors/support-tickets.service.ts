import { Inject, Injectable } from '@nestjs/common';

import type { AuthContext } from '@/common/index.js';
import { TransactionManager } from '@/core/database/transaction.manager.js';

import {
  type CreateSupportTicketDto,
  type CreateSupportTicketMessageDto,
  type QuerySupportTicketsDto,
  type UpdateSupportTicketStatusDto,
} from './dto/support-ticket.dto.js';
import {
  SupportTicketNotFoundError,
  SupportTicketTransitionError,
} from './errors/vendor-ops.errors.js';
import { VendorNotFoundError } from './errors/vendor.errors.js';
import {
  allowedTransitionsFor,
  toSupportTicketDetail,
  toSupportTicketMessage,
  toSupportTicketSummary,
  type SupportTicketDetail,
  type SupportTicketMessageView,
  type SupportTicketSummary,
} from './support-tickets.mapper.js';
import {
  SupportTicketsRepository,
  type SupportTicketCategoryCounts,
} from './support-tickets.repository.js';
import { requireVendorId } from './vendor-ops.context.js';

export interface SupportTicketListResult {
  items: SupportTicketSummary[];
  meta: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
    counts: SupportTicketCategoryCounts;
  };
}

/**
 * After-sales: complaints, returns and RTO cases.
 *
 * Two audiences on one table, each in its own access mode:
 *
 * - The shop reads and answers in `vendor` mode, where
 *   `support_tickets_access_policy` narrows the table to its own rows. The
 *   branch does not look at `status`, so an escalated ticket stays visible and
 *   answerable (DR-0025 Q31).
 * - The shopper reads and opens tickets in `customer` mode, where the policy
 *   matches on `app.user_id`. It has to be `runAsCustomer` and not
 *   `runAsPublic`: public mode leaves `app.user_id` empty *and* runs
 *   `SET TRANSACTION READ ONLY` (`transaction.manager.ts:52,57`).
 */
@Injectable()
export class SupportTicketsService {
  constructor(
    @Inject(SupportTicketsRepository) private readonly repo: SupportTicketsRepository,
    @Inject(TransactionManager) private readonly txManager: TransactionManager,
  ) {}

  /* ── Shop side ───────────────────────────────────────────────────────── */

  async listForVendor(
    dto: QuerySupportTicketsDto,
    user: AuthContext,
  ): Promise<SupportTicketListResult> {
    const vendorId = requireVendorId(user);
    const scope = this.repo.vendorScope(vendorId);

    return this.txManager.runInRequestContext(async (tx) => {
      const [{ items, total }, counts] = await Promise.all([
        this.repo.findPage(dto, scope, tx),
        this.repo.countByCategory(scope, tx),
      ]);

      return {
        items: items.map(toSupportTicketSummary),
        meta: {
          page: dto.page,
          limit: dto.limit,
          total,
          totalPages: total === 0 ? 0 : Math.ceil(total / dto.limit),
          counts,
        },
      };
    });
  }

  async getForVendor(id: string, user: AuthContext): Promise<SupportTicketDetail> {
    const vendorId = requireVendorId(user);

    return this.txManager.runInRequestContext(async (tx) => {
      const ticket = await this.repo.findById(id, tx);
      if (ticket?.vendorId !== vendorId) {
        throw new SupportTicketNotFoundError(id);
      }

      const messages = await this.repo.findMessages(id, tx);
      return toSupportTicketDetail(ticket, messages, 'VENDOR');
    });
  }

  async replyAsVendor(
    id: string,
    dto: CreateSupportTicketMessageDto,
    user: AuthContext,
  ): Promise<SupportTicketMessageView> {
    const vendorId = requireVendorId(user);

    return this.txManager.runInRequestContext(async (tx) => {
      const ticket = await this.repo.findById(id, tx);
      if (ticket?.vendorId !== vendorId) {
        throw new SupportTicketNotFoundError(id);
      }
      // A closed ticket is a dead end for status; it is also a dead end for
      // the conversation, otherwise "đã đóng" means nothing.
      if (ticket.status === 'CLOSED') {
        throw new SupportTicketTransitionError(ticket.status, 'CLOSED');
      }

      const message = await this.repo.insertMessage(id, user.id, 'VENDOR', dto.body, tx);
      await this.repo.touch(id, tx);
      return toSupportTicketMessage(message);
    });
  }

  async updateStatusAsVendor(
    id: string,
    dto: UpdateSupportTicketStatusDto,
    user: AuthContext,
  ): Promise<SupportTicketDetail> {
    const vendorId = requireVendorId(user);

    return this.txManager.runInRequestContext(async (tx) => {
      const ticket = await this.repo.lockById(id, tx);
      if (ticket?.vendorId !== vendorId) {
        throw new SupportTicketNotFoundError(id);
      }

      const allowed = allowedTransitionsFor(ticket.status, 'VENDOR');
      if (!allowed.includes(dto.status)) {
        throw new SupportTicketTransitionError(ticket.status, dto.status);
      }

      const updated = await this.repo.setStatus(id, dto.status, dto.resolutionNote ?? null, tx);
      if (!updated) throw new SupportTicketNotFoundError(id);

      const messages = await this.repo.findMessages(id, tx);
      return toSupportTicketDetail(updated, messages, 'VENDOR');
    });
  }

  /* ── Shopper side ────────────────────────────────────────────────────── */

  async createAsCustomer(
    dto: CreateSupportTicketDto,
    user: AuthContext,
  ): Promise<SupportTicketDetail> {
    return this.txManager.runAsCustomer(user.id, async (tx) => {
      const open = await this.repo.isVendorOpenForTickets(dto.vendorId, tx);
      if (!open) throw new VendorNotFoundError(dto.vendorId);

      const ticket = await this.repo.insertTicket(user.id, dto, tx);
      /*
       * The opening text is both the ticket body and the first utterance of
       * the thread, so a reader of the conversation sees the whole exchange in
       * one place rather than having to know that message zero lives on the
       * parent row.
       */
      await this.repo.insertMessage(ticket.id, user.id, 'CUSTOMER', dto.description, tx);
      const messages = await this.repo.findMessages(ticket.id, tx);
      return toSupportTicketDetail(ticket, messages, 'CUSTOMER');
    });
  }

  async listForCustomer(
    dto: QuerySupportTicketsDto,
    user: AuthContext,
  ): Promise<SupportTicketListResult> {
    const scope = this.repo.customerScope(user.id);

    return this.txManager.runAsCustomer(user.id, async (tx) => {
      const [{ items, total }, counts] = await Promise.all([
        this.repo.findPage(dto, scope, tx),
        this.repo.countByCategory(scope, tx),
      ]);

      return {
        items: items.map(toSupportTicketSummary),
        meta: {
          page: dto.page,
          limit: dto.limit,
          total,
          totalPages: total === 0 ? 0 : Math.ceil(total / dto.limit),
          counts,
        },
      };
    });
  }
}
