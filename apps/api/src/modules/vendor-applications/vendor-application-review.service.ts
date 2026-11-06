import { Inject, Injectable } from '@nestjs/common';
import { eq } from 'drizzle-orm';

import { AppConfig } from '@/config/index.js';
import type { Vendor, VendorApplicationEvent } from '@/core/database/schema/index.js';
import {
  banks,
  vendorMemberships,
  vendorPayoutAccounts,
  vendors,
} from '@/core/database/schema/index.js';
import { TransactionManager } from '@/core/database/transaction.manager.js';
import { MailService } from '@/core/mail/mail.service.js';

import { ApplicationBrandingService } from './application-branding.service.js';
import { ApplicationProductSeedingService } from './application-product-seeding.service.js';
import type {
  NeedInfoVendorApplicationDto,
  QueryVendorApplicationsDto,
  RejectVendorApplicationDto,
} from './dto/index.js';
import {
  DuplicateTaxCodeError,
  InvalidApplicationStateTransitionError,
  VendorApplicationNotFoundError,
} from './errors/index.js';
import { canTransitionApplicationState, slugify } from './vendor-application-state.js';
import { VendorApplicationMapper, type MappedApplication } from './vendor-application.mapper.js';
import {
  VendorApplicationsRepository,
  type AdminQueueStats,
  type ApplicantContact,
} from './vendor-applications.repository.js';

interface AdminListResult {
  items: MappedApplication[];
  meta: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
}

interface AdminDetailsResult extends MappedApplication {
  events: VendorApplicationEvent[];
}

interface AdminAcceptResult {
  application: MappedApplication;
  vendor: Vendor;
}

interface PostgresConstraintError {
  code?: string;
  constraint?: string;
}

function isUniqueViolation(error: unknown, constraint: string): boolean {
  if (typeof error !== 'object' || error === null) return false;
  const postgresError = error as PostgresConstraintError;
  return postgresError.code === '23505' && postgresError.constraint === constraint;
}

@Injectable()
export class VendorApplicationReviewService {
  constructor(
    @Inject(TransactionManager) private readonly txManager: TransactionManager,
    @Inject(VendorApplicationsRepository) private readonly repo: VendorApplicationsRepository,
    @Inject(VendorApplicationMapper) private readonly mapper: VendorApplicationMapper,
    @Inject(MailService) private readonly mail: MailService,
    @Inject(AppConfig) private readonly config: AppConfig,
    @Inject(ApplicationProductSeedingService)
    private readonly productSeeding: ApplicationProductSeedingService,
    @Inject(ApplicationBrandingService)
    private readonly branding: ApplicationBrandingService,
  ) {}

  /** Admin tra cứu danh sách hồ sơ */
  async listApplications(query: QueryVendorApplicationsDto): Promise<AdminListResult> {
    return this.txManager.runAsAdmin('admin:list-vendor-applications', async (tx) => {
      const result = await this.repo.listForAdmin(query, tx);
      const mappedItems = await Promise.all(
        result.items.map((item) => this.mapper.toResponse(item, [], [], { maskPii: false })),
      );
      return {
        items: mappedItems,
        meta: result.meta,
      };
    });
  }

  /** Admin đọc ba con số đứng trên bảng hàng đợi */
  async getQueueStats(): Promise<AdminQueueStats> {
    return this.txManager.runAsAdmin('admin:vendor-application-queue-stats', async (tx) =>
      this.repo.countForAdminQueue(tx),
    );
  }

  /** Admin xem chi tiết đầy đủ của hồ sơ (không mask CCCD) */
  async getApplicationDetails(id: string): Promise<AdminDetailsResult> {
    return this.txManager.runAsAdmin(`admin:view-vendor-application:${id}`, async (tx) => {
      const app = await this.repo.findById(id, tx);
      if (!app) throw new VendorApplicationNotFoundError(id);

      const [docs, prods, events] = await Promise.all([
        this.repo.findDocumentsByApplicationId(id, tx),
        this.repo.findProductsByApplicationId(id, tx),
        this.repo.findEventsByApplicationId(id, tx),
      ]);

      const response = await this.mapper.toResponse(app, docs, prods, { maskPii: false });
      return {
        ...response,
        events,
      };
    });
  }

  /** Admin yêu cầu bổ sung thông tin */
  async requestInfo(
    id: string,
    adminUserId: string,
    dto: NeedInfoVendorApplicationDto,
  ): Promise<MappedApplication> {
    const { application, contact } = await this.txManager.runAsAdmin(
      `admin:request-info-application:${id}`,
      async (tx) => {
        const app = await this.repo.findByIdForUpdate(id, tx);
        if (!app) throw new VendorApplicationNotFoundError(id);

        if (!canTransitionApplicationState(app.status, 'NEED_INFO')) {
          throw new InvalidApplicationStateTransitionError(app.status, 'NEED_INFO');
        }

        const updated = await this.repo.update(
          id,
          {
            status: 'NEED_INFO',
            reviewedByUserId: adminUserId,
            reviewedAt: new Date(),
            needInfoMessage: dto.message,
            requestedChanges: dto.requestedChanges,
          },
          tx,
        );

        await this.repo.insertEvent(
          {
            applicationId: id,
            actorId: adminUserId,
            eventType: 'APPLICATION_NEED_INFO',
            payload: { message: dto.message, requestedChanges: dto.requestedChanges },
          },
          tx,
        );

        return {
          application: await this.mapper.toResponse(updated, [], [], { maskPii: false }),
          contact: await this.repo.findApplicantContact(app.applicantUserId, tx),
        };
      },
    );

    await this.notifyApplicant(contact, {
      subject: `[${this.appName()}] Hồ sơ cần bổ sung thông tin`,
      preheader: 'Một vài thông tin trong hồ sơ cần được chỉnh lại.',
      headline: 'Hồ sơ cần bổ sung thông tin',
      body: dto.message,
      facts: [{ label: 'Tên pháp nhân', value: application.legalName }],
      ctaLabel: 'Bổ sung hồ sơ',
      ctaPath: '/vendor/apply',
    });

    return application;
  }

  /** Admin từ chối hồ sơ */
  async rejectApplication(
    id: string,
    adminUserId: string,
    dto: RejectVendorApplicationDto,
  ): Promise<MappedApplication> {
    const { application, contact } = await this.txManager.runAsAdmin(
      `admin:reject-application:${id}`,
      async (tx) => {
        const app = await this.repo.findByIdForUpdate(id, tx);
        if (!app) throw new VendorApplicationNotFoundError(id);

        if (!canTransitionApplicationState(app.status, 'REJECTED')) {
          throw new InvalidApplicationStateTransitionError(app.status, 'REJECTED');
        }

        const updated = await this.repo.update(
          id,
          {
            status: 'REJECTED',
            reviewedByUserId: adminUserId,
            reviewedAt: new Date(),
            rejectionReason: dto.reason,
          },
          tx,
        );

        await this.repo.insertEvent(
          {
            applicationId: id,
            actorId: adminUserId,
            eventType: 'APPLICATION_REJECTED',
            payload: { reason: dto.reason },
          },
          tx,
        );

        return {
          application: await this.mapper.toResponse(updated, [], [], { maskPii: false }),
          contact: await this.repo.findApplicantContact(app.applicantUserId, tx),
        };
      },
    );

    await this.notifyApplicant(contact, {
      subject: `[${this.appName()}] Hồ sơ đăng ký gian hàng không được chấp thuận`,
      preheader: 'Hồ sơ của bạn chưa đáp ứng điều kiện mở gian hàng.',
      headline: 'Hồ sơ không được chấp thuận',
      body: dto.reason,
      facts: [{ label: 'Tên pháp nhân', value: application.legalName }],
      ctaLabel: 'Liên hệ hỗ trợ',
      ctaPath: '/vendor/apply',
    });

    return application;
  }

  /** Admin phê duyệt hồ sơ & Kích hoạt Vendor Atomic */
  async acceptApplication(id: string, adminUserId: string): Promise<AdminAcceptResult> {
    // Objects copied for the seeded certificates live outside the transaction, so
    // a rollback after the copy has to delete them by hand (DR-0055 §1).
    let copiedStorageKeys: string[] = [];
    let publishedBrandingKeys: string[] = [];

    const { result, contact } = await this.txManager
      .runAsAdmin(`admin:accept-application:${id}`, async (tx) => {
        const app = await this.repo.findByIdForUpdate(id, tx);
        if (!app) throw new VendorApplicationNotFoundError(id);

        if (!canTransitionApplicationState(app.status, 'ACCEPTED')) {
          throw new InvalidApplicationStateTransitionError(app.status, 'ACCEPTED');
        }

        // 1. Kiểm tra tính duy nhất của Mã số thuế trên bảng vendors
        const existingVendorWithTaxId = await tx
          .select({ id: vendors.id })
          .from(vendors)
          .where(eq(vendors.taxId, app.taxId))
          .limit(1);

        if (existingVendorWithTaxId.length > 0) {
          throw new DuplicateTaxCodeError(app.taxId);
        }

        // 2. Tạo slug duy nhất cho Vendor (bounded, RLS/role-safe — rely on DB constraint for races)
        const baseSlug = slugify(app.brandName ?? app.legalName);
        let uniqueSlug = baseSlug;
        const MAX_SLUG_ATTEMPTS = 20;
        for (let attempt = 0; attempt < MAX_SLUG_ATTEMPTS; attempt += 1) {
          const found = await tx
            .select({ id: vendors.id })
            .from(vendors)
            .where(eq(vendors.slug, uniqueSlug))
            .limit(1);

          if (found.length === 0) break;
          uniqueSlug = `${baseSlug}-${String(attempt + 1)}`;
          if (attempt === MAX_SLUG_ATTEMPTS - 1) {
            throw new Error('Failed to generate unique vendor slug');
          }
        }

        // 3. Tạo tổ chức Vendor mới (tỉnh/thành khớp theo tên với danh mục `provinces`)
        const provinceId = await this.productSeeding.resolveProvinceId(app, tx);
        let newVendor: Vendor;
        try {
          const [inserted] = await tx
            .insert(vendors)
            .values({
              name: app.legalName,
              displayName: app.brandName ?? app.legalName,
              slug: uniqueSlug,
              entityType: app.entityType,
              taxId: app.taxId,
              hotline: app.hotline,
              legalRepresentativeName: app.legalRepName,
              addressProvince: app.addressProvince,
              /*
               * No district: the application stopped carrying one when the
               * tier left the administrative map (DR-0010). `vendors` keeps its
               * nullable column for the records written before that, and this
               * insert simply leaves it null.
               */
              addressWard: app.addressWard,
              addressDetail: app.addressDetail,
              provinceId,
              operationalStatus: 'ONBOARDING',
              isActive: true,
            })
            .returning();

          if (!inserted) {
            throw new Error('Failed to create vendor organization');
          }
          newVendor = inserted;
        } catch (error: unknown) {
          if (isUniqueViolation(error, 'uq_vendors_slug')) {
            throw new Error('Vendor slug already exists — please retry');
          }
          if (isUniqueViolation(error, 'uq_vendors_tax_id')) {
            throw new DuplicateTaxCodeError(app.taxId);
          }
          throw error;
        }

        // 4. Tạo quan hệ Vendor Membership (ReBAC) với vai trò OWNER
        await tx.insert(vendorMemberships).values({
          userId: app.applicantUserId,
          vendorId: newVendor.id,
          role: 'OWNER',
          status: 'ACTIVE',
        });

        // 4b. Tài khoản nhận tiền khai trong hồ sơ trở thành dòng ACTIVE đầu tiên (DR-0053).
        // Gian hàng vừa tạo nên chưa có dòng ACTIVE cũ để chuyển sang SUPERSEDED.
        const accountNumber = (app.bankAccountNumber ?? '').replaceAll(/\s+/g, '');
        const accountHolder = (app.bankAccountHolder ?? '').trim();
        if (
          app.bankCode !== null &&
          /^\d{6,19}$/.test(accountNumber) &&
          accountHolder.length >= 2 &&
          accountHolder.length <= 100
        ) {
          const [bank] = await tx
            .select({ code: banks.code, name: banks.name })
            .from(banks)
            .where(eq(banks.code, app.bankCode))
            .limit(1);
          if (bank) {
            await tx.insert(vendorPayoutAccounts).values({
              vendorId: newVendor.id,
              bankCode: bank.code,
              bankName: app.bankName ?? bank.name,
              accountNumber,
              accountHolder,
              status: 'ACTIVE',
              sourceApplicationId: id,
              activatedAt: new Date(),
            });
          }
        }

        // 5. Cập nhật hồ sơ thành ACCEPTED
        const updated = await this.repo.update(
          id,
          {
            status: 'ACCEPTED',
            reviewedByUserId: adminUserId,
            reviewedAt: new Date(),
            approvedVendorId: newVendor.id,
          },
          tx,
        );

        // 6. Ghi Audit Event
        await this.repo.insertEvent(
          {
            applicationId: id,
            actorId: adminUserId,
            eventType: 'APPLICATION_ACCEPTED',
            payload: {
              vendorId: newVendor.id,
              vendorSlug: newVendor.slug,
              role: 'OWNER',
            },
          },
          tx,
        );

        // 7. Sản phẩm sơ bộ thành sản phẩm DRAFT + chứng nhận VERIFIED (DR-0055 §1)
        const seeded = await this.productSeeding.seedForAcceptance(tx, {
          application: app,
          vendorId: newVendor.id,
          adminUserId,
        });
        copiedStorageKeys = seeded.copiedStorageKeys;

        // 8. Logo và ảnh bìa khai ở bước "Nhận diện gian hàng" thành ảnh công khai của gian hàng
        const brandingSeeded = await this.branding.seedForAcceptance(tx, {
          applicationId: id,
          vendorId: newVendor.id,
          applicantUserId: app.applicantUserId,
        });
        publishedBrandingKeys = brandingSeeded.publishedStorageKeys;

        return {
          result: {
            application: await this.mapper.toResponse(updated, [], [], { maskPii: false }),
            vendor: newVendor,
          },
          contact: await this.repo.findApplicantContact(app.applicantUserId, tx),
        };
      })
      .catch(async (error: unknown) => {
        await this.productSeeding.discardCopies(copiedStorageKeys);
        await this.branding.discardCopies(publishedBrandingKeys);
        throw error;
      });

    await this.notifyApplicant(contact, {
      subject: `[${this.appName()}] Hồ sơ đã được phê duyệt`,
      preheader: 'Gian hàng của bạn đã được mở.',
      headline: 'Hồ sơ đã được phê duyệt',
      body: 'Gian hàng của bạn đã được mở. Bước tiếp theo là đăng sản phẩm và thiết lập vận chuyển.',
      facts: [
        { label: 'Tên gian hàng', value: result.vendor.displayName ?? result.vendor.name },
        { label: 'Đường dẫn gian hàng', value: `/vendors/${result.vendor.slug}` },
      ],
      ctaLabel: 'Mở gian hàng',
      ctaPath: '/vendor',
    });

    return result;
  }

  private appName(): string {
    return this.config.appName;
  }
  /**
   * Thư gửi SAU khi transaction commit, không gửi trong đó.
   *
   * Gửi bên trong transaction nghĩa là một lần rollback vẫn để lại một email đã
   * nằm trong hộp thư HTX nói rằng hồ sơ đã được duyệt — trong khi cơ sở dữ
   * liệu không ghi gì. Thư nói sai thì không rút lại được.
   *
   * Lỗi gửi thư không làm hành động của Compliance Officer thất bại: hồ sơ đã
   * chuyển trạng thái, và `MailService.sendMail` đã log lỗi. Ứng viên vẫn thấy
   * trạng thái mới trên `/vendor/apply/status`.
   */
  private async notifyApplicant(
    contact: ApplicantContact | undefined,
    mail: {
      subject: string;
      preheader: string;
      headline: string;
      body: string;
      facts: readonly { label: string; value: string }[];
      ctaLabel: string;
      ctaPath: string;
    },
  ): Promise<void> {
    if (contact === undefined) return;

    await this.mail.sendNotificationMail({
      toEmail: contact.email,
      recipientName: contact.fullName,
      ...mail,
    });
  }
}
