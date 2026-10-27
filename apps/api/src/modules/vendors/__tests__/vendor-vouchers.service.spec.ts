import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { AuthContext } from '@/common/index.js';
import { type Tx } from '@/core/database/drizzle.module.js';
import { type TransactionManager } from '@/core/database/transaction.manager.js';
import {
  VendorVoucherCodeConflictError,
  VendorVoucherLockedError,
  VendorVoucherNotFoundError,
  VendorVoucherUsageLimitError,
} from '@/modules/vendors/errors/vendor-ops.errors.js';
import { deriveVoucherStatus } from '@/modules/vendors/vendor-vouchers.mapper.js';
import {
  type VendorVoucherEntity,
  type VendorVouchersRepository,
} from '@/modules/vendors/vendor-vouchers.repository.js';
import { VendorVouchersService } from '@/modules/vendors/vendor-vouchers.service.js';

const VENDOR_A = '11111111-1111-1111-1111-111111111111';
const VENDOR_B = '22222222-2222-2222-2222-222222222222';
const VOUCHER_ID = '33333333-3333-3333-3333-333333333333';
const USER_ID = '44444444-4444-4444-4444-444444444444';

const dummyTx = {} as unknown as Tx;

function voucher(overrides: Partial<VendorVoucherEntity> = {}): VendorVoucherEntity {
  return {
    id: VOUCHER_ID,
    vendorId: VENDOR_A,
    code: 'TRASUOI15',
    title: 'Giảm 15% trà Suối Giàng',
    description: null,
    discountType: 'PERCENTAGE',
    discountValue: 15,
    minOrderValueMinor: 250_000n,
    maxDiscountMinor: 50_000n,
    usageLimit: 100,
    usedCount: 0,
    startsAt: new Date('2026-01-01T00:00:00Z'),
    expiresAt: new Date('2026-12-31T00:00:00Z'),
    isActive: true,
    createdAt: new Date('2026-01-01T00:00:00Z'),
    updatedAt: new Date('2026-01-01T00:00:00Z'),
    deletedAt: null,
    ...overrides,
  };
}

const user: AuthContext = {
  id: USER_ID,
  jti: 'test-session',
  email: 'owner@htx.test',
  role: 'VENDOR_ADMIN',
  activeVendorId: VENDOR_A,
  activeVendorRole: 'OWNER',
};

describe('deriveVoucherStatus', () => {
  const now = new Date('2026-06-01T00:00:00Z');

  it('reads a voucher whose window has not opened as SCHEDULED', () => {
    expect(
      deriveVoucherStatus(
        {
          startsAt: new Date('2026-07-01T00:00:00Z'),
          expiresAt: new Date('2026-08-01T00:00:00Z'),
          usageLimit: null,
          usedCount: 0,
          isActive: true,
        },
        now,
      ),
    ).toBe('SCHEDULED');
  });

  it('reads a fully redeemed voucher as EXHAUSTED', () => {
    expect(
      deriveVoucherStatus(
        {
          startsAt: new Date('2026-01-01T00:00:00Z'),
          expiresAt: new Date('2026-12-01T00:00:00Z'),
          usageLimit: 100,
          usedCount: 100,
          isActive: true,
        },
        now,
      ),
    ).toBe('EXHAUSTED');
  });

  it('reads a paused voucher as PAUSED', () => {
    expect(
      deriveVoucherStatus(
        {
          startsAt: new Date('2026-01-01T00:00:00Z'),
          expiresAt: new Date('2026-12-01T00:00:00Z'),
          usageLimit: null,
          usedCount: 0,
          isActive: false,
        },
        now,
      ),
    ).toBe('PAUSED');
  });

  /*
   * The order of the checks is the contract, not an accident: a voucher that
   * is both expired and switched off reads as expired, because "Đang tắt"
   * invites a shop to switch it back on and nothing would happen.
   */
  it('prefers EXPIRED over PAUSED when a voucher is both', () => {
    expect(
      deriveVoucherStatus(
        {
          startsAt: new Date('2026-01-01T00:00:00Z'),
          expiresAt: new Date('2026-05-01T00:00:00Z'),
          usageLimit: null,
          usedCount: 0,
          isActive: false,
        },
        now,
      ),
    ).toBe('EXPIRED');
  });

  it('reads a live voucher as RUNNING', () => {
    expect(
      deriveVoucherStatus(
        {
          startsAt: new Date('2026-01-01T00:00:00Z'),
          expiresAt: new Date('2026-12-01T00:00:00Z'),
          usageLimit: 100,
          usedCount: 42,
          isActive: true,
        },
        now,
      ),
    ).toBe('RUNNING');
  });
});

describe('VendorVouchersService', () => {
  let service: VendorVouchersService;
  let repo: Partial<VendorVouchersRepository>;
  let txManager: Partial<TransactionManager>;

  beforeEach(() => {
    repo = {
      findById: vi.fn(),
      lockById: vi.fn(),
      findByCode: vi.fn().mockResolvedValue(null),
      insert: vi.fn(),
      update: vi.fn(),
      setActivation: vi.fn(),
      softDelete: vi.fn(),
      audit: vi.fn(),
    };

    txManager = {
      runInRequestContext: vi
        .fn()
        .mockImplementation((callback: (tx: Tx) => Promise<unknown>) => callback(dummyTx)),
    };

    service = new VendorVouchersService(
      repo as VendorVouchersRepository,
      txManager as TransactionManager,
    );
  });

  it("answers 404, not 403, for another cooperative's voucher", async () => {
    vi.mocked(repo.findById!).mockResolvedValue(voucher({ vendorId: VENDOR_B }));

    await expect(service.getVoucher(VOUCHER_ID, user)).rejects.toBeInstanceOf(
      VendorVoucherNotFoundError,
    );
  });

  it('refuses to change the discount of a voucher somebody has redeemed', async () => {
    vi.mocked(repo.lockById!).mockResolvedValue(voucher({ usedCount: 3 }));

    await expect(
      service.updateVoucher(VOUCHER_ID, { discountValue: 30 }, user),
    ).rejects.toBeInstanceOf(VendorVoucherLockedError);
    expect(repo.update).not.toHaveBeenCalled();
  });

  it('still allows extending a redeemed voucher', async () => {
    vi.mocked(repo.lockById!).mockResolvedValue(voucher({ usedCount: 3 }));
    vi.mocked(repo.update!).mockResolvedValue(
      voucher({ usedCount: 3, expiresAt: new Date('2027-01-31T00:00:00Z') }),
    );

    const updated = await service.updateVoucher(
      VOUCHER_ID,
      { expiresAt: '2027-01-31T00:00:00.000Z' },
      user,
    );

    expect(updated.expiresAt).toBe('2027-01-31T00:00:00.000Z');
  });

  it('refuses a usage limit below the number of redemptions', async () => {
    vi.mocked(repo.lockById!).mockResolvedValue(voucher({ usedCount: 42 }));

    await expect(
      service.updateVoucher(VOUCHER_ID, { usageLimit: 10 }, user),
    ).rejects.toBeInstanceOf(VendorVoucherUsageLimitError);
  });

  it('answers 409 when the code is already taken by a live voucher', async () => {
    vi.mocked(repo.findByCode!).mockResolvedValue(voucher());

    await expect(
      service.createVoucher(
        {
          code: 'TRASUOI15',
          title: 'Trùng mã',
          discountType: 'PERCENTAGE',
          discountValue: 10,
          minOrderValueMinor: 0,
          startsAt: '2026-02-01T00:00:00.000Z',
          expiresAt: '2026-03-01T00:00:00.000Z',
          isActive: true,
        },
        user,
      ),
    ).rejects.toBeInstanceOf(VendorVoucherCodeConflictError);
  });

  /*
   * `uq_vendor_vouchers_vendor_code` is partial — `WHERE deleted_at IS NULL` —
   * so a code released by a soft delete is free again. This is the behaviour
   * most likely to be "fixed" into a bug by a later change, hence the test.
   */
  it('lets a soft-deleted code be used again', async () => {
    vi.mocked(repo.findByCode!).mockResolvedValue(null);
    vi.mocked(repo.insert!).mockResolvedValue(voucher());

    const created = await service.createVoucher(
      {
        code: 'TRASUOI15',
        title: 'Dùng lại mã cũ',
        discountType: 'PERCENTAGE',
        discountValue: 15,
        minOrderValueMinor: 250_000,
        startsAt: '2026-01-01T00:00:00.000Z',
        expiresAt: '2026-12-31T00:00:00.000Z',
        isActive: true,
      },
      user,
    );

    expect(created.code).toBe('TRASUOI15');
    expect(repo.insert).toHaveBeenCalled();
  });

  it('never writes usedCount, whatever the request carried', async () => {
    vi.mocked(repo.lockById!).mockResolvedValue(voucher());
    vi.mocked(repo.update!).mockResolvedValue(voucher({ title: 'Tên mới' }));

    await service.updateVoucher(VOUCHER_ID, { title: 'Tên mới' }, user);

    const [, patch] = vi.mocked(repo.update!).mock.calls[0] ?? [];
    expect(patch).not.toHaveProperty('usedCount');
  });
});
