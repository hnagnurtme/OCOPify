import { subject } from '@casl/ability';
import { Inject, Injectable, Logger } from '@nestjs/common';

import { defineAbilityFor } from '@repo/shared-types';

import type { AuthContext } from '@/common/index.js';
import type { Tx } from '@/core/database/drizzle.module.js';
import { TransactionManager } from '@/core/database/transaction.manager.js';
import { InvalidOtpError } from '@/core/errors/app.error.js';
import { MailService } from '@/core/mail/index.js';
import { OtpChallengeService, otpChannelFor } from '@/core/otp/index.js';

import type { RequestBankChangeDto } from './dto/vendor-bank-account.dto.js';
import {
  BankAccountHolderMismatchError,
  BankAccountUnchangedError,
  BankChangeAlreadyPendingError,
  BankChangeNotPendingError,
  BankChangeOtpSendLimitError,
  BankNotAvailableError,
  BankPayoutForbiddenError,
} from './errors/vendor-bank-account.errors.js';
import { VendorNotFoundError } from './errors/vendor.errors.js';
import {
  toBankAccountView,
  toPendingChangeView,
  type BankAccountView,
  type PendingChangeView,
} from './vendor-bank-account.mapper.js';
import {
  VendorBankAccountRepository,
  type BankAccountRow,
} from './vendor-bank-account.repository.js';
import {
  holderMatchesVendor,
  lastFour,
  maskEmail,
  normalizeHolderName,
} from './vendor-bank-account.rules.js';
import { requireVendorId } from './vendor-ops.context.js';

/** How long a change request stays open, whatever happens to the code (DR-0053 §2). */
export const BANK_CHANGE_REQUEST_TTL_MS = 15 * 60 * 1000;
/** Codes one request may send, the first included. */
export const BANK_CHANGE_MAX_OTP_SENDS = 5;

export const BANK_CHANGE_OTP_PURPOSE = 'vendor-bank-change';
const CHANNEL = otpChannelFor(BANK_CHANGE_OTP_PURPOSE);

const BANK_CHANGE_RECIPIENT_NAME = 'chủ gian hàng';

export interface VendorBankAccountState {
  active: BankAccountView | null;
  pending: PendingChangeView | null;
}

/**
 * The shop's payout account and the OTP-confirmed way to change it (DR-0053).
 *
 * The account is never returned in full: every view carries `••••` and the
 * last four digits, and so does every audit row and mail.
 */
@Injectable()
export class VendorBankAccountService {
  private readonly logger = new Logger(VendorBankAccountService.name);

  constructor(
    @Inject(VendorBankAccountRepository) private readonly repo: VendorBankAccountRepository,
    @Inject(TransactionManager) private readonly txManager: TransactionManager,
    @Inject(OtpChallengeService) private readonly otp: OtpChallengeService,
    @Inject(MailService) private readonly mail: MailService,
  ) {}

  async getBankAccount(user: AuthContext): Promise<VendorBankAccountState> {
    const vendorId = requireVendorId(user);

    const { active, pending, bank, pendingBank } = await this.txManager.runInRequestContext(
      async (tx) => {
        const activeRow = await this.repo.findActive(vendorId, tx);
        const pendingRow = await this.loadLivePending(vendorId, tx);
        return {
          active: activeRow,
          pending: pendingRow,
          bank: activeRow ? await this.repo.findBank(activeRow.bankCode, tx) : null,
          pendingBank: pendingRow ? await this.repo.findBank(pendingRow.bankCode, tx) : null,
        };
      },
    );

    return {
      active: active ? toBankAccountView(active, bank) : null,
      pending: pending ? await this.pendingView(pending, pendingBank, user) : null,
    };
  }

  async requestChange(dto: RequestBankChangeDto, user: AuthContext): Promise<PendingChangeView> {
    const vendorId = this.requirePayoutAccess(user);
    const accountNumber = dto.accountNumber.replaceAll(/\s+/g, '');
    const accountHolder = normalizeHolderName(dto.accountHolder);

    const created = await this.runCatchingUnique(() =>
      this.txManager.runInRequestContext(async (tx) => {
        const bank = await this.repo.findBank(dto.bankCode, tx);
        if (bank?.isActive !== true) throw new BankNotAvailableError(dto.bankCode);

        const names = await this.repo.findVendorLegalNames(vendorId, tx);
        if (names === null) throw new VendorNotFoundError(vendorId);
        if (!holderMatchesVendor(accountHolder, names)) throw new BankAccountHolderMismatchError();

        if ((await this.loadLivePending(vendorId, tx)) !== null) {
          throw new BankChangeAlreadyPendingError();
        }

        const active = await this.repo.findActive(vendorId, tx);
        if (active?.bankCode === bank.code && active.accountNumber === accountNumber) {
          throw new BankAccountUnchangedError();
        }

        const row = await this.repo.insertPending(
          {
            vendorId,
            bankCode: bank.code,
            bankName: bank.name,
            accountNumber,
            accountHolder,
            requestedByUserId: user.id,
            expiresAt: new Date(Date.now() + BANK_CHANGE_REQUEST_TTL_MS),
          },
          tx,
        );
        const issued = await this.otp.issue(CHANNEL, row.id);
        await this.repo.audit(
          this.auditEntry(user, vendorId, row, 'VENDOR_BANK_CHANGE_REQUESTED'),
          tx,
        );

        return { row, bank, issued };
      }),
    );

    await this.sendOtpMail(user, created.row, created.issued.code);

    return toPendingChangeView(created.row, created.bank, created.issued, maskEmail(user.email));
  }

  async resendOtp(user: AuthContext): Promise<PendingChangeView> {
    const vendorId = this.requirePayoutAccess(user);

    const resent = await this.txManager.runInRequestContext(async (tx) => {
      const pending = await this.loadLivePending(vendorId, tx);
      if (pending === null) throw new BankChangeNotPendingError();
      if (pending.otpSendCount >= BANK_CHANGE_MAX_OTP_SENDS) {
        throw new BankChangeOtpSendLimitError(BANK_CHANGE_MAX_OTP_SENDS);
      }

      // Throws `OtpCooldownActiveError` (429) before anything is counted.
      const issued = await this.otp.issue(CHANNEL, pending.id);
      await this.repo.incrementSendCount(pending.id, tx);
      await this.repo.audit(
        this.auditEntry(user, vendorId, pending, 'VENDOR_BANK_CHANGE_OTP_RESENT'),
        tx,
      );
      return { pending, bank: await this.repo.findBank(pending.bankCode, tx), issued };
    });

    await this.sendOtpMail(user, resent.pending, resent.issued.code);

    return toPendingChangeView(resent.pending, resent.bank, resent.issued, maskEmail(user.email));
  }

  async verifyChange(code: string, user: AuthContext): Promise<{ active: BankAccountView }> {
    const vendorId = this.requirePayoutAccess(user);

    const pending = await this.txManager.runInRequestContext((tx) =>
      this.loadLivePending(vendorId, tx),
    );
    if (pending === null) throw new BankChangeNotPendingError();

    try {
      await this.otp.verify(CHANNEL, pending.id, code);
    } catch (error) {
      if (error instanceof InvalidOtpError) {
        // Its own transaction: a wrong guess changes no business data, so the
        // trail must not ride on a transaction that is about to roll back.
        await this.txManager.runInRequestContext((tx) =>
          this.repo.audit(
            this.auditEntry(user, vendorId, pending, 'VENDOR_BANK_CHANGE_OTP_FAILED'),
            tx,
          ),
        );
      }
      throw error;
    }

    const activated = await this.txManager.runInRequestContext(async (tx) => {
      const locked = await this.repo.findPendingForUpdate(vendorId, tx);
      if (locked?.id !== pending.id) throw new BankChangeNotPendingError();

      const row = await this.repo.activate(locked, tx);
      await this.repo.audit(
        this.auditEntry(user, vendorId, row, 'VENDOR_BANK_CHANGE_VERIFIED'),
        tx,
      );
      return { row, bank: await this.repo.findBank(row.bankCode, tx) };
    });

    await this.notifyOwners(vendorId, activated.row);

    return { active: toBankAccountView(activated.row, activated.bank) };
  }

  /** Idempotent: with nothing pending it does nothing and still succeeds. */
  async cancelChange(user: AuthContext): Promise<void> {
    const vendorId = this.requirePayoutAccess(user);

    const cancelled = await this.txManager.runInRequestContext(async (tx) => {
      const pending = await this.repo.findPendingForUpdate(vendorId, tx);
      if (pending === null) return null;

      await this.repo.markCancelled(pending.id, tx);
      await this.repo.audit(
        this.auditEntry(user, vendorId, pending, 'VENDOR_BANK_CHANGE_CANCELLED'),
        tx,
      );
      return pending;
    });

    if (cancelled !== null) await this.otp.revoke(CHANNEL, cancelled.id);
  }

  /**
   * The pending request, if it is still inside its 15 minutes. A lapsed one is
   * moved to `EXPIRED` here, on the next read or write, and its code dropped —
   * no job needed (DR-0053 §2).
   */
  private async loadLivePending(vendorId: string, tx: Tx): Promise<BankAccountRow | null> {
    const pending = await this.repo.findPendingForUpdate(vendorId, tx);
    if (pending === null) return null;

    if (pending.expiresAt !== null && pending.expiresAt.getTime() > Date.now()) return pending;

    await this.repo.markExpired(pending.id, tx);
    await this.otp.revoke(CHANNEL, pending.id);
    return null;
  }

  private async pendingView(
    pending: BankAccountRow,
    bank: Awaited<ReturnType<VendorBankAccountRepository['findBank']>>,
    user: AuthContext,
  ): Promise<PendingChangeView> {
    const live = await this.otp.inspect(CHANNEL, pending.id);
    return toPendingChangeView(pending, bank, live, maskEmail(user.email));
  }

  /**
   * Layer 2 of three (`PoliciesGuard` is layer 1, RLS layer 3): the guard asks
   * with a string subject, which drops CASL conditions, so the question is
   * asked again against the shop this session is bound to.
   */
  private requirePayoutAccess(user: AuthContext): string {
    const vendorId = requireVendorId(user);
    const allowed = defineAbilityFor(user).can(
      'manage',
      subject('Payout', { id: vendorId, vendorId }),
    );
    if (!allowed) throw new BankPayoutForbiddenError();
    return vendorId;
  }

  private auditEntry(user: AuthContext, vendorId: string, row: BankAccountRow, action: string) {
    return {
      actorId: user.id,
      vendorId,
      accountId: row.id,
      action,
      metadata: { bankCode: row.bankCode, accountLast4: lastFour(row.accountNumber) },
    };
  }

  /** The mail goes out after commit; a mail that fails leaves the owner able to resend. */
  private async sendOtpMail(user: AuthContext, row: BankAccountRow, otp: string): Promise<void> {
    try {
      await this.mail.sendBankChangeOtpMail({
        toEmail: user.email,
        recipientName: BANK_CHANGE_RECIPIENT_NAME,
        otp,
        bankName: row.bankName,
        accountLast4: lastFour(row.accountNumber),
        ttlMinutes: 5,
      });
    } catch (error) {
      this.logger.error(`Bank change OTP mail failed: ${String(error)}`);
    }
  }

  /**
   * Tells every active OWNER the payout account changed (Q60: no hold, only a
   * notice). Read in admin mode because `users` is not readable across users
   * from vendor mode; the query is the owners of this one shop and nothing else.
   */
  private async notifyOwners(vendorId: string, row: BankAccountRow): Promise<void> {
    try {
      const owners = await this.txManager.runAsAdmin('vendor bank change owner notice', (tx) =>
        this.repo.findOwnerRecipients(vendorId, tx),
      );
      await Promise.all(
        owners.map((owner) =>
          this.mail.sendNotificationMail({
            toEmail: owner.email,
            recipientName: owner.fullName,
            subject: 'Tài khoản nhận tiền của gian hàng đã được đổi',
            preheader: 'Nếu không phải bạn thực hiện, hãy liên hệ hỗ trợ ngay.',
            headline: 'Tài khoản nhận tiền đã được đổi',
            body: 'Tài khoản ngân hàng nhận tiền của gian hàng vừa được cập nhật sau khi xác thực OTP. Các kỳ chi trả tạo từ bây giờ sẽ chuyển vào tài khoản mới. Nếu bạn không thực hiện thay đổi này, hãy đổi mật khẩu và liên hệ hỗ trợ ngay.',
            facts: [
              { label: 'Ngân hàng', value: row.bankName },
              { label: 'Số tài khoản', value: `••••${lastFour(row.accountNumber)}` },
              { label: 'Chủ tài khoản', value: row.accountHolder },
            ],
            ctaLabel: 'Xem tài khoản nhận tiền',
            ctaPath: '/vendor/settings',
          }),
        ),
      );
    } catch (error) {
      this.logger.error(`Bank change owner notice failed: ${String(error)}`);
    }
  }

  /** Two simultaneous requests: the partial unique index loses one, which is a 409, not a 500. */
  private async runCatchingUnique<T>(fn: () => Promise<T>): Promise<T> {
    try {
      return await fn();
    } catch (error) {
      if (hasUniqueViolation(error)) throw new BankChangeAlreadyPendingError();
      throw error;
    }
  }
}

function hasUniqueViolation(error: unknown): boolean {
  let current: unknown = error;
  for (let depth = 0; depth < 4 && current instanceof Error; depth += 1) {
    if ('code' in current && current.code === '23505') return true;
    current = current.cause;
  }
  return false;
}
