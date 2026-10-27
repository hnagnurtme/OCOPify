import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { AuthContext } from '@/common/index.js';
import { type Tx } from '@/core/database/drizzle.module.js';
import { type TransactionManager } from '@/core/database/transaction.manager.js';
import { SupportTicketTransitionError } from '@/modules/vendors/errors/vendor-ops.errors.js';
import { allowedTransitionsFor } from '@/modules/vendors/support-tickets.mapper.js';
import {
  type SupportTicketEntity,
  type SupportTicketsRepository,
} from '@/modules/vendors/support-tickets.repository.js';
import { SupportTicketsService } from '@/modules/vendors/support-tickets.service.js';

const VENDOR_A = '11111111-1111-1111-1111-111111111111';
const VENDOR_B = '22222222-2222-2222-2222-222222222222';
const TICKET_ID = '33333333-3333-3333-3333-333333333333';
const USER_ID = '44444444-4444-4444-4444-444444444444';

const dummyTx = {} as unknown as Tx;

function ticket(overrides: Partial<SupportTicketEntity> = {}): SupportTicketEntity {
  return {
    id: TICKET_ID,
    vendorId: VENDOR_A,
    customerUserId: USER_ID,
    orderRef: 'DH-0921',
    productId: null,
    category: 'RTO',
    subject: 'Shipper trả hàng',
    description: 'Thuê bao không liên lạc được sau 3 lần giao.',
    status: 'OPEN',
    resolutionNote: null,
    resolvedAt: null,
    createdAt: new Date('2026-06-01T00:00:00Z'),
    updatedAt: new Date('2026-06-01T00:00:00Z'),
    deletedAt: null,
    ...overrides,
  };
}

const vendorUser: AuthContext = {
  id: USER_ID,
  jti: 'test-session',
  email: 'owner@htx.test',
  role: 'VENDOR_STAFF',
  activeVendorId: VENDOR_A,
  activeVendorRole: 'STAFF',
};

describe('support ticket transitions', () => {
  it('keeps CLOSED a dead end', () => {
    expect(allowedTransitionsFor('CLOSED', 'VENDOR')).toEqual([]);
    expect(allowedTransitionsFor('CLOSED', 'PLATFORM')).toEqual([]);
  });

  /*
   * DR-0025 Q31: escalation is a request for the platform to arbitrate, not a
   * seizure of the ticket. The shop keeps reading and writing; what it loses
   * is the right to end the dispute it raised.
   */
  it('lets only the platform move a ticket out of ESCALATED', () => {
    expect(allowedTransitionsFor('ESCALATED', 'VENDOR')).toEqual([]);
    expect(allowedTransitionsFor('ESCALATED', 'PLATFORM')).toEqual(['RESOLVED', 'CLOSED']);
  });

  it('lets a resolved ticket be reopened when the customer is not satisfied', () => {
    expect(allowedTransitionsFor('RESOLVED', 'VENDOR')).toContain('OPEN');
  });
});

describe('SupportTicketsService', () => {
  let service: SupportTicketsService;
  let repo: Partial<SupportTicketsRepository>;
  let txManager: Partial<TransactionManager>;

  beforeEach(() => {
    repo = {
      findById: vi.fn().mockResolvedValue(ticket()),
      lockById: vi.fn().mockResolvedValue(ticket()),
      findMessages: vi.fn().mockResolvedValue([]),
      insertMessage: vi.fn(),
      setStatus: vi.fn().mockResolvedValue(ticket({ status: 'IN_PROGRESS' })),
      touch: vi.fn(),
      vendorScope: vi.fn(),
      customerScope: vi.fn(),
      findPage: vi.fn(),
      countByCategory: vi.fn(),
      insertTicket: vi.fn(),
      isVendorOpenForTickets: vi.fn().mockResolvedValue(true),
    };

    txManager = {
      runInRequestContext: vi
        .fn()
        .mockImplementation((callback: (tx: Tx) => Promise<unknown>) => callback(dummyTx)),
      runAsCustomer: vi
        .fn()
        .mockImplementation((_userId: string, callback: (tx: Tx) => Promise<unknown>) =>
          callback(dummyTx),
        ),
    };

    service = new SupportTicketsService(
      repo as SupportTicketsRepository,
      txManager as TransactionManager,
    );
  });

  it("answers 404 for another cooperative's ticket", async () => {
    vi.mocked(repo.findById!).mockResolvedValue(ticket({ vendorId: VENDOR_B }));

    await expect(service.getForVendor(TICKET_ID, vendorUser)).rejects.toThrow();
  });

  it('answers 409 for a transition outside the table', async () => {
    vi.mocked(repo.lockById!).mockResolvedValue(ticket({ status: 'OPEN' }));

    await expect(
      service.updateStatusAsVendor(TICKET_ID, { status: 'CLOSED' }, vendorUser),
    ).rejects.toBeInstanceOf(SupportTicketTransitionError);
    expect(repo.setStatus).not.toHaveBeenCalled();
  });

  it('refuses to let the shop close a ticket it escalated', async () => {
    vi.mocked(repo.lockById!).mockResolvedValue(ticket({ status: 'ESCALATED' }));

    await expect(
      service.updateStatusAsVendor(TICKET_ID, { status: 'RESOLVED' }, vendorUser),
    ).rejects.toBeInstanceOf(SupportTicketTransitionError);
  });

  it('still lets the shop answer an escalated ticket', async () => {
    vi.mocked(repo.findById!).mockResolvedValue(ticket({ status: 'ESCALATED' }));
    vi.mocked(repo.insertMessage!).mockResolvedValue({
      id: '55555555-5555-5555-5555-555555555555',
      ticketId: TICKET_ID,
      authorUserId: USER_ID,
      authorSide: 'VENDOR',
      body: 'HTX đang kiểm tra lại đơn này.',
      media: [],
      createdAt: new Date('2026-06-02T00:00:00Z'),
    });

    const message = await service.replyAsVendor(
      TICKET_ID,
      { body: 'HTX đang kiểm tra lại đơn này.' },
      vendorUser,
    );

    expect(message.authorSide).toBe('VENDOR');
  });

  it('refuses to add a message to a closed ticket', async () => {
    vi.mocked(repo.findById!).mockResolvedValue(ticket({ status: 'CLOSED' }));

    await expect(
      service.replyAsVendor(TICKET_ID, { body: 'Thêm một câu' }, vendorUser),
    ).rejects.toBeInstanceOf(SupportTicketTransitionError);
  });

  /*
   * A ticket opened by a shopper runs through `runAsCustomer`, never
   * `runAsPublic`: public mode leaves `app.user_id` empty and the transaction
   * is READ ONLY (`transaction.manager.ts:52,57`).
   */
  it('opens a shopper ticket in customer mode and records the first message', async () => {
    vi.mocked(repo.insertTicket!).mockResolvedValue(ticket());

    await service.createAsCustomer(
      {
        vendorId: VENDOR_A,
        category: 'COMPLAINT',
        subject: 'Sản phẩm giao tới bị ẩm',
        description: 'Gói trà bị ẩm khi nhận.',
      },
      { id: USER_ID, jti: 'test-session', email: 'khach@example.test', role: 'CUSTOMER' },
    );

    expect(txManager.runAsCustomer).toHaveBeenCalled();
    expect(repo.insertMessage).toHaveBeenCalledWith(
      TICKET_ID,
      USER_ID,
      'CUSTOMER',
      'Gói trà bị ẩm khi nhận.',
      dummyTx,
    );
  });
});
