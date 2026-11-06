import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { AuthContext } from '@/common/index.js';
import type { Tx } from '@/core/database/drizzle.module.js';
import type { TransactionManager } from '@/core/database/transaction.manager.js';
import { InvalidOtpError, OtpCooldownActiveError } from '@/core/errors/app.error.js';
import type { MailService } from '@/core/mail/index.js';
import type { OtpChallengeService } from '@/core/otp/index.js';
import {
  BankAccountHolderMismatchError,
  BankChangeAlreadyPendingError,
  BankChangeNotPendingError,
  BankChangeOtpSendLimitError,
  BankNotAvailableError,
  BankPayoutForbiddenError,
} from '@/modules/vendors/errors/vendor-bank-account.errors.js';
import type {
  BankAccountRow,
  BankRow,
  VendorBankAccountRepository,
} from '@/modules/vendors/vendor-bank-account.repository.js';
import { VendorBankAccountService } from '@/modules/vendors/vendor-bank-account.service.js';

const VENDOR = '11111111-1111-1111-1111-111111111111';
const USER = '22222222-2222-2222-2222-222222222222';
const FULL_NUMBER = '0123456789012';

const tx = {} as unknown as Tx;

function owner(overrides: Partial<AuthContext> = {}): AuthContext {
  return {
    id: USER,
    jti: 'jti',
    email: 'trung@gmail.com',
    role: 'CUSTOMER',
    activeVendorId: VENDOR,
    activeVendorRole: 'OWNER',
    memberships: [{ vendorId: VENDOR, role: 'OWNER', status: 'ACTIVE' }],
    ...overrides,
  };
}

function row(overrides: Partial<BankAccountRow> = {}): BankAccountRow {
  return {
    id: 'pending-1',
    vendorId: VENDOR,
    bankCode: 'VCB',
    bankName: 'Vietcombank',
    accountNumber: FULL_NUMBER,
    accountHolder: 'HTX TRA SUOI GIANG',
    status: 'PENDING_OTP',
    sourceApplicationId: null,
    requestedByUserId: USER,
    expiresAt: new Date(Date.now() + 10 * 60_000),
    otpSendCount: 1,
    activatedAt: null,
    supersededAt: null,
    cancelledAt: null,
    createdAt: new Date(),
    updatedAt: new Date(),
    ...overrides,
  };
}

const bank: BankRow = {
  id: 'b1',
  code: 'VCB',
  name: 'Vietcombank',
  shortName: 'VCB',
  sortOrder: 1,
  isActive: true,
  createdAt: new Date(),
  updatedAt: new Date(),
};

describe('VendorBankAccountService', () => {
  const repo = {
    findActive: vi.fn(),
    findPendingForUpdate: vi.fn(),
    findBank: vi.fn(),
    findVendorLegalNames: vi.fn(),
    insertPending: vi.fn(),
    incrementSendCount: vi.fn(),
    markExpired: vi.fn(),
    markCancelled: vi.fn(),
    activate: vi.fn(),
    audit: vi.fn(),
    findOwnerRecipients: vi.fn(),
  };
  const otp = {
    issue: vi.fn(),
    verify: vi.fn(),
    revoke: vi.fn(),
    inspect: vi.fn(),
  };
  const mail = { sendBankChangeOtpMail: vi.fn(), sendNotificationMail: vi.fn() };
  const txManager = {
    runInRequestContext: vi.fn(async (fn: (t: Tx) => Promise<unknown>) => fn(tx)),
    runAsAdmin: vi.fn(async (_reason: string, fn: (t: Tx) => Promise<unknown>) => fn(tx)),
  };
  let service: VendorBankAccountService;

  const issued = {
    code: '123456',
    otpExpiresAt: new Date(Date.now() + 300_000),
    resendAvailableAt: new Date(Date.now() + 60_000),
  };

  beforeEach(() => {
    vi.clearAllMocks();
    repo.findBank.mockResolvedValue(bank);
    repo.findVendorLegalNames.mockResolvedValue({
      name: 'HTX Trà Suối Giàng',
      legalRepresentativeName: 'Giàng A Páo',
    });
    repo.findPendingForUpdate.mockResolvedValue(null);
    repo.findActive.mockResolvedValue(null);
    repo.insertPending.mockResolvedValue(row());
    otp.issue.mockResolvedValue(issued);
    otp.verify.mockResolvedValue(undefined);
    otp.inspect.mockResolvedValue({ otpExpiresAt: null, resendAvailableAt: null });
    service = new VendorBankAccountService(
      repo as unknown as VendorBankAccountRepository,
      txManager as unknown as TransactionManager,
      otp as unknown as OtpChallengeService,
      mail as unknown as MailService,
    );
  });

  const request = {
    bankCode: 'VCB',
    accountNumber: '0123 4567 89012',
    accountHolder: 'htx trà suối giàng',
  };

  describe('permissions', () => {
    it.each(['ADMIN', 'STAFF'] as const)('refuses %s on every write', async (role) => {
      const user = owner({
        activeVendorRole: role,
        memberships: [{ vendorId: VENDOR, role, status: 'ACTIVE' }],
      });
      await expect(service.requestChange(request, user)).rejects.toBeInstanceOf(
        BankPayoutForbiddenError,
      );
      await expect(service.resendOtp(user)).rejects.toBeInstanceOf(BankPayoutForbiddenError);
      await expect(service.verifyChange('123456', user)).rejects.toBeInstanceOf(
        BankPayoutForbiddenError,
      );
      await expect(service.cancelChange(user)).rejects.toBeInstanceOf(BankPayoutForbiddenError);
    });
  });

  describe('requestChange', () => {
    it('stores a normalised account, sends the code and never returns the full number', async () => {
      const view = await service.requestChange(request, owner());

      expect(repo.insertPending).toHaveBeenCalledWith(
        expect.objectContaining({
          accountNumber: FULL_NUMBER,
          accountHolder: 'HTX TRA SUOI GIANG',
        }),
        tx,
      );
      expect(mail.sendBankChangeOtpMail).toHaveBeenCalledWith(
        expect.objectContaining({
          toEmail: 'trung@gmail.com',
          otp: '123456',
          accountLast4: '9012',
        }),
      );
      expect(JSON.stringify(view)).not.toContain(FULL_NUMBER);
      expect(view.accountNumberMasked).toBe('••••9012');
      expect(view.deliveryHint).toBe('tr*****@gmail.com');
    });

    it('audits with the bank code and last four digits only', async () => {
      await service.requestChange(request, owner());
      const entry = repo.audit.mock.calls[0]?.[0] as { action: string; metadata: unknown };
      expect(entry.action).toBe('VENDOR_BANK_CHANGE_REQUESTED');
      expect(entry.metadata).toEqual({ bankCode: 'VCB', accountLast4: '9012' });
    });

    it('returns 409 when a live request already exists', async () => {
      repo.findPendingForUpdate.mockResolvedValue(row());
      await expect(service.requestChange(request, owner())).rejects.toBeInstanceOf(
        BankChangeAlreadyPendingError,
      );
      expect(otp.issue).not.toHaveBeenCalled();
    });

    it('treats a lapsed request as absent and marks it expired', async () => {
      repo.findPendingForUpdate.mockResolvedValue(row({ expiresAt: new Date(Date.now() - 1000) }));
      await service.requestChange(request, owner());
      expect(repo.markExpired).toHaveBeenCalledWith('pending-1', tx);
      expect(otp.revoke).toHaveBeenCalled();
      expect(repo.insertPending).toHaveBeenCalled();
    });

    it('refuses a holder that is neither the entity nor its representative with 422', async () => {
      await expect(
        service.requestChange({ ...request, accountHolder: 'Nguyen Van Khac' }, owner()),
      ).rejects.toBeInstanceOf(BankAccountHolderMismatchError);
    });

    it('accepts the legal representative as holder', async () => {
      await service.requestChange({ ...request, accountHolder: 'GIANG A PAO' }, owner());
      expect(repo.insertPending).toHaveBeenCalled();
    });

    it('refuses a bank that is switched off', async () => {
      repo.findBank.mockResolvedValue({ ...bank, isActive: false });
      await expect(service.requestChange(request, owner())).rejects.toBeInstanceOf(
        BankNotAvailableError,
      );
    });

    it('turns a unique-index race into 409', async () => {
      repo.insertPending.mockRejectedValue(
        Object.assign(new Error('failed'), {
          cause: Object.assign(new Error('dup'), { code: '23505' }),
        }),
      );
      await expect(service.requestChange(request, owner())).rejects.toBeInstanceOf(
        BankChangeAlreadyPendingError,
      );
    });
  });

  describe('resendOtp', () => {
    it('refuses the sixth send', async () => {
      repo.findPendingForUpdate.mockResolvedValue(row({ otpSendCount: 5 }));
      await expect(service.resendOtp(owner())).rejects.toBeInstanceOf(BankChangeOtpSendLimitError);
      expect(otp.issue).not.toHaveBeenCalled();
    });

    it('counts nothing when the cooldown refuses', async () => {
      repo.findPendingForUpdate.mockResolvedValue(row());
      otp.issue.mockRejectedValue(new OtpCooldownActiveError(42));
      await expect(service.resendOtp(owner())).rejects.toBeInstanceOf(OtpCooldownActiveError);
      expect(repo.incrementSendCount).not.toHaveBeenCalled();
    });

    it('sends a fresh code and counts it', async () => {
      repo.findPendingForUpdate.mockResolvedValue(row({ otpSendCount: 2 }));
      await service.resendOtp(owner());
      expect(repo.incrementSendCount).toHaveBeenCalledWith('pending-1', tx);
      expect(mail.sendBankChangeOtpMail).toHaveBeenCalled();
    });
  });

  describe('verifyChange', () => {
    it('activates in one transaction, supersedes via the repository and mails every owner', async () => {
      const pending = row();
      const activated = row({ status: 'ACTIVE', activatedAt: new Date() });
      repo.findPendingForUpdate.mockResolvedValue(pending);
      repo.activate.mockResolvedValue(activated);
      repo.findOwnerRecipients.mockResolvedValue([
        { email: 'a@x.vn', fullName: 'A' },
        { email: 'b@x.vn', fullName: 'B' },
      ]);

      const result = await service.verifyChange('123456', owner());

      expect(otp.verify).toHaveBeenCalledWith(expect.anything(), 'pending-1', '123456');
      expect(repo.activate).toHaveBeenCalledWith(pending, tx);
      expect(result.active.accountNumberMasked).toBe('••••9012');
      expect(mail.sendNotificationMail).toHaveBeenCalledTimes(2);
      const notice = mail.sendNotificationMail.mock.calls[0]?.[0] as { facts: unknown };
      expect(JSON.stringify(notice.facts)).not.toContain(FULL_NUMBER);
    });

    it('audits a wrong code and rethrows', async () => {
      repo.findPendingForUpdate.mockResolvedValue(row());
      otp.verify.mockRejectedValue(new InvalidOtpError());
      await expect(service.verifyChange('000000', owner())).rejects.toBeInstanceOf(InvalidOtpError);
      const entry = repo.audit.mock.calls[0]?.[0] as { action: string };
      expect(entry.action).toBe('VENDOR_BANK_CHANGE_OTP_FAILED');
      expect(repo.activate).not.toHaveBeenCalled();
    });

    it('refuses when nothing is pending', async () => {
      await expect(service.verifyChange('123456', owner())).rejects.toBeInstanceOf(
        BankChangeNotPendingError,
      );
    });
  });

  describe('cancelChange', () => {
    it('cancels and revokes the code', async () => {
      repo.findPendingForUpdate.mockResolvedValue(row());
      await service.cancelChange(owner());
      expect(repo.markCancelled).toHaveBeenCalledWith('pending-1', tx);
      expect(otp.revoke).toHaveBeenCalledWith(expect.anything(), 'pending-1');
    });

    it('is a no-op without a pending request', async () => {
      await expect(service.cancelChange(owner())).resolves.toBeUndefined();
      expect(repo.markCancelled).not.toHaveBeenCalled();
    });
  });

  describe('getBankAccount', () => {
    it('lets any member read the masked account', async () => {
      repo.findActive.mockResolvedValue(row({ status: 'ACTIVE', activatedAt: new Date() }));
      const state = await service.getBankAccount(
        owner({
          activeVendorRole: 'STAFF',
          memberships: [{ vendorId: VENDOR, role: 'STAFF', status: 'ACTIVE' }],
        }),
      );
      expect(state.active?.accountNumberMasked).toBe('••••9012');
      expect(state.pending).toBeNull();
      expect(JSON.stringify(state)).not.toContain(FULL_NUMBER);
    });
  });
});
