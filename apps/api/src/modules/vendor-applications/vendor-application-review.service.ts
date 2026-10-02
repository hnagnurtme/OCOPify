import { Inject, Injectable } from '@nestjs/common';
import { eq } from 'drizzle-orm';

import type { Vendor, VendorApplicationEvent } from '@/core/database/schema/index.js';
import { vendorMemberships, vendors } from '@/core/database/schema/index.js';
import { TransactionManager } from '@/core/database/transaction.manager.js';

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
import { VendorApplicationsRepository } from './vendor-applications.repository.js';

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
    return this.txManager.runAsAdmin(`admin:request-info-application:${id}`, async (tx) => {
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

      return this.mapper.toResponse(updated, [], [], { maskPii: false });
    });
  }

  /** Admin từ chối hồ sơ */
  async rejectApplication(
    id: string,
    adminUserId: string,
    dto: RejectVendorApplicationDto,
  ): Promise<MappedApplication> {
    return this.txManager.runAsAdmin(`admin:reject-application:${id}`, async (tx) => {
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

      return this.mapper.toResponse(updated, [], [], { maskPii: false });
    });
  }

  /** Admin phê duyệt hồ sơ & Kích hoạt Vendor Atomic */
  async acceptApplication(id: string, adminUserId: string): Promise<AdminAcceptResult> {
    return this.txManager.runAsAdmin(`admin:accept-application:${id}`, async (tx) => {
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

      // 3. Tạo tổ chức Vendor mới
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
            addressDistrict: app.addressDistrict,
            addressWard: app.addressWard,
            addressDetail: app.addressDetail,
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

      return {
        application: await this.mapper.toResponse(updated, [], [], { maskPii: false }),
        vendor: newVendor,
      };
    });
  }
}
