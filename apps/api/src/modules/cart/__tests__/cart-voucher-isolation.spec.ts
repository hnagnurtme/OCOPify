import { BadRequestException } from '@nestjs/common';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { AuthContext } from '@/common/index.js';
import * as schema from '@/core/database/schema/index.js';
import type { TransactionManager } from '@/core/database/transaction.manager.js';
import type { BrowsingSessionsService } from '@/modules/browsing-sessions/index.js';
import type { CartRepository } from '@/modules/cart/cart.repository.js';
import { CartService } from '@/modules/cart/cart.service.js';

describe('CartService - refund voucher ownership isolation', () => {
  let service: CartService;
  let mockTxManager: Partial<TransactionManager>;
  let mockTx: {
    select: ReturnType<typeof vi.fn>;
    update: ReturnType<typeof vi.fn>;
  };

  const ownerUserId = 'owner-user-1';
  const otherUserId = 'other-user-2';

  const makeActor = (id: string): AuthContext =>
    ({
      id,
      role: 'CUSTOMER',
      email: `${id}@example.com`,
      sessionId: 'sess-1',
    }) as unknown as AuthContext;

  beforeEach(() => {
    mockTx = {
      select: vi.fn(),
      update: vi.fn().mockReturnValue({
        set: vi.fn().mockReturnValue({
          where: vi.fn().mockResolvedValue([]),
        }),
      }),
    };

    mockTxManager = {
      run: vi
        .fn()
        .mockImplementation((_opts: unknown, cb: (tx: unknown) => Promise<unknown>) => cb(mockTx)),
    };

    const mockCartRepo = {
      findCartByUserId: vi.fn().mockResolvedValue({
        id: 'cart-1',
        userId: otherUserId,
        appliedPlatformVoucherId: null,
      }),
    } as unknown as CartRepository;

    service = new CartService(
      mockTxManager as TransactionManager,
      mockCartRepo,
      {} as unknown as BrowsingSessionsService,
    );
  });

  it('rejects applying a refund voucher owned by another buyer', async () => {
    mockTx.select.mockImplementation(() => ({
      from: (table: unknown) => ({
        where: () => ({
          limit: () => {
            if (table === schema.platformVouchers) {
              return Promise.resolve([
                {
                  id: 'pv-rfd-1',
                  code: 'RFD-1234-DRY-01',
                  expiresAt: new Date(Date.now() + 86_400_000),
                  usageLimit: 1,
                  usedCount: 0,
                  isActive: true,
                },
              ]);
            }
            if (table === schema.refunds) {
              return Promise.resolve([{ buyerId: ownerUserId }]);
            }
            return Promise.resolve([]);
          },
        }),
      }),
    }));

    await expect(
      service.applyPlatformVoucher({ code: 'RFD-1234-DRY-01' }, makeActor(otherUserId)),
    ).rejects.toThrow(BadRequestException);

    expect(mockTx.update).not.toHaveBeenCalled();
  });

  it('rejects applying a platform voucher whose usageLimit is already exhausted', async () => {
    mockTx.select.mockImplementation(() => ({
      from: (table: unknown) => ({
        where: () => ({
          limit: () => {
            if (table === schema.platformVouchers) {
              return Promise.resolve([
                {
                  id: 'pv-spent-1',
                  code: 'RFD-9999-DRY-01',
                  expiresAt: new Date(Date.now() + 86_400_000),
                  usageLimit: 1,
                  usedCount: 1,
                  isActive: true,
                },
              ]);
            }
            return Promise.resolve([]);
          },
        }),
      }),
    }));

    await expect(
      service.applyPlatformVoucher({ code: 'RFD-9999-DRY-01' }, makeActor(ownerUserId)),
    ).rejects.toThrow(BadRequestException);

    expect(mockTx.update).not.toHaveBeenCalled();
  });
});
