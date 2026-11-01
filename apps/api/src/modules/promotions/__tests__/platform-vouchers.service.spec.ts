import { beforeEach, describe, expect, it, vi } from 'vitest';

import { type Tx } from '@/core/database/drizzle.module.js';
import { type PlatformVoucher } from '@/core/database/schema/platform-vouchers.js';
import { type TransactionManager } from '@/core/database/transaction.manager.js';
import {
  PlatformVoucherCodeConflictError,
  PlatformVoucherDiscountShapeError,
  PlatformVoucherExtensionError,
  PlatformVoucherHasUsageError,
  PlatformVoucherLockedError,
  PlatformVoucherNotFoundError,
  PlatformVoucherUsageLimitError,
  PlatformVoucherValidityWindowError,
} from '@/modules/promotions/errors/platform-voucher.errors.js';
import { derivePlatformVoucherState } from '@/modules/promotions/platform-voucher.mapper.js';
import { type PlatformVouchersRepository } from '@/modules/promotions/platform-vouchers.repository.js';
import {
  monthRange,
  PlatformVouchersService,
} from '@/modules/promotions/platform-vouchers.service.js';

const ACTOR = 'admin-1';
const HOUR = 3_600_000;

function makeVoucher(overrides: Partial<PlatformVoucher> = {}): PlatformVoucher {
  return {
    id: 'voucher-1',
    code: 'OCOP50',
    title: 'Giảm 50k',
    description: null,
    voucherScope: 'ORDER_DISCOUNT',
    discountType: 'FIXED_AMOUNT',
    discountValue: 50000,
    minOrderValueMinor: 0n,
    maxDiscountMinor: null,
    usageLimit: null,
    usedCount: 0,
    startsAt: new Date(Date.now() - HOUR),
    expiresAt: new Date(Date.now() + 24 * HOUR),
    isActive: true,
    createdAt: new Date(),
    updatedAt: new Date(),
    deletedAt: null,
    ...overrides,
  };
}

describe('PlatformVouchersService', () => {
  let service: PlatformVouchersService;
  let repo: Record<keyof PlatformVouchersRepository, ReturnType<typeof vi.fn>>;

  beforeEach(() => {
    repo = {
      findAll: vi.fn(),
      findById: vi.fn(),
      lockById: vi.fn(),
      findByCode: vi.fn(),
      insert: vi.fn(),
      update: vi.fn(),
      setActivation: vi.fn(),
      softDelete: vi.fn(),
      getStats: vi.fn(),
      findBudget: vi.fn().mockResolvedValue(null),
      lockBudget: vi.fn().mockResolvedValue(null),
      upsertBudget: vi.fn(),
      audit: vi.fn().mockResolvedValue(undefined),
    };

    const txManager = {
      runAsAdmin: vi
        .fn()
        .mockImplementation((_reason: string, fn: (tx: Tx) => Promise<unknown>) =>
          fn({} as unknown as Tx),
        ),
    };

    service = new PlatformVouchersService(
      repo as unknown as PlatformVouchersRepository,
      txManager as unknown as TransactionManager,
    );
  });

  describe('create', () => {
    const dto = {
      code: 'OCOP50',
      title: 'Giảm 50k',
      discountType: 'FIXED_AMOUNT' as const,
      discountValue: 50000,
      minOrderValueMinor: 0,
      startsAt: new Date(Date.now() - HOUR).toISOString(),
      expiresAt: new Date(Date.now() + HOUR).toISOString(),
      isActive: true,
    };

    it('rejects a live duplicate code with 409 and writes nothing', async () => {
      repo.findByCode.mockResolvedValue(makeVoucher());

      await expect(service.create(dto, ACTOR)).rejects.toBeInstanceOf(
        PlatformVoucherCodeConflictError,
      );
      expect(repo.insert).not.toHaveBeenCalled();
      expect(repo.audit).not.toHaveBeenCalled();
    });

    it('inserts and audits a new voucher', async () => {
      repo.findByCode.mockResolvedValue(null);
      repo.insert.mockResolvedValue(makeVoucher());

      const view = await service.create(dto, ACTOR);

      expect(view.state).toBe('RUNNING');
      expect(repo.audit).toHaveBeenCalledWith(
        ACTOR,
        'voucher-1',
        'PLATFORM_VOUCHER_CREATED',
        expect.anything(),
        expect.anything(),
      );
    });
  });

  describe('update', () => {
    it('404s on a missing voucher', async () => {
      repo.lockById.mockResolvedValue(null);

      await expect(service.update('x', { title: 'a' }, ACTOR)).rejects.toBeInstanceOf(
        PlatformVoucherNotFoundError,
      );
    });

    it('rejects a duplicate code when renaming', async () => {
      repo.lockById.mockResolvedValue(makeVoucher());
      repo.findByCode.mockResolvedValue(makeVoucher({ id: 'other', code: 'NEW' }));

      await expect(service.update('voucher-1', { code: 'NEW' }, ACTOR)).rejects.toBeInstanceOf(
        PlatformVoucherCodeConflictError,
      );
    });

    it('rejects an end date not after the start date', async () => {
      const current = makeVoucher();
      repo.lockById.mockResolvedValue(current);

      await expect(
        service.update('voucher-1', { expiresAt: current.startsAt.toISOString() }, ACTOR),
      ).rejects.toBeInstanceOf(PlatformVoucherValidityWindowError);
    });

    it('rejects a percentage above 100 assembled from the stored row', async () => {
      repo.lockById.mockResolvedValue(makeVoucher({ discountValue: 150 }));

      await expect(
        service.update('voucher-1', { discountType: 'PERCENTAGE' }, ACTOR),
      ).rejects.toBeInstanceOf(PlatformVoucherDiscountShapeError);
    });

    it('edits freely while nobody has used the voucher, and audits before/after', async () => {
      const current = makeVoucher();
      repo.lockById.mockResolvedValue(current);
      repo.update.mockResolvedValue(makeVoucher({ title: 'Mới' }));

      const view = await service.update('voucher-1', { title: 'Mới', discountValue: 70000 }, ACTOR);

      expect(view.title).toBe('Mới');
      expect(repo.audit).toHaveBeenCalledWith(
        ACTOR,
        'voucher-1',
        'PLATFORM_VOUCHER_UPDATED',
        expect.objectContaining({ before: expect.anything(), after: expect.anything() }),
        expect.anything(),
      );
    });

    describe('after the first redemption (Q36)', () => {
      const used = () =>
        makeVoucher({ usedCount: 5, usageLimit: 10, expiresAt: new Date(Date.now() + HOUR) });

      it.each([
        ['code', { code: 'OCOP99' }],
        ['discountType', { discountType: 'PERCENTAGE' as const }],
        ['discountValue', { discountValue: 1 }],
        ['minOrderValueMinor', { minOrderValueMinor: 1 }],
        ['maxDiscountMinor', { maxDiscountMinor: null }],
        ['startsAt', { startsAt: new Date().toISOString() }],
      ])('locks %s', async (field, dto) => {
        repo.lockById.mockResolvedValue(used());

        await expect(service.update('voucher-1', dto, ACTOR)).rejects.toMatchObject({
          constructor: PlatformVoucherLockedError,
          details: { fields: [field] },
        });
        expect(repo.update).not.toHaveBeenCalled();
      });

      it('rejects a locked field even when sent next to an editable one', async () => {
        repo.lockById.mockResolvedValue(used());

        await expect(
          service.update('voucher-1', { title: 'x', discountValue: 1 }, ACTOR),
        ).rejects.toMatchObject({ constructor: PlatformVoucherLockedError });
        expect(repo.update).not.toHaveBeenCalled();
      });

      it('accepts a new title and description, and audits both', async () => {
        const current = used();
        const renamed = { ...current, title: 'Giảm 60k', description: 'Mô tả mới' };
        repo.lockById.mockResolvedValue(current);
        repo.update.mockResolvedValue(renamed);

        const view = await service.update(
          'voucher-1',
          { title: 'Giảm 60k', description: 'Mô tả mới' },
          ACTOR,
        );

        expect(view.title).toBe('Giảm 60k');
        expect(view.lockedFields).not.toContain('title');
        expect(view.lockedFields).not.toContain('description');
        expect(repo.audit).toHaveBeenCalledWith(
          ACTOR,
          'voucher-1',
          'PLATFORM_VOUCHER_UPDATED',
          {
            before: expect.objectContaining({ title: 'Giảm 50k', description: null }) as unknown,
            after: expect.objectContaining({
              title: 'Giảm 60k',
              description: 'Mô tả mới',
            }) as unknown,
          },
          expect.anything(),
        );
      });

      it('requires an extension to be later than the current expiry', async () => {
        const current = used();
        repo.lockById.mockResolvedValue(current);

        await expect(
          service.update('voucher-1', { expiresAt: current.expiresAt.toISOString() }, ACTOR),
        ).rejects.toBeInstanceOf(PlatformVoucherExtensionError);
      });

      it('accepts an extension', async () => {
        const current = used();
        repo.lockById.mockResolvedValue(current);
        repo.update.mockResolvedValue(current);

        await service.update(
          'voucher-1',
          { expiresAt: new Date(current.expiresAt.getTime() + HOUR).toISOString() },
          ACTOR,
        );

        expect(repo.update).toHaveBeenCalledOnce();
      });

      it('refuses a usage limit below used_count', async () => {
        repo.lockById.mockResolvedValue(used());

        await expect(service.update('voucher-1', { usageLimit: 4 }, ACTOR)).rejects.toBeInstanceOf(
          PlatformVoucherUsageLimitError,
        );
      });

      it('accepts a usage limit equal to used_count', async () => {
        repo.lockById.mockResolvedValue(used());
        repo.update.mockResolvedValue(used());

        await service.update('voucher-1', { usageLimit: 5 }, ACTOR);

        expect(repo.update).toHaveBeenCalledOnce();
      });
    });
  });

  describe('setActivation', () => {
    it('pauses and audits', async () => {
      repo.lockById.mockResolvedValue(makeVoucher());
      repo.setActivation.mockResolvedValue(makeVoucher({ isActive: false }));

      const view = await service.setActivation('voucher-1', false, ACTOR);

      expect(view.state).toBe('PAUSED');
      expect(repo.audit).toHaveBeenCalledWith(
        ACTOR,
        'voucher-1',
        'PLATFORM_VOUCHER_PAUSED',
        expect.anything(),
        expect.anything(),
      );
    });

    it('resumes and audits', async () => {
      repo.lockById.mockResolvedValue(makeVoucher({ isActive: false }));
      repo.setActivation.mockResolvedValue(makeVoucher());

      await service.setActivation('voucher-1', true, ACTOR);

      expect(repo.audit).toHaveBeenCalledWith(
        ACTOR,
        'voucher-1',
        'PLATFORM_VOUCHER_ACTIVATED',
        expect.anything(),
        expect.anything(),
      );
    });

    it('still pauses a voucher that has been used', async () => {
      repo.lockById.mockResolvedValue(makeVoucher({ usedCount: 3 }));
      repo.setActivation.mockResolvedValue(makeVoucher({ usedCount: 3, isActive: false }));

      await expect(service.setActivation('voucher-1', false, ACTOR)).resolves.toBeDefined();
    });
  });

  describe('remove', () => {
    it('soft-deletes an unused voucher and audits', async () => {
      repo.lockById.mockResolvedValue(makeVoucher());
      repo.softDelete.mockResolvedValue(makeVoucher());

      await service.remove('voucher-1', ACTOR);

      expect(repo.softDelete).toHaveBeenCalledOnce();
      expect(repo.audit).toHaveBeenCalledOnce();
    });

    it('answers 409 for a used voucher (Q36)', async () => {
      repo.lockById.mockResolvedValue(makeVoucher({ usedCount: 1 }));

      await expect(service.remove('voucher-1', ACTOR)).rejects.toBeInstanceOf(
        PlatformVoucherHasUsageError,
      );
      expect(repo.softDelete).not.toHaveBeenCalled();
      expect(repo.audit).not.toHaveBeenCalled();
    });

    it('404s on a missing voucher', async () => {
      repo.lockById.mockResolvedValue(null);

      await expect(service.remove('x', ACTOR)).rejects.toBeInstanceOf(PlatformVoucherNotFoundError);
    });
  });

  describe('getStats', () => {
    it('leaves the allocation null for a month with no budget', async () => {
      repo.getStats.mockResolvedValue({ runningCount: 2, monthlyUsageCount: 7, spentMinor: 900 });

      const stats = await service.getStats('2026-10', ACTOR);

      expect(repo.findBudget).toHaveBeenCalledWith('2026-10-01', expect.anything());
      expect(stats).toEqual({
        month: '2026-10',
        runningCount: 2,
        monthlyUsageCount: 7,
        budget: { allocatedMinor: null, spentMinor: 900 },
      });
    });

    it('returns the month budget, and reports an overspend without touching any voucher', async () => {
      repo.getStats.mockResolvedValue({ runningCount: 2, monthlyUsageCount: 7, spentMinor: 1500 });
      repo.findBudget.mockResolvedValue({
        month: '2026-10-01',
        amountMinor: 1000,
        updatedByUserId: ACTOR,
        updatedAt: new Date(),
      });

      const stats = await service.getStats('2026-10', ACTOR);

      expect(stats.budget).toEqual({ allocatedMinor: 1000, spentMinor: 1500 });
      expect(repo.setActivation).not.toHaveBeenCalled();
      expect(repo.update).not.toHaveBeenCalled();
    });
  });

  describe('setBudget', () => {
    const updatedAt = new Date('2026-11-01T03:00:00.000Z');

    it('creates the budget of a month and audits it with no before state', async () => {
      repo.upsertBudget.mockResolvedValue({
        month: '2026-11-01',
        amountMinor: 100_000_000,
        updatedByUserId: ACTOR,
        updatedAt,
      });

      const view = await service.setBudget('2026-11', 100_000_000, ACTOR);

      expect(view).toEqual({
        month: '2026-11',
        amountMinor: 100_000_000,
        updatedAt: updatedAt.toISOString(),
      });
      expect(repo.upsertBudget).toHaveBeenCalledWith(
        '2026-11-01',
        100_000_000,
        ACTOR,
        expect.anything(),
      );
      expect(repo.audit).toHaveBeenCalledWith(
        ACTOR,
        '2026-11-01',
        'PLATFORM_PROMOTION_BUDGET_SET',
        { before: null, after: { month: '2026-11', amountMinor: 100_000_000 } },
        expect.anything(),
        'PlatformPromotionBudget',
      );
    });

    it('replaces an existing budget and audits the old amount', async () => {
      repo.lockBudget.mockResolvedValue({
        month: '2026-11-01',
        amountMinor: 50,
        updatedByUserId: ACTOR,
        updatedAt,
      });
      repo.upsertBudget.mockResolvedValue({
        month: '2026-11-01',
        amountMinor: 80,
        updatedByUserId: ACTOR,
        updatedAt,
      });

      await service.setBudget('2026-11', 80, ACTOR);

      expect(repo.audit).toHaveBeenCalledWith(
        ACTOR,
        '2026-11-01',
        'PLATFORM_PROMOTION_BUDGET_SET',
        {
          before: { month: '2026-11', amountMinor: 50 },
          after: { month: '2026-11', amountMinor: 80 },
        },
        expect.anything(),
        'PlatformPromotionBudget',
      );
    });
  });
});

describe('monthRange', () => {
  it('spans a Vietnamese calendar month, expressed in UTC', () => {
    const { from, to } = monthRange('2026-10');

    expect(from.toISOString()).toBe('2026-09-30T17:00:00.000Z');
    expect(to.toISOString()).toBe('2026-10-31T17:00:00.000Z');
  });

  it('rolls December into the next year', () => {
    expect(monthRange('2026-12').to.toISOString()).toBe('2026-12-31T17:00:00.000Z');
  });
});

describe('derivePlatformVoucherState', () => {
  const now = new Date('2026-11-01T00:00:00Z');
  const base = {
    startsAt: new Date('2026-10-01T00:00:00Z'),
    expiresAt: new Date('2026-12-01T00:00:00Z'),
    usageLimit: null,
    usedCount: 0,
    isActive: true,
  };

  it.each([
    ['RUNNING', {}],
    ['SCHEDULED', { startsAt: new Date('2026-11-02T00:00:00Z') }],
    ['EXPIRED', { expiresAt: new Date('2026-10-31T00:00:00Z') }],
    ['EXPIRED', { usageLimit: 3, usedCount: 3 }],
    ['PAUSED', { isActive: false }],
    ['EXPIRED', { isActive: false, expiresAt: new Date('2026-10-31T00:00:00Z') }],
  ] as const)('derives %s', (expected, patch) => {
    expect(derivePlatformVoucherState({ ...base, ...patch }, now)).toBe(expected);
  });
});
