import { Inject, Injectable, Logger } from '@nestjs/common';

import { AppConfig } from '@/config/index.js';
import { CacheService } from '@/core/cache/index.js';
import type { NewUserNotification } from '@/core/database/schema/user-notifications.js';
import type { VendorSuspension } from '@/core/database/schema/vendor-suspensions.js';
import { TransactionManager } from '@/core/database/transaction.manager.js';
import { AppError } from '@/core/errors/app.error.js';
import { MailService } from '@/core/mail/mail.service.js';

import type { CreateVendorSuspensionDto, LiftVendorSuspensionDto } from './dto/index.js';
import {
  VendorAlreadySuspendedError,
  VendorNotSuspendedError,
  VendorSuspensionTooEarlyError,
} from './errors/vendor-suspension.errors.js';
import { VendorNotFoundError } from './errors/vendor.errors.js';
import {
  VendorSuspensionsRepository,
  type VendorOwnerContact,
} from './vendor-suspensions.repository.js';
import type {
  VendorSuspensionLiftView,
  VendorSuspensionView,
} from './vendor-suspensions.response.js';
import { VendorsService } from './vendors.service.js';

/** Dates in the owner's notice read in Vietnam time (DR-0041). */
const NOTICE_TIME_ZONE = 'Asia/Ho_Chi_Minh';

/** Where the owner lands from the notice: their own shop desk. */
const OWNER_DESK_PATH = '/vendor';

export function toVendorSuspensionView(row: VendorSuspension): VendorSuspensionView {
  return {
    id: row.id,
    vendorId: row.vendorId,
    reason: row.reason,
    source: row.source,
    startsAt: row.startsAt.toISOString(),
    minLiftedAt: row.minLiftedAt.toISOString(),
    liftedAt: row.liftedAt === null ? null : row.liftedAt.toISOString(),
    liftNote: row.liftNote,
    createdAt: row.createdAt.toISOString(),
  };
}

function formatNoticeDate(value: Date): string {
  return value.toLocaleString('vi-VN', {
    timeZone: NOTICE_TIME_ZONE,
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

/**
 * Manual shop suspension (plan/09 §3.3, Q32, Q34).
 *
 * Suspending writes three things in one admin transaction — the suspension
 * row, `operational_status = 'OFFLINE'`, an audit entry — plus one in-app
 * notice per active OWNER. Only after the commit does it retire the cached
 * catalog (the contract of `VendorsService.runAsAdminThenInvalidate`) and send
 * the emails: a rolled-back suspension must not have reached anyone's inbox.
 *
 * Lifting does not restate the conditions for selling. It closes the
 * suspension in its own transaction and then asks `VendorsService.updateOperation`
 * for `READY_FOR_SALE`, so the one list of conditions stays in one place. A
 * condition that fails leaves the shop `OFFLINE` and unsuspended, and the
 * response carries the reason instead of an error: the lift itself happened.
 */
@Injectable()
export class VendorSuspensionsService {
  private readonly logger = new Logger(VendorSuspensionsService.name);

  constructor(
    @Inject(VendorSuspensionsRepository) private readonly repo: VendorSuspensionsRepository,
    @Inject(VendorsService) private readonly vendors: VendorsService,
    @Inject(TransactionManager) private readonly txManager: TransactionManager,
    @Inject(CacheService) private readonly cache: CacheService,
    @Inject(MailService) private readonly mail: MailService,
    @Inject(AppConfig) private readonly config: AppConfig,
  ) {}

  async suspend(
    vendorId: string,
    userId: string,
    dto: CreateVendorSuspensionDto,
  ): Promise<VendorSuspensionView> {
    const { suspension, owners, vendorName } = await this.txManager.runAsAdmin(
      userId,
      async (tx) => {
        const vendor = await this.repo.lockVendor(vendorId, tx);
        if (!vendor) throw new VendorNotFoundError(vendorId);

        const open = await this.repo.findOpen(vendorId, tx);
        if (open) throw new VendorAlreadySuspendedError(vendorId, open.minLiftedAt);

        const created = await this.repo.create(
          { vendorId, reason: dto.reason, createdByUserId: userId },
          tx,
        );
        await this.repo.setOffline(vendorId, tx);
        await this.repo.audit(
          {
            actorId: userId,
            vendorId,
            action: 'VENDOR_SUSPENDED',
            suspensionId: created.id,
            beforeState: { operationalStatus: vendor.operationalStatus },
            afterState: {
              operationalStatus: 'OFFLINE',
              reason: created.reason,
              minLiftedAt: created.minLiftedAt.toISOString(),
            },
          },
          tx,
        );

        const name = vendor.displayName ?? vendor.name;
        const contacts = await this.repo.findOwnerContacts(vendorId, tx);
        await this.repo.notify(
          contacts.map((owner) => this.suspensionNotice(owner, name, created)),
          tx,
        );

        return { suspension: created, owners: contacts, vendorName: name };
      },
    );

    await this.cache.invalidateCatalog();
    await this.mailOwners(owners, vendorName, suspension);

    return toVendorSuspensionView(suspension);
  }

  async lift(
    vendorId: string,
    userId: string,
    dto: LiftVendorSuspensionDto,
  ): Promise<VendorSuspensionLiftView> {
    const lifted = await this.txManager.runAsAdmin(userId, async (tx) => {
      const vendor = await this.repo.lockVendor(vendorId, tx);
      if (!vendor) throw new VendorNotFoundError(vendorId);

      const open = await this.repo.findOpen(vendorId, tx);
      if (!open) throw new VendorNotSuspendedError(vendorId);

      const note = dto.note === undefined || dto.note === '' ? null : dto.note;
      const row = await this.repo.liftIfDue(open.id, { liftedByUserId: userId, note }, tx);
      if (!row) throw new VendorSuspensionTooEarlyError(vendorId, open.minLiftedAt);

      await this.repo.audit(
        {
          actorId: userId,
          vendorId,
          action: 'VENDOR_SUSPENSION_LIFTED',
          suspensionId: row.id,
          beforeState: { liftedAt: null },
          afterState: { liftedAt: row.liftedAt?.toISOString() ?? null, liftNote: row.liftNote },
        },
        tx,
      );
      return row;
    });

    const suspension = toVendorSuspensionView(lifted);
    try {
      const reopened = await this.vendors.updateOperation(vendorId, userId, {
        operationalStatus: 'READY_FOR_SALE',
      });
      return {
        suspension,
        reopened: true,
        operationalStatus: toOperationalStatus(reopened.operationalStatus),
        reopenBlockedReason: null,
      };
    } catch (error) {
      // A 4xx from the reopen is a condition the shop does not meet yet, not a
      // failure of the lift, which has already committed.
      if (error instanceof AppError && error.status < 500) {
        return {
          suspension,
          reopened: false,
          operationalStatus: 'OFFLINE',
          reopenBlockedReason: error.message,
        };
      }
      throw error;
    }
  }

  private suspensionNotice(
    owner: VendorOwnerContact,
    vendorName: string,
    suspension: VendorSuspension,
  ): NewUserNotification {
    return {
      userId: owner.userId,
      category: 'SYSTEM',
      title: `Gian hàng ${vendorName} đã bị tạm khoá`,
      content: `Toàn bộ sản phẩm của gian hàng đã bị ẩn khỏi sàn tối thiểu 07 ngày, tới ${formatNoticeDate(suspension.minLiftedAt)}. Lý do: ${suspension.reason}`,
      actionType: 'EXPLORE_VENDOR',
      actionLink: OWNER_DESK_PATH,
      referenceId: `vendor-suspension:${suspension.id}`,
      isRead: false,
    };
  }

  /**
   * After the commit, one mail per owner. A failed send is logged and dropped:
   * the suspension stands, and the in-app notice is already in place.
   */
  private async mailOwners(
    owners: readonly VendorOwnerContact[],
    vendorName: string,
    suspension: VendorSuspension,
  ): Promise<void> {
    const until = formatNoticeDate(suspension.minLiftedAt);
    for (const owner of owners) {
      try {
        await this.mail.sendNotificationMail({
          toEmail: owner.email,
          recipientName: owner.fullName,
          subject: `[${this.config.appName}] Gian hàng đã bị tạm khoá`,
          preheader: 'Toàn bộ sản phẩm đã bị ẩn khỏi sàn tối thiểu 07 ngày.',
          headline: 'Gian hàng đã bị tạm khoá',
          body: 'Quản trị viên Sàn đã tạm khoá gian hàng của HTX. Toàn bộ sản phẩm bị ẩn khỏi sàn tối thiểu 07 ngày; sau mốc này, gian hàng chỉ mở bán lại khi Quản trị viên Sàn gỡ khoá.',
          facts: [
            { label: 'Gian hàng', value: vendorName },
            { label: 'Lý do', value: suspension.reason },
            { label: 'Gỡ khoá sớm nhất', value: until },
          ],
          ctaLabel: 'Mở gian hàng',
          ctaPath: OWNER_DESK_PATH,
        });
      } catch (error) {
        this.logger.error(
          { err: error, suspensionId: suspension.id },
          'Không gửi được email báo khoá gian hàng',
        );
      }
    }
  }
}

function toOperationalStatus(value: string): VendorSuspensionLiftView['operationalStatus'] {
  return value === 'READY_FOR_SALE' || value === 'ONBOARDING' ? value : 'OFFLINE';
}
