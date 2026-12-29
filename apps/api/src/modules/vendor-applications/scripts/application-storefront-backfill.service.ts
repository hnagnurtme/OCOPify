import { randomUUID } from 'node:crypto';

import { Inject, Injectable } from '@nestjs/common';
import { and, asc, eq, inArray, isNotNull, isNull } from 'drizzle-orm';
import sharp from 'sharp';

import { taxIdSchema } from '@repo/shared-types';

import type { Tx } from '@/core/database/drizzle.module.js';
import {
  auditLogs,
  mediaAssets,
  provinces,
  type Vendor,
  type VendorApplication,
  vendorApplicationDocuments,
  vendorApplications,
  vendorPayoutAccounts,
  vendors,
  wards,
} from '@/core/database/schema/index.js';
import { TransactionManager } from '@/core/database/transaction.manager.js';
import { STORAGE_PROVIDER, type StorageProvider } from '@/integrations/storage/index.js';
import { ApplicationBrandingService } from '@/modules/vendor-applications/application-branding.service.js';
import { VendorApplicationsRepository } from '@/modules/vendor-applications/vendor-applications.repository.js';

import {
  PLACEHOLDER_WARD,
  STOREFRONT_BACKFILL_SHOPS,
  type StorefrontBackfillShop,
} from './application-storefront-backfill.data.js';

export interface StorefrontBackfillChange {
  field: string;
  before: string | null;
  after: string;
}

export interface StorefrontBackfillReport {
  slug: string;
  /** Planned when listing, written when applying. */
  changes: StorefrontBackfillChange[];
  notes: string[];
  /** Set when the shop was rolled back. */
  error?: string;
}

interface Plan {
  application: Partial<typeof vendorApplications.$inferInsert>;
  vendor: Partial<typeof vendors.$inferInsert>;
  /** `generate`: also becomes the public logo. A string is the public key to copy. */
  logo: 'generate' | { copyFrom: string; sizeBytes: number; mimeType: string } | null;
  cover: { copyFrom: string; sizeBytes: number; mimeType: string } | null;
  changes: StorefrontBackfillChange[];
  notes: string[];
}

export const STOREFRONT_BACKFILL_AUDIT_ACTION = 'VENDOR_APPLICATION_STOREFRONT_BACKFILLED';

const blank = (value: string | null): boolean => value === null || value.trim() === '';
const maskAccount = (value: string): string => `****${value.slice(-4)}`;

/** `0309829579-03` → `0309829579-003`. Anything else is not this mistake. */
export function repairBranchTaxId(taxId: string | null): string | null {
  if (taxId === null || taxIdSchema.safeParse(taxId).success) return null;
  const match = /^(\d{10})-(\d{2})$/.exec(taxId.trim());
  return match === null ? null : `${match[1] ?? ''}-0${match[2] ?? ''}`;
}

export async function renderMonogramLogo(shop: StorefrontBackfillShop): Promise<Buffer> {
  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512" viewBox="0 0 512 512">` +
    `<rect width="512" height="512" fill="${shop.background}"/>` +
    `<path d="${shop.monogram}" fill="#ffffff"/></svg>`;
  return sharp(Buffer.from(svg)).png().toBuffer();
}

/**
 * Completes the twelve demo shops of plan/18: the storefront part of their
 * accepted applications, their ward, a logo of their own and a tax id in the
 * format the tax report accepts.
 *
 * Only empty fields are written, apart from three known-bad values: the
 * placeholder ward, a logo that is the cover photo, and the two-digit branch
 * suffix. Each shop is its own transaction and a second run changes nothing.
 * `vendor_payout_accounts` is only read (DR-0053).
 */
@Injectable()
export class ApplicationStorefrontBackfillService {
  constructor(
    @Inject(TransactionManager) private readonly txManager: TransactionManager,
    @Inject(VendorApplicationsRepository) private readonly repo: VendorApplicationsRepository,
    @Inject(ApplicationBrandingService) private readonly branding: ApplicationBrandingService,
    @Inject(STORAGE_PROVIDER) private readonly storage: StorageProvider,
  ) {}

  async run(options: {
    apply: boolean;
    shops?: Readonly<Record<string, StorefrontBackfillShop>>;
  }): Promise<StorefrontBackfillReport[]> {
    const shops = options.shops ?? STOREFRONT_BACKFILL_SHOPS;
    const candidates = await this.txManager.runAsAdmin('backfill:storefront:list', (tx) =>
      tx
        .select({
          applicationId: vendorApplications.id,
          vendorId: vendors.id,
          slug: vendors.slug,
        })
        .from(vendorApplications)
        .innerJoin(vendors, eq(vendors.id, vendorApplications.approvedVendorId))
        .where(
          and(
            eq(vendorApplications.status, 'ACCEPTED'),
            isNull(vendors.deletedAt),
            inArray(vendors.slug, Object.keys(shops)),
          ),
        )
        .orderBy(asc(vendors.slug)),
    );

    const reports: StorefrontBackfillReport[] = [];
    for (const candidate of candidates) {
      const shop = shops[candidate.slug];
      if (shop !== undefined) reports.push(await this.process(candidate, shop, options.apply));
    }
    return reports;
  }

  private async process(
    candidate: { applicationId: string; vendorId: string; slug: string },
    shop: StorefrontBackfillShop,
    apply: boolean,
  ): Promise<StorefrontBackfillReport> {
    const writtenKeys: string[] = [];
    try {
      return await this.txManager.runAsAdmin(
        `backfill:storefront:${candidate.slug}`,
        async (tx) => {
          const application = await this.repo.findByIdForUpdate(candidate.applicationId, tx);
          const [vendor] = await tx
            .select()
            .from(vendors)
            .where(eq(vendors.id, candidate.vendorId))
            .for('update');
          if (!application || !vendor) throw new Error('Hồ sơ hoặc gian hàng không còn');

          const plan = await this.plan(application, vendor, shop, tx);
          if (apply && plan.changes.length > 0) {
            await this.write(application, vendor, shop, plan, writtenKeys, tx);
          }
          return { slug: candidate.slug, changes: plan.changes, notes: plan.notes };
        },
      );
    } catch (error: unknown) {
      await this.branding.discardCopies(writtenKeys);
      return {
        slug: candidate.slug,
        changes: [],
        notes: [],
        error: error instanceof Error ? error.message : String(error),
      };
    }
  }

  private async plan(
    application: VendorApplication,
    vendor: Vendor,
    shop: StorefrontBackfillShop,
    tx: Tx,
  ): Promise<Plan> {
    const plan: Plan = {
      application: {},
      vendor: {},
      logo: null,
      cover: null,
      changes: [],
      notes: [],
    };
    const change = (field: string, before: string | null, after: string): void => {
      plan.changes.push({ field, before, after });
    };

    // Ward
    let ward = application.addressWard === PLACEHOLDER_WARD ? null : application.addressWard;
    if (ward === null && shop.ward === null) {
      plan.notes.push('Chưa xác định được phường/xã mới, để nguyên');
    } else if (ward === null && shop.ward !== null) {
      ward = shop.ward;
      await this.assertWard(ward, application.addressProvince, tx);
      plan.application.addressWard = ward;
      change('application.addressWard', application.addressWard, ward);
    }
    if (blank(vendor.addressWard) && ward !== null) {
      if (vendor.addressProvince === application.addressProvince) {
        plan.vendor.addressWard = ward;
        change('vendor.addressWard', vendor.addressWard, ward);
      } else {
        plan.notes.push('Tỉnh của gian hàng khác hồ sơ, không điền phường/xã gian hàng');
      }
    }

    // Pickup address: all or nothing, so two addresses are never mixed.
    if (
      blank(application.pickupAddressProvince) &&
      blank(application.pickupAddressWard) &&
      blank(application.pickupAddressDetail)
    ) {
      plan.application.pickupAddressProvince = application.addressProvince;
      plan.application.pickupAddressDetail = application.addressDetail;
      if (ward !== null) plan.application.pickupAddressWard = ward;
      change(
        'application.pickupAddress',
        null,
        [application.addressDetail, ward, application.addressProvince]
          .filter((part) => part !== null)
          .join(', '),
      );
    }

    // Bank account: the one the system recorded as coming from this application.
    if (
      blank(application.bankCode) &&
      blank(application.bankName) &&
      blank(application.bankAccountNumber) &&
      blank(application.bankAccountHolder)
    ) {
      const [account] = await tx
        .select()
        .from(vendorPayoutAccounts)
        .where(
          and(
            eq(vendorPayoutAccounts.sourceApplicationId, application.id),
            eq(vendorPayoutAccounts.vendorId, vendor.id),
            isNotNull(vendorPayoutAccounts.activatedAt),
          ),
        )
        .orderBy(asc(vendorPayoutAccounts.createdAt))
        .limit(1);
      if (account === undefined) {
        plan.notes.push('Không có tài khoản nhận tiền nào đến từ hồ sơ này');
      } else {
        plan.application.bankCode = account.bankCode;
        plan.application.bankName = account.bankName;
        plan.application.bankAccountNumber = account.accountNumber;
        plan.application.bankAccountHolder = account.accountHolder;
        change(
          'application.bankAccount',
          null,
          `${account.bankCode} ${maskAccount(account.accountNumber)}`,
        );
      }
    }

    // Tax id
    const taxId = repairBranchTaxId(vendor.taxId);
    if (taxId !== null) {
      plan.vendor.taxId = taxId;
      change('vendor.taxId', vendor.taxId, taxId);
    }

    // Images
    const documents = await this.repo.findDocumentsByApplicationId(application.id, tx);
    const has = (type: 'STORE_LOGO' | 'STORE_COVER'): boolean =>
      documents.some((document) => document.documentType === type);
    if (!has('STORE_LOGO')) {
      const ownLogo = vendor.logoAssetId !== null && vendor.logoAssetId !== vendor.coverAssetId;
      plan.logo = ownLogo ? await this.publicAsset(vendor.logoAssetId, tx) : 'generate';
      change(
        'application.STORE_LOGO',
        null,
        ownLogo ? 'chép logo của gian hàng' : `logo chữ ${shop.initials}`,
      );
      if (!ownLogo) {
        change('vendor.logoAssetId', vendor.logoAssetId, `logo chữ ${shop.initials}`);
      }
    }
    if (!has('STORE_COVER')) {
      plan.cover = await this.publicAsset(vendor.coverAssetId, tx);
      if (plan.cover === null) plan.notes.push('Gian hàng không có ảnh bìa để chép');
      else change('application.STORE_COVER', null, 'chép ảnh bìa của gian hàng');
    }
    return plan;
  }

  private async write(
    application: VendorApplication,
    vendor: Vendor,
    shop: StorefrontBackfillShop,
    plan: Plan,
    writtenKeys: string[],
    tx: Tx,
  ): Promise<void> {
    if (Object.keys(plan.application).length > 0) {
      await tx
        .update(vendorApplications)
        .set(plan.application)
        .where(eq(vendorApplications.id, application.id));
    }
    if (Object.keys(plan.vendor).length > 0) {
      await tx.update(vendors).set(plan.vendor).where(eq(vendors.id, vendor.id));
    }

    if (plan.logo === 'generate') {
      const body = await renderMonogramLogo(shop);
      const storageKey = `vendor-applications/${application.id}/STORE_LOGO-${randomUUID()}.png`;
      writtenKeys.push(storageKey);
      await this.storage.putObject(storageKey, body, 'image/png');
      await tx.insert(vendorApplicationDocuments).values({
        applicationId: application.id,
        documentType: 'STORE_LOGO',
        storageKey,
        fileName: 'logo.png',
        mimeType: 'image/png',
        fileSizeBytes: body.byteLength,
      });
      // The path an approval takes: private document in, public asset out.
      const outcome = await this.branding.seedForAcceptance(tx, {
        applicationId: application.id,
        vendorId: vendor.id,
        applicantUserId: application.applicantUserId,
        needsCover: false,
      });
      writtenKeys.push(...outcome.publishedStorageKeys);
      if (outcome.logoAssetId === null) throw new Error('Không xuất bản được logo');
    } else if (plan.logo !== null) {
      await this.copyDocument('STORE_LOGO', application.id, plan.logo, writtenKeys, tx);
    }
    if (plan.cover !== null) {
      await this.copyDocument('STORE_COVER', application.id, plan.cover, writtenKeys, tx);
    }

    // `before` is what a manual undo needs; account numbers are masked in it.
    await tx.insert(auditLogs).values({
      actorId: null,
      vendorId: vendor.id,
      action: STOREFRONT_BACKFILL_AUDIT_ACTION,
      resourceType: 'VendorApplication',
      resourceId: application.id,
      beforeState: Object.fromEntries(plan.changes.map((entry) => [entry.field, entry.before])),
      afterState: Object.fromEntries(plan.changes.map((entry) => [entry.field, entry.after])),
    });
  }

  private async copyDocument(
    documentType: 'STORE_LOGO' | 'STORE_COVER',
    applicationId: string,
    source: { copyFrom: string; sizeBytes: number; mimeType: string },
    writtenKeys: string[],
    tx: Tx,
  ): Promise<void> {
    const extension = source.copyFrom.split('.').pop() ?? 'webp';
    const storageKey = `vendor-applications/${applicationId}/${documentType}-${randomUUID()}.${extension}`;
    writtenKeys.push(storageKey);
    await this.storage.copyObject(source.copyFrom, storageKey);
    await tx.insert(vendorApplicationDocuments).values({
      applicationId,
      documentType,
      storageKey,
      fileName: `${documentType === 'STORE_LOGO' ? 'logo' : 'cover'}.${extension}`,
      mimeType: source.mimeType,
      fileSizeBytes: source.sizeBytes,
    });
  }

  private async publicAsset(
    assetId: string | null,
    tx: Tx,
  ): Promise<{ copyFrom: string; sizeBytes: number; mimeType: string } | null> {
    if (assetId === null) return null;
    const [asset] = await tx
      .select({
        copyFrom: mediaAssets.storageKey,
        sizeBytes: mediaAssets.sizeBytes,
        mimeType: mediaAssets.mimeType,
      })
      .from(mediaAssets)
      .where(eq(mediaAssets.id, assetId))
      .limit(1);
    return asset ?? null;
  }

  private async assertWard(ward: string, province: string, tx: Tx): Promise<void> {
    const rows = await tx
      .select({ id: wards.id })
      .from(wards)
      .innerJoin(provinces, eq(provinces.id, wards.provinceId))
      .where(and(eq(wards.name, ward), eq(provinces.name, province), eq(wards.isActive, true)))
      .limit(1);
    if (rows.length === 0) throw new Error(`"${ward}" không có trong danh mục của "${province}"`);
  }
}
