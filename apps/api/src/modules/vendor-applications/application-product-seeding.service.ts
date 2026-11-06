import { Inject, Injectable } from '@nestjs/common';

import type { Tx } from '@/core/database/drizzle.module.js';
import type { VendorApplication } from '@/core/database/schema/index.js';
import { provinces } from '@/core/database/schema/index.js';
import {
  ApplicationProductSeedError,
  ApplicationProductSeeder,
  type ApplicationProductSeedResult,
  type ApplicationProductSeedRow,
} from '@/modules/products/index.js';

import { VendorApplicationIncompleteError } from './errors/index.js';
import { VendorApplicationsRepository } from './vendor-applications.repository.js';

export const APPLICATION_PRODUCTS_SEEDED_EVENT = 'APPLICATION_PRODUCTS_SEEDED';

/** A preliminary product row that cannot become a product and a certificate. */
export interface SeedingProblem {
  applicationProductId: string;
  productName: string;
  reason: string;
}

export interface SeedingPlan {
  rows: ApplicationProductSeedRow[];
  problems: SeedingProblem[];
  /** `null` when neither address province matches a `provinces` row (Q64). */
  originProvinceId: string | null;
}

export interface SeedOutcome {
  seededCount: number;
  skipped: SeedingProblem[];
  /** Hand to `discardCopies` if the caller's transaction rolls back after `seed*`. */
  copiedStorageKeys: string[];
}

function normaliseName(name: string): string {
  return name.normalize('NFC').trim().replaceAll(/\s+/g, ' ').toLowerCase();
}

/**
 * Turns the preliminary products of an accepted application into products and
 * certificates (DR-0055 §1) for the two callers that must agree on the result:
 * `acceptApplication` and the backfill script. It reads the application tables
 * and resolves the province; the rows themselves are written by
 * `ApplicationProductSeeder`, which owns the product-table rules.
 */
@Injectable()
export class ApplicationProductSeedingService {
  constructor(
    @Inject(VendorApplicationsRepository) private readonly repo: VendorApplicationsRepository,
    @Inject(ApplicationProductSeeder) private readonly seeder: ApplicationProductSeeder,
  ) {}

  /**
   * Accept path. A row that cannot be seeded blocks the acceptance and the
   * error names every such row, so the admin can use "Yêu cầu bổ sung".
   *
   * TODO(accept-incomplete-declaration): Q63 — block, per the recommendation.
   * TODO(accept-province-unresolved): Q64 — block when no province matches.
   */
  async seedForAcceptance(
    tx: Tx,
    params: { application: VendorApplication; vendorId: string; adminUserId: string },
  ): Promise<SeedOutcome> {
    const { application } = params;
    const plan = await this.plan(application, tx);
    if (plan.rows.length === 0 && plan.problems.length === 0) {
      return { seededCount: 0, skipped: [], copiedStorageKeys: [] };
    }

    const blockers = plan.problems.map(
      (problem) => `Sản phẩm "${problem.productName}": ${problem.reason}`,
    );
    if (plan.originProvinceId === null) {
      blockers.push(
        `Không xác định được tỉnh/thành "${application.addressProvince}" của hồ sơ trong danh mục tỉnh/thành`,
      );
    }
    if (blockers.length > 0 || plan.originProvinceId === null) {
      throw new VendorApplicationIncompleteError(blockers);
    }

    return this.seed(tx, { ...params, plan, originProvinceId: plan.originProvinceId });
  }

  /**
   * Backfill path. Rows that cannot be seeded are skipped and reported, and
   * an application whose province does not resolve is skipped whole (nothing
   * is written; `null` is returned and the caller reports it).
   *
   * TODO(accept-incomplete-declaration): Q63 recommends "create the product,
   * drop the certificate" for the backfill. `ApplicationProductSeeder` has no
   * product-only mode and belongs to `api-catalog`, so the row is skipped whole.
   * TODO(accept-province-unresolved): Q64 — backfill skips and reports.
   */
  async seedLenient(
    tx: Tx,
    params: { application: VendorApplication; vendorId: string; adminUserId: string },
  ): Promise<{ plan: SeedingPlan; outcome: SeedOutcome | null }> {
    const plan = await this.plan(params.application, tx);
    if (plan.originProvinceId === null || plan.rows.length === 0) {
      return { plan, outcome: null };
    }
    const outcome = await this.seed(tx, {
      ...params,
      plan,
      originProvinceId: plan.originProvinceId,
    });
    return { plan, outcome };
  }

  /** Best-effort removal of copied objects after a rollback. Never throws. */
  async discardCopies(storageKeys: readonly string[]): Promise<void> {
    if (storageKeys.length === 0) return;
    await this.seeder.discardCopies(storageKeys);
  }

  /** Reads the application's rows and province; writes nothing. */
  async plan(application: VendorApplication, tx: Tx): Promise<SeedingPlan> {
    const [products, documents, originProvinceId] = await Promise.all([
      this.repo.findProductsByApplicationId(application.id, tx),
      this.repo.findDocumentsByApplicationId(application.id, tx),
      this.resolveProvinceId(application, tx),
    ]);
    const documentById = new Map(documents.map((document) => [document.id, document]));

    const rows: ApplicationProductSeedRow[] = [];
    const problems: SeedingProblem[] = [];
    for (const product of products) {
      const missing: string[] = [];
      if (product.certificateNumber.trim() === '') missing.push('thiếu số quyết định');
      if (product.issuingAuthority.trim() === '') missing.push('thiếu cơ quan cấp');
      const document =
        product.documentFileId === null ? undefined : documentById.get(product.documentFileId);
      if (document === undefined) missing.push('thiếu tệp quyết định');

      if (missing.length > 0 || document === undefined) {
        problems.push({
          applicationProductId: product.id,
          productName: product.productName,
          reason: missing.join(', '),
        });
        continue;
      }
      rows.push({
        applicationProductId: product.id,
        productName: product.productName,
        starRating: product.starRating,
        certificateNumber: product.certificateNumber,
        issuingAuthority: product.issuingAuthority,
        issuedAt: product.issuedDate,
        expiresAt: product.expiresAt,
        document: {
          storageKey: document.storageKey,
          fileName: document.fileName,
          mimeType: document.mimeType,
          sizeBytes: document.fileSizeBytes,
        },
      });
    }
    return { rows, problems, originProvinceId };
  }

  private async seed(
    tx: Tx,
    params: {
      application: VendorApplication;
      vendorId: string;
      adminUserId: string;
      plan: SeedingPlan;
      originProvinceId: string;
    },
  ): Promise<SeedOutcome> {
    const { application, plan } = params;
    let result: ApplicationProductSeedResult;
    try {
      result = await this.seeder.seed({
        tx,
        vendorId: params.vendorId,
        adminUserId: params.adminUserId,
        applicantUserId: application.applicantUserId,
        originProvinceId: params.originProvinceId,
        rows: plan.rows,
      });
    } catch (error: unknown) {
      // The seeder's own pre-checks (star rating, date order) fail the same way
      // a missing field does, so they get the same 422 instead of a bare 500.
      if (error instanceof ApplicationProductSeedError) {
        throw new VendorApplicationIncompleteError([error.message]);
      }
      throw error;
    }

    await this.repo.insertEvent(
      {
        applicationId: application.id,
        actorId: params.adminUserId,
        eventType: APPLICATION_PRODUCTS_SEEDED_EVENT,
        payload: {
          vendorId: params.vendorId,
          mapping: result.mapping,
          ...(plan.problems.length > 0 ? { skipped: plan.problems } : {}),
        },
      },
      tx,
    );

    return {
      seededCount: result.mapping.length,
      skipped: plan.problems,
      copiedStorageKeys: result.copiedStorageKeys,
    };
  }

  /**
   * Q64: `address_province` is a name, so it is matched by name, ignoring case
   * and spacing; when it does not match, the pickup province is tried.
   */
  private async resolveProvinceId(application: VendorApplication, tx: Tx): Promise<string | null> {
    const candidates = [application.addressProvince, application.pickupAddressProvince]
      .filter((name): name is string => name !== null && name.trim() !== '')
      .map(normaliseName);
    if (candidates.length === 0) return null;

    const rows = await tx.select({ id: provinces.id, name: provinces.name }).from(provinces);
    for (const candidate of candidates) {
      const match = rows.find((row) => normaliseName(row.name) === candidate);
      if (match) return match.id;
    }
    return null;
  }
}
