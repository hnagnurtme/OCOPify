import { Inject, Injectable } from '@nestjs/common';
import { and, asc, eq, isNotNull, notExists } from 'drizzle-orm';

import {
  productCertifications,
  vendorApplicationEvents,
  vendorApplications,
} from '@/core/database/schema/index.js';
import { TransactionManager } from '@/core/database/transaction.manager.js';
import {
  APPLICATION_PRODUCTS_SEEDED_EVENT,
  ApplicationProductSeedingService,
  type SeedingProblem,
} from '@/modules/vendor-applications/application-product-seeding.service.js';
import { VendorApplicationsRepository } from '@/modules/vendor-applications/vendor-applications.repository.js';

export type BackfillApplicationStatus =
  /** Listing only: would be seeded with `seedableCount` rows. */
  | 'WOULD_SEED'
  | 'SEEDED'
  /** Already seeded by a concurrent run: nothing written. */
  | 'ALREADY_SEEDED'
  | 'SKIPPED'
  | 'FAILED';

export interface BackfillApplicationReport {
  applicationId: string;
  legalName: string;
  vendorId: string;
  status: BackfillApplicationStatus;
  seedableCount: number;
  seededCount: number;
  /** Rows (Q63) that cannot become a product and certificate. */
  skippedRows: SeedingProblem[];
  /** Why the whole application was skipped or failed (Q64, no reviewer, error). */
  note?: string;
}

export interface BackfillReport {
  apply: boolean;
  applications: BackfillApplicationReport[];
}

/**
 * Seeds products and certificates for vendors approved before DR-0055
 * (plan/12 step 2b). It selects accepted applications with no
 * `APPLICATION_PRODUCTS_SEEDED` event whose vendor has no product certification
 * yet, and calls the same seeder `acceptApplication` uses.
 *
 * Each application is its own transaction, locked on the application row and
 * re-checked inside, so a second run (or a concurrent one) writes nothing for an
 * application the first one finished. Listing opens read-only work and copies no
 * object.
 */
@Injectable()
export class ApplicationProductsBackfillService {
  constructor(
    @Inject(TransactionManager) private readonly txManager: TransactionManager,
    @Inject(VendorApplicationsRepository) private readonly repo: VendorApplicationsRepository,
    @Inject(ApplicationProductSeedingService)
    private readonly seeding: ApplicationProductSeedingService,
  ) {}

  /** `onlyApplicationIds` narrows the candidates; the CLI never sets it, the specs do. */
  async run(options: {
    apply: boolean;
    onlyApplicationIds?: readonly string[];
  }): Promise<BackfillReport> {
    const candidates = (await this.listCandidates()).filter(
      (candidate) =>
        options.onlyApplicationIds === undefined ||
        options.onlyApplicationIds.includes(candidate.id),
    );
    const applications: BackfillApplicationReport[] = [];
    for (const candidate of candidates) {
      applications.push(
        options.apply ? await this.apply(candidate.id) : await this.preview(candidate.id),
      );
    }
    return { apply: options.apply, applications };
  }

  private async listCandidates(): Promise<{ id: string }[]> {
    return this.txManager.runAsAdmin('backfill:application-products:list', async (tx) =>
      tx
        .select({ id: vendorApplications.id })
        .from(vendorApplications)
        .where(
          and(
            eq(vendorApplications.status, 'ACCEPTED'),
            isNotNull(vendorApplications.approvedVendorId),
            notExists(
              tx
                .select({ one: vendorApplicationEvents.id })
                .from(vendorApplicationEvents)
                .where(
                  and(
                    eq(vendorApplicationEvents.applicationId, vendorApplications.id),
                    eq(vendorApplicationEvents.eventType, APPLICATION_PRODUCTS_SEEDED_EVENT),
                  ),
                ),
            ),
            notExists(
              tx
                .select({ one: productCertifications.id })
                .from(productCertifications)
                .where(eq(productCertifications.vendorId, vendorApplications.approvedVendorId)),
            ),
          ),
        )
        .orderBy(asc(vendorApplications.createdAt)),
    );
  }

  private async preview(applicationId: string): Promise<BackfillApplicationReport> {
    return this.txManager.runAsAdmin(
      `backfill:application-products:plan:${applicationId}`,
      async (tx) => {
        const application = await this.repo.findById(applicationId, tx);
        if (!application?.approvedVendorId) {
          return this.failed(applicationId, '', '', 'Hồ sơ không còn đủ điều kiện chọn');
        }
        const base = {
          applicationId,
          legalName: application.legalName,
          vendorId: application.approvedVendorId,
        };
        const plan = await this.seeding.plan(application, tx);
        if (plan.originProvinceId === null) {
          return this.skipped(
            base,
            plan.problems,
            plan.rows.length + plan.productOnlyRows.length,
            this.provinceNote(application),
          );
        }
        if (plan.rows.length === 0 && plan.productOnlyRows.length === 0) {
          return this.skipped(base, plan.problems, 0, 'Không có dòng sản phẩm nào chuyển được');
        }
        return {
          ...base,
          status: 'WOULD_SEED',
          seedableCount: plan.rows.length + plan.productOnlyRows.length,
          seededCount: 0,
          skippedRows: plan.problems,
        };
      },
    );
  }

  private async apply(applicationId: string): Promise<BackfillApplicationReport> {
    let copiedStorageKeys: string[] = [];
    try {
      return await this.txManager.runAsAdmin(
        `backfill:application-products:apply:${applicationId}`,
        async (tx) => {
          const application = await this.repo.findByIdForUpdate(applicationId, tx);
          if (!application?.approvedVendorId || application.status !== 'ACCEPTED') {
            return this.failed(applicationId, '', '', 'Hồ sơ không còn đủ điều kiện chọn');
          }
          const base = {
            applicationId,
            legalName: application.legalName,
            vendorId: application.approvedVendorId,
          };

          // Re-checked under the row lock: a run that finished while this one
          // waited has already written the event, and this one writes nothing.
          const events = await this.repo.findEventsByApplicationId(applicationId, tx);
          if (events.some((event) => event.eventType === APPLICATION_PRODUCTS_SEEDED_EVENT)) {
            return {
              ...base,
              status: 'ALREADY_SEEDED',
              seedableCount: 0,
              seededCount: 0,
              skippedRows: [],
            };
          }
          if (application.reviewedByUserId === null) {
            return this.skipped(base, [], 0, 'Hồ sơ không ghi người duyệt (reviewed_by_user_id)');
          }

          const { plan, outcome } = await this.seeding.seedLenient(tx, {
            application,
            vendorId: application.approvedVendorId,
            adminUserId: application.reviewedByUserId,
          });
          if (outcome === null) {
            return this.skipped(
              base,
              plan.problems,
              0,
              plan.originProvinceId === null
                ? this.provinceNote(application)
                : 'Không có dòng sản phẩm nào chuyển được',
            );
          }
          copiedStorageKeys = outcome.copiedStorageKeys;
          return {
            ...base,
            status: 'SEEDED',
            seedableCount: plan.rows.length + plan.productOnlyRows.length,
            seededCount: outcome.seededCount,
            skippedRows: outcome.skipped,
          };
        },
      );
    } catch (error: unknown) {
      await this.seeding.discardCopies(copiedStorageKeys);
      return this.failed(
        applicationId,
        '',
        '',
        error instanceof Error ? error.message : String(error),
      );
    }
  }

  private provinceNote(application: { addressProvince: string }): string {
    return `Không khớp tỉnh/thành "${application.addressProvince}" (Q64)`;
  }

  private skipped(
    base: { applicationId: string; legalName: string; vendorId: string },
    skippedRows: SeedingProblem[],
    seedableCount: number,
    note: string,
  ): BackfillApplicationReport {
    return { ...base, status: 'SKIPPED', seedableCount, seededCount: 0, skippedRows, note };
  }

  private failed(
    applicationId: string,
    legalName: string,
    vendorId: string,
    note: string,
  ): BackfillApplicationReport {
    return {
      applicationId,
      legalName,
      vendorId,
      status: 'FAILED',
      seedableCount: 0,
      seededCount: 0,
      skippedRows: [],
      note,
    };
  }
}
