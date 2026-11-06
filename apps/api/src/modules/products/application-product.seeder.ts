import { randomBytes, randomUUID } from 'node:crypto';

import { Inject, Injectable, Logger } from '@nestjs/common';
import { eq } from 'drizzle-orm';

import type { Tx } from '@/core/database/drizzle.module.js';
import { categories } from '@/core/database/schema/categories.js';
import { mediaAssets } from '@/core/database/schema/media-assets.js';
import { productCertifications } from '@/core/database/schema/product-certifications.js';
import { products } from '@/core/database/schema/products.js';
import { VENDOR_CERTIFICATION_PREFIX } from '@/integrations/storage/r2-storage.service.js';
import {
  STORAGE_PROVIDER,
  type StorageProvider,
} from '@/integrations/storage/storage.interface.js';

/** Slug of the inactive category a seeded product waits in (migration 0048). */
export const PLACEHOLDER_CATEGORY_SLUG = 'chua-phan-loai';

const SLUG_STEM_MAX_LENGTH = 80;

const EXTENSION_BY_MIME_TYPE: Record<string, string> = {
  'application/pdf': 'pdf',
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
};

/**
 * One preliminary product of an application, as the seeder needs it. The
 * caller reads these from `vendor_application_products` joined to the decision
 * document; the seeder never reads the application tables itself.
 */
export interface ApplicationProductSeedRow {
  applicationProductId: string;
  productName: string;
  starRating: number;
  certificateNumber: string;
  issuingAuthority: string;
  issuedAt: Date;
  expiresAt: Date;
  /** The decision scan in the `vendor-applications/` area; copied, never shared. */
  document: {
    storageKey: string;
    fileName: string;
    mimeType: string;
    sizeBytes: number;
  };
}

/**
 * A preliminary product whose certificate cannot be seeded (Q63, backfill
 * only): only the `DRAFT` product is created, with no scan copied and no
 * certification written.
 */
export interface ApplicationProductOnlySeedRow {
  applicationProductId: string;
  productName: string;
}

export interface ApplicationProductSeedParams {
  /** The caller's `admin`-mode transaction. The seeder never opens or commits one. */
  tx: Tx;
  vendorId: string;
  /** The admin approving the application: `verified_by_user_id` of every certificate. */
  adminUserId: string;
  /** The applicant: `created_by_user_id` of every copied document. */
  applicantUserId: string;
  /** Already resolved by the caller (Q64); the seeder does not guess a province. */
  originProvinceId: string;
  rows: readonly ApplicationProductSeedRow[];
  /** Products created without a certificate (Q63, backfill only). */
  productOnlyRows?: readonly ApplicationProductOnlySeedRow[];
}

export interface ApplicationProductSeedMapping {
  applicationProductId: string;
  productId: string;
  /** `null` for a product-only row. */
  certificationId: string | null;
}

export interface ApplicationProductSeedResult {
  /** The payload of the `APPLICATION_PRODUCTS_SEEDED` event. */
  mapping: ApplicationProductSeedMapping[];
  /**
   * Keys of the objects this call copied. If the caller's transaction rolls
   * back after `seed` returned, it hands these to `discardCopies`.
   */
  copiedStorageKeys: string[];
}

/** A row the seeder cannot turn into a valid product and certificate. */
export class ApplicationProductSeedError extends Error {
  constructor(
    message: string,
    readonly applicationProductId?: string,
  ) {
    super(message);
    this.name = 'ApplicationProductSeedError';
  }
}

/**
 * `ck_products_slug` allows `^[a-z0-9]+(-[a-z0-9]+)*$`. Vietnamese letters are
 * folded to ASCII (`đ` has no decomposition, so it is mapped by hand), anything
 * else becomes a separator, and a name with no usable character falls back to a
 * fixed stem so the slug is never empty.
 */
export function slugifyProductName(name: string): string {
  const stem = name
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .replace(/đ/gu, 'd')
    .replace(/Đ/gu, 'D')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, SLUG_STEM_MAX_LENGTH)
    .replace(/-+$/g, '');
  return stem === '' ? 'san-pham' : stem;
}

function extensionOf(document: ApplicationProductSeedRow['document']): string {
  const fromName = /\.([a-zA-Z0-9]{1,8})$/.exec(document.fileName)?.[1]?.toLowerCase();
  return fromName ?? EXTENSION_BY_MIME_TYPE[document.mimeType] ?? 'bin';
}

/**
 * Turns the preliminary products of an accepted application into a `DRAFT`
 * product, a private certificate scan and a `VERIFIED` current certification
 * each (DR-0055 §1).
 *
 * It lives in this module because the rules it must respect — the slug check,
 * the composite product/vendor key, the `ck_product_certifications_*` family —
 * belong to the product tables, not to the application module that calls it
 * from `acceptApplication` and from the backfill script, so both give the same
 * result.
 *
 * Order, from the DR: validate every row, copy every object, then write. An
 * object copy is network I/O and cannot join the Postgres transaction, so a
 * failure while writing deletes the copies this call made, and the caller does
 * the same through `discardCopies` if its own transaction rolls back later. An
 * orphaned copy in the private bucket leaks nothing and breaks nothing; it is
 * cleaned up on a best-effort basis.
 */
@Injectable()
export class ApplicationProductSeeder {
  private readonly logger = new Logger(ApplicationProductSeeder.name);

  constructor(@Inject(STORAGE_PROVIDER) private readonly storage: StorageProvider) {}

  async seed(params: ApplicationProductSeedParams): Promise<ApplicationProductSeedResult> {
    const { tx, rows } = params;
    const productOnlyRows = params.productOnlyRows ?? [];
    if (rows.length === 0 && productOnlyRows.length === 0) {
      return { mapping: [], copiedStorageKeys: [] };
    }

    for (const row of rows) this.assertSeedable(row);
    for (const row of productOnlyRows) {
      if (row.productName.trim() === '') {
        throw new ApplicationProductSeedError(
          'Sản phẩm của hồ sơ không chuyển được: thiếu tên sản phẩm',
          row.applicationProductId,
        );
      }
    }

    const placeholderCategoryId = await this.findPlaceholderCategoryId(tx);

    const copies = rows.map((row) => ({
      row,
      targetKey: `${VENDOR_CERTIFICATION_PREFIX}${params.vendorId}/${randomUUID()}.${extensionOf(row.document)}`,
    }));

    const copiedStorageKeys: string[] = [];
    try {
      for (const { row, targetKey } of copies) {
        await this.storage.copyObject(row.document.storageKey, targetKey);
        copiedStorageKeys.push(targetKey);
      }
      const mapping = await this.write(params, placeholderCategoryId, copies);
      mapping.push(
        ...(await this.writeProductOnly(params, placeholderCategoryId, productOnlyRows)),
      );
      return { mapping, copiedStorageKeys };
    } catch (error: unknown) {
      await this.discardCopies(copiedStorageKeys);
      throw error;
    }
  }

  /** Best-effort removal of copies whose rows never committed. Never throws. */
  async discardCopies(storageKeys: readonly string[]): Promise<void> {
    for (const key of storageKeys) {
      try {
        await this.storage.deleteObject(key);
      } catch (error: unknown) {
        this.logger.warn(
          `Could not delete orphaned certificate copy ${key}: ${
            error instanceof Error ? error.message : String(error)
          }`,
        );
      }
    }
  }

  private async writeProductOnly(
    params: ApplicationProductSeedParams,
    categoryId: string,
    rows: readonly ApplicationProductOnlySeedRow[],
  ): Promise<ApplicationProductSeedMapping[]> {
    const mapping: ApplicationProductSeedMapping[] = [];
    for (const row of rows) {
      const [product] = await params.tx
        .insert(products)
        .values({
          vendorId: params.vendorId,
          categoryId,
          originProvinceId: params.originProvinceId,
          name: row.productName.trim(),
          slug: `${slugifyProductName(row.productName)}-${randomBytes(3).toString('hex')}`,
          status: 'DRAFT',
        })
        .returning({ id: products.id });
      if (!product) throw new Error('Không thể tạo sản phẩm từ hồ sơ');
      mapping.push({
        applicationProductId: row.applicationProductId,
        productId: product.id,
        certificationId: null,
      });
    }
    return mapping;
  }

  private async write(
    params: ApplicationProductSeedParams,
    categoryId: string,
    copies: readonly { row: ApplicationProductSeedRow; targetKey: string }[],
  ): Promise<ApplicationProductSeedMapping[]> {
    const { tx, vendorId, adminUserId, applicantUserId, originProvinceId } = params;
    const verifiedAt = new Date();
    const mapping: ApplicationProductSeedMapping[] = [];

    for (const { row, targetKey } of copies) {
      const [asset] = await tx
        .insert(mediaAssets)
        .values({
          storageKey: targetKey,
          originalFileName: row.document.fileName,
          mimeType: row.document.mimeType,
          sizeBytes: row.document.sizeBytes,
          visibility: 'PRIVATE',
          status: 'VERIFIED',
          vendorId,
          createdByUserId: applicantUserId,
        })
        .returning({ id: mediaAssets.id });

      const [product] = await tx
        .insert(products)
        .values({
          vendorId,
          categoryId,
          originProvinceId,
          name: row.productName.trim(),
          // Six random hex characters make a collision negligible, so no lookup loop.
          slug: `${slugifyProductName(row.productName)}-${randomBytes(3).toString('hex')}`,
          status: 'DRAFT',
        })
        .returning({ id: products.id });

      if (!asset || !product) throw new Error('Không thể tạo sản phẩm từ hồ sơ');

      const [certification] = await tx
        .insert(productCertifications)
        .values({
          productId: product.id,
          vendorId,
          starRating: row.starRating,
          certificateNumber: row.certificateNumber.trim(),
          issuingAuthority: row.issuingAuthority.trim(),
          issuedAt: row.issuedAt,
          expiresAt: row.expiresAt,
          documentAssetId: asset.id,
          status: 'VERIFIED',
          isCurrent: true,
          verifiedByUserId: adminUserId,
          verifiedAt,
        })
        .returning({ id: productCertifications.id });

      if (!certification) throw new Error('Không thể tạo chứng nhận từ hồ sơ');

      mapping.push({
        applicationProductId: row.applicationProductId,
        productId: product.id,
        certificationId: certification.id,
      });
    }

    return mapping;
  }

  /**
   * The checks the table constraints would otherwise report as a bare 409
   * after the objects were already copied. Q65: an expired certificate is
   * still seeded, so only the ordering of the two dates is checked.
   */
  private assertSeedable(row: ApplicationProductSeedRow): void {
    const fail = (reason: string): never => {
      throw new ApplicationProductSeedError(
        `Sản phẩm "${row.productName}" của hồ sơ không chuyển được: ${reason}`,
        row.applicationProductId,
      );
    };
    if (row.productName.trim() === '') fail('thiếu tên sản phẩm');
    if (![3, 4, 5].includes(row.starRating)) fail('hạng sao OCOP phải là 3, 4 hoặc 5');
    if (row.certificateNumber.trim() === '') fail('thiếu số quyết định');
    if (row.issuingAuthority.trim() === '') fail('thiếu cơ quan cấp');
    if (!(row.expiresAt > row.issuedAt)) fail('ngày hết hạn phải sau ngày cấp');
    if (row.document.storageKey.trim() === '') fail('thiếu tệp quyết định');
    if (!(row.document.sizeBytes > 0)) fail('tệp quyết định rỗng');
  }

  private async findPlaceholderCategoryId(tx: Tx): Promise<string> {
    const [category] = await tx
      .select({ id: categories.id })
      .from(categories)
      .where(eq(categories.slug, PLACEHOLDER_CATEGORY_SLUG))
      .limit(1);
    if (!category) {
      throw new Error(
        `Danh mục "${PLACEHOLDER_CATEGORY_SLUG}" chưa tồn tại; hãy chạy migration 0048 trước khi chuyển sản phẩm từ hồ sơ.`,
      );
    }
    return category.id;
  }
}
