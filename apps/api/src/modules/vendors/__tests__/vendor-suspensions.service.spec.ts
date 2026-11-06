import { beforeEach, describe, expect, it, vi } from 'vitest';

import { type AppConfig } from '@/config/index.js';
import { type CacheService } from '@/core/cache/index.js';
import { type Tx } from '@/core/database/drizzle.module.js';
import type { VendorSuspension } from '@/core/database/schema/vendor-suspensions.js';
import { type TransactionManager } from '@/core/database/transaction.manager.js';
import { ResourceConflictError } from '@/core/errors/app.error.js';
import { type MailService } from '@/core/mail/mail.service.js';
import {
  VendorAlreadySuspendedError,
  VendorNotSuspendedError,
  VendorSuspensionTooEarlyError,
} from '@/modules/vendors/errors/vendor-suspension.errors.js';
import { VendorNotFoundError } from '@/modules/vendors/errors/vendor.errors.js';
import { type VendorSuspensionsRepository } from '@/modules/vendors/vendor-suspensions.repository.js';
import { VendorSuspensionsService } from '@/modules/vendors/vendor-suspensions.service.js';
import { type VendorsService } from '@/modules/vendors/vendors.service.js';

const ADMIN_ID = '11111111-1111-4111-8111-111111111111';
const VENDOR_ID = '22222222-2222-4222-8222-222222222222';
const OWNER_ID = '33333333-3333-4333-8333-333333333333';
const dummyTx = {} as unknown as Tx;

function suspensionRow(overrides: Partial<VendorSuspension> = {}): VendorSuspension {
  return {
    id: 'susp-1',
    vendorId: VENDOR_ID,
    reason: 'Tỷ lệ huỷ vượt 10%',
    source: 'MANUAL',
    startsAt: new Date('2026-11-01T03:00:00.000Z'),
    minLiftedAt: new Date('2026-11-08T03:00:00.000Z'),
    liftedAt: null,
    liftedByUserId: null,
    liftNote: null,
    createdByUserId: ADMIN_ID,
    createdAt: new Date('2026-11-01T03:00:00.000Z'),
    ...overrides,
  };
}

describe('VendorSuspensionsService', () => {
  let repo: { [K in keyof VendorSuspensionsRepository]: ReturnType<typeof vi.fn> };
  let vendors: { updateOperation: ReturnType<typeof vi.fn> };
  let cache: { invalidateCatalog: ReturnType<typeof vi.fn> };
  let mail: { sendNotificationMail: ReturnType<typeof vi.fn> };
  let order: string[];
  let service: VendorSuspensionsService;

  beforeEach(() => {
    order = [];
    repo = {
      lockVendor: vi.fn().mockResolvedValue({
        id: VENDOR_ID,
        name: 'HTX Lúa Vàng',
        displayName: 'HTX Lúa Vàng ST25',
        operationalStatus: 'READY_FOR_SALE',
      }),
      findOpen: vi.fn().mockResolvedValue(undefined),
      create: vi.fn().mockResolvedValue(suspensionRow()),
      setOffline: vi.fn(),
      liftIfDue: vi.fn(),
      findOwnerContacts: vi
        .fn()
        .mockResolvedValue([{ userId: OWNER_ID, email: 'chu@htx.test', fullName: 'Chủ nhiệm' }]),
      notify: vi.fn(),
      audit: vi.fn(),
    };
    vendors = { updateOperation: vi.fn() };
    cache = {
      invalidateCatalog: vi.fn().mockImplementation(() => {
        order.push('invalidate');
        return Promise.resolve();
      }),
    };
    mail = {
      sendNotificationMail: vi.fn().mockImplementation(() => {
        order.push('mail');
        return Promise.resolve(true);
      }),
    };
    const txManager = {
      runAsAdmin: vi
        .fn()
        .mockImplementation(async (_userId: string, fn: (tx: Tx) => Promise<unknown>) => {
          const result = await fn(dummyTx);
          order.push('commit');
          return result;
        }),
    };

    service = new VendorSuspensionsService(
      repo as unknown as VendorSuspensionsRepository,
      vendors as unknown as VendorsService,
      txManager as unknown as TransactionManager,
      cache as unknown as CacheService,
      mail as unknown as MailService,
      { appName: 'OCOPify' } as unknown as AppConfig,
    );
  });

  describe('suspend', () => {
    it('opens a suspension, takes the shop offline, audits and tells the owner', async () => {
      const view = await service.suspend(VENDOR_ID, ADMIN_ID, { reason: 'Tỷ lệ huỷ vượt 10%' });

      expect(repo.create).toHaveBeenCalledWith(
        { vendorId: VENDOR_ID, reason: 'Tỷ lệ huỷ vượt 10%', createdByUserId: ADMIN_ID },
        dummyTx,
      );
      expect(repo.setOffline).toHaveBeenCalledWith(VENDOR_ID, dummyTx);
      expect(repo.audit).toHaveBeenCalledWith(
        expect.objectContaining({
          action: 'VENDOR_SUSPENDED',
          actorId: ADMIN_ID,
          beforeState: { operationalStatus: 'READY_FOR_SALE' },
        }),
        dummyTx,
      );
      expect(repo.notify).toHaveBeenCalledWith(
        [
          expect.objectContaining({
            userId: OWNER_ID,
            category: 'SYSTEM',
            actionLink: '/vendor',
            referenceId: 'vendor-suspension:susp-1',
          }),
        ],
        dummyTx,
      );
      expect(mail.sendNotificationMail).toHaveBeenCalledWith(
        expect.objectContaining({ toEmail: 'chu@htx.test', ctaPath: '/vendor' }),
      );
      expect(view).toMatchObject({
        id: 'susp-1',
        minLiftedAt: '2026-11-08T03:00:00.000Z',
        liftedAt: null,
      });
    });

    it('retires the catalog cache and sends mail only after the commit', async () => {
      await service.suspend(VENDOR_ID, ADMIN_ID, { reason: 'Vi phạm' });

      expect(order).toEqual(['commit', 'invalidate', 'mail']);
    });

    it('keeps the suspension when a mail cannot be sent', async () => {
      mail.sendNotificationMail.mockRejectedValue(new Error('smtp down'));

      await expect(service.suspend(VENDOR_ID, ADMIN_ID, { reason: 'Vi phạm' })).resolves.toEqual(
        expect.objectContaining({ id: 'susp-1' }),
      );
    });

    it('refuses an unknown shop with 404', async () => {
      repo.lockVendor.mockResolvedValue(undefined);

      await expect(service.suspend(VENDOR_ID, ADMIN_ID, { reason: 'x' })).rejects.toBeInstanceOf(
        VendorNotFoundError,
      );
      expect(repo.create).not.toHaveBeenCalled();
    });

    it('refuses a second suspension while one is open, without touching the cache', async () => {
      repo.findOpen.mockResolvedValue(suspensionRow());

      await expect(service.suspend(VENDOR_ID, ADMIN_ID, { reason: 'x' })).rejects.toBeInstanceOf(
        VendorAlreadySuspendedError,
      );
      expect(repo.create).not.toHaveBeenCalled();
      expect(cache.invalidateCatalog).not.toHaveBeenCalled();
      expect(mail.sendNotificationMail).not.toHaveBeenCalled();
    });
  });

  describe('lift', () => {
    const liftedRow = suspensionRow({
      liftedAt: new Date('2026-11-09T03:00:00.000Z'),
      liftedByUserId: ADMIN_ID,
      liftNote: 'Đã khắc phục',
    });

    it('refuses with 409 when there is no open suspension', async () => {
      await expect(service.lift(VENDOR_ID, ADMIN_ID, {})).rejects.toBeInstanceOf(
        VendorNotSuspendedError,
      );
    });

    it('refuses with 409 before the seven-day floor and does not try to reopen', async () => {
      repo.findOpen.mockResolvedValue(suspensionRow());
      repo.liftIfDue.mockResolvedValue(undefined);

      const attempt = service.lift(VENDOR_ID, ADMIN_ID, { note: 'sớm' });

      await expect(attempt).rejects.toBeInstanceOf(VendorSuspensionTooEarlyError);
      await expect(attempt).rejects.toMatchObject({
        status: 409,
        code: 'VENDOR_SUSPENSION_TOO_EARLY',
      });
      expect(repo.audit).not.toHaveBeenCalled();
      expect(vendors.updateOperation).not.toHaveBeenCalled();
    });

    it('closes the suspension, then reopens through updateOperation', async () => {
      repo.findOpen.mockResolvedValue(suspensionRow());
      repo.liftIfDue.mockResolvedValue(liftedRow);
      vendors.updateOperation.mockResolvedValue({ operationalStatus: 'READY_FOR_SALE' });

      const result = await service.lift(VENDOR_ID, ADMIN_ID, { note: 'Đã khắc phục' });

      expect(repo.liftIfDue).toHaveBeenCalledWith(
        'susp-1',
        { liftedByUserId: ADMIN_ID, note: 'Đã khắc phục' },
        dummyTx,
      );
      expect(repo.audit).toHaveBeenCalledWith(
        expect.objectContaining({ action: 'VENDOR_SUSPENSION_LIFTED' }),
        dummyTx,
      );
      expect(vendors.updateOperation).toHaveBeenCalledWith(VENDOR_ID, ADMIN_ID, {
        operationalStatus: 'READY_FOR_SALE',
      });
      expect(order[0]).toBe('commit');
      expect(result).toMatchObject({
        reopened: true,
        operationalStatus: 'READY_FOR_SALE',
        reopenBlockedReason: null,
        suspension: { liftedAt: '2026-11-09T03:00:00.000Z', liftNote: 'Đã khắc phục' },
      });
    });

    it('stores an empty note as null', async () => {
      repo.findOpen.mockResolvedValue(suspensionRow());
      repo.liftIfDue.mockResolvedValue(liftedRow);
      vendors.updateOperation.mockResolvedValue({ operationalStatus: 'READY_FOR_SALE' });

      await service.lift(VENDOR_ID, ADMIN_ID, { note: '' });

      expect(repo.liftIfDue).toHaveBeenCalledWith(
        'susp-1',
        { liftedByUserId: ADMIN_ID, note: null },
        dummyTx,
      );
    });

    it('leaves the shop OFFLINE and says why when a selling condition fails', async () => {
      repo.findOpen.mockResolvedValue(suspensionRow());
      repo.liftIfDue.mockResolvedValue(liftedRow);
      vendors.updateOperation.mockRejectedValue(new ResourceConflictError('Thiếu logo'));

      const result = await service.lift(VENDOR_ID, ADMIN_ID, {});

      expect(result).toMatchObject({
        reopened: false,
        operationalStatus: 'OFFLINE',
        reopenBlockedReason: 'Thiếu logo',
      });
    });

    it('lets an unexpected reopen failure surface', async () => {
      repo.findOpen.mockResolvedValue(suspensionRow());
      repo.liftIfDue.mockResolvedValue(liftedRow);
      vendors.updateOperation.mockRejectedValue(new Error('connection reset'));

      await expect(service.lift(VENDOR_ID, ADMIN_ID, {})).rejects.toThrow('connection reset');
    });
  });
});
