import { Inject, Injectable } from '@nestjs/common';
import { and, asc, eq, isNotNull, isNull, or } from 'drizzle-orm';

import { vendorApplications, vendors } from '@/core/database/schema/index.js';
import { TransactionManager } from '@/core/database/transaction.manager.js';
import { ApplicationBrandingService } from '@/modules/vendor-applications/application-branding.service.js';
import { ApplicationProductSeedingService } from '@/modules/vendor-applications/application-product-seeding.service.js';
import { VendorApplicationsRepository } from '@/modules/vendor-applications/vendor-applications.repository.js';

export interface VendorBrandingReport {
  applicationId: string;
  vendorId: string;
  displayName: string | null;
  missing: ('logo' | 'cover' | 'province')[];
  /** What was written (empty when listing only or nothing could be resolved). */
  fixed: ('logo' | 'cover' | 'province')[];
  note?: string;
}

export interface VendorBrandingBackfillReport {
  apply: boolean;
  vendors: VendorBrandingReport[];
}

/**
 * Fills the logo, cover and province of shops accepted before the acceptance
 * step carried them over. Each shop is its own transaction, and only the fields
 * still empty are written, so a second run changes nothing.
 */
@Injectable()
export class VendorBrandingBackfillService {
  constructor(
    @Inject(TransactionManager) private readonly txManager: TransactionManager,
    @Inject(VendorApplicationsRepository) private readonly repo: VendorApplicationsRepository,
    @Inject(ApplicationBrandingService) private readonly branding: ApplicationBrandingService,
    @Inject(ApplicationProductSeedingService)
    private readonly seeding: ApplicationProductSeedingService,
  ) {}

  async run(options: { apply: boolean }): Promise<VendorBrandingBackfillReport> {
    const candidates = await this.txManager.runAsAdmin('backfill:vendor-branding:list', (tx) =>
      tx
        .select({ applicationId: vendorApplications.id, vendorId: vendors.id })
        .from(vendorApplications)
        .innerJoin(vendors, eq(vendors.id, vendorApplications.approvedVendorId))
        .where(
          and(
            eq(vendorApplications.status, 'ACCEPTED'),
            isNotNull(vendorApplications.approvedVendorId),
            isNull(vendors.deletedAt),
            or(
              isNull(vendors.logoAssetId),
              isNull(vendors.coverAssetId),
              isNull(vendors.provinceId),
            ),
          ),
        )
        .orderBy(asc(vendorApplications.createdAt)),
    );

    const reports: VendorBrandingReport[] = [];
    for (const candidate of candidates) {
      reports.push(await this.process(candidate, options.apply));
    }
    return { apply: options.apply, vendors: reports };
  }

  private async process(
    candidate: { applicationId: string; vendorId: string },
    apply: boolean,
  ): Promise<VendorBrandingReport> {
    let publishedKeys: string[] = [];
    try {
      return await this.txManager.runAsAdmin(
        `backfill:vendor-branding:${candidate.vendorId}`,
        async (tx) => {
          const application = await this.repo.findByIdForUpdate(candidate.applicationId, tx);
          const [vendor] = await tx
            .select()
            .from(vendors)
            .where(eq(vendors.id, candidate.vendorId))
            .limit(1);
          const base = { applicationId: candidate.applicationId, vendorId: candidate.vendorId };
          if (!application || !vendor) {
            return {
              ...base,
              displayName: null,
              missing: [],
              fixed: [],
              note: 'Hồ sơ hoặc gian hàng không còn',
            };
          }

          const missing: VendorBrandingReport['missing'] = [];
          if (vendor.logoAssetId === null) missing.push('logo');
          if (vendor.coverAssetId === null) missing.push('cover');
          if (vendor.provinceId === null) missing.push('province');
          const report: VendorBrandingReport = {
            ...base,
            displayName: vendor.displayName,
            missing,
            fixed: [],
          };
          if (!apply || missing.length === 0) return report;

          if (vendor.provinceId === null) {
            const provinceId = await this.seeding.resolveProvinceId(application, tx);
            if (provinceId === null) {
              report.note = `Không khớp tỉnh/thành "${application.addressProvince}" trong danh mục`;
            } else {
              await tx.update(vendors).set({ provinceId }).where(eq(vendors.id, vendor.id));
              report.fixed.push('province');
            }
          }

          const outcome = await this.branding.seedForAcceptance(tx, {
            applicationId: application.id,
            vendorId: vendor.id,
            applicantUserId: application.applicantUserId,
            needsLogo: vendor.logoAssetId === null,
            needsCover: vendor.coverAssetId === null,
          });
          publishedKeys = outcome.publishedStorageKeys;
          if (outcome.logoAssetId !== null) report.fixed.push('logo');
          if (outcome.coverAssetId !== null) report.fixed.push('cover');
          return report;
        },
      );
    } catch (error: unknown) {
      await this.branding.discardCopies(publishedKeys);
      return {
        ...candidate,
        displayName: null,
        missing: [],
        fixed: [],
        note: error instanceof Error ? error.message : String(error),
      };
    }
  }
}
