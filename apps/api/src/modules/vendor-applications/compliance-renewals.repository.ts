import { Injectable } from '@nestjs/common';
import { and, asc, desc, eq, inArray, isNull, lte, or, sql, type SQL } from 'drizzle-orm';
import { alias } from 'drizzle-orm/pg-core';

import { Tx } from '@/core/database/drizzle.module.js';
import { auditLogs } from '@/core/database/schema/audit-logs.js';
import { mediaAssets } from '@/core/database/schema/media-assets.js';
import {
  productCertifications,
  type ProductCertificationStatus,
} from '@/core/database/schema/product-certifications.js';
import { products } from '@/core/database/schema/products.js';
import { vendors } from '@/core/database/schema/vendors.js';

/** A renewal still waiting on the desk (Q49, migration 0039). */
export const OPEN_RENEWAL_STATUSES = ['PENDING', 'NEED_INFO'] as const;
export type OpenRenewalStatus = (typeof OPEN_RENEWAL_STATUSES)[number];

/**
 * What a queue row is. `NEW` is a first declaration for a product with no
 * current certificate (DR-0055 §3); `RENEWAL` replaces one.
 */
export const RENEWAL_KINDS = ['NEW', 'RENEWAL'] as const;
export type RenewalKind = (typeof RENEWAL_KINDS)[number];

/** How many published products one expiry sweep hides; the next sweep takes the rest. */
export const EXPIRY_SWEEP_BATCH = 200;

export interface RenewalListRow {
  id: string;
  status: ProductCertificationStatus;
  certificateNumber: string;
  starRating: number;
  createdAt: Date;
  reviewNote: string | null;
  productId: string;
  productName: string;
  vendorId: string;
  vendorName: string;
  previousId: string | null;
  previousCertificateNumber: string | null;
  previousExpiresAt: Date | null;
}

export interface CertificationSnapshot {
  id: string;
  status: ProductCertificationStatus;
  isCurrent: boolean;
  certificateNumber: string;
  starRating: number;
  issuingAuthority: string;
  issuedAt: Date;
  expiresAt: Date;
  createdAt: Date;
  verifiedAt: Date | null;
  reviewNote: string | null;
  renewsCertificationId: string | null;
  documentFileName: string | null;
  documentStorageKey: string | null;
}

export interface RenewalHeader {
  certification: CertificationSnapshot;
  productId: string;
  productName: string;
  vendorId: string;
  vendorName: string;
}

export interface AffectedProductRow {
  id: string;
  name: string;
  slug: string;
  status: string;
}

const prev = alias(productCertifications, 'previous_certification');

/*
 * The certificate a renewal replaces: the one it names, or — for a row filed
 * before `renews_certification_id` existed, or through "Thêm thủ công", which
 * does not set it — the product's current certificate. Plan/10 3b added the
 * column; no write path fills it yet (TODO(plan10-4b-vendor-renewal)).
 */
const PREVIOUS_ID = sql<string | null>`coalesce(
  ${productCertifications.renewsCertificationId},
  (
    select cur.id from product_certifications cur
    where cur.product_id = ${productCertifications.productId}
      and cur.is_current = true
      and cur.deleted_at is null
      and cur.id <> ${productCertifications.id}
    limit 1
  )
)`;

/**
 * An open row in the certificate queue: a renewal (replaces something) or a
 * new declaration (replaces nothing, DR-0055 §3). `kind` narrows to one.
 */
function renewalPredicate(statuses: readonly OpenRenewalStatus[], kind?: RenewalKind): SQL {
  const kindFilter =
    kind === undefined
      ? undefined
      : kind === 'NEW'
        ? sql`${PREVIOUS_ID} is null`
        : sql`${PREVIOUS_ID} is not null`;
  return (
    and(
      inArray(productCertifications.status, [...statuses]),
      isNull(productCertifications.deletedAt),
      isNull(products.deletedAt),
      kindFilter,
    ) ?? sql`false`
  );
}

const SNAPSHOT_COLUMNS = {
  id: productCertifications.id,
  status: productCertifications.status,
  isCurrent: productCertifications.isCurrent,
  certificateNumber: productCertifications.certificateNumber,
  starRating: productCertifications.starRating,
  issuingAuthority: productCertifications.issuingAuthority,
  issuedAt: productCertifications.issuedAt,
  expiresAt: productCertifications.expiresAt,
  createdAt: productCertifications.createdAt,
  verifiedAt: productCertifications.verifiedAt,
  reviewNote: productCertifications.reviewNote,
  renewsCertificationId: productCertifications.renewsCertificationId,
  documentFileName: mediaAssets.originalFileName,
  documentStorageKey: mediaAssets.storageKey,
};

/**
 * Reads and writes behind the renewal review (plan/10 4b, Figma `504:50694`,
 * DR-0044 §7) and the expiry sweep. Runs inside the caller's `runAsAdmin`
 * transaction.
 */
@Injectable()
export class ComplianceRenewalsRepository {
  async listRenewals(
    statuses: readonly OpenRenewalStatus[],
    page: number,
    limit: number,
    tx: Tx,
    kind?: RenewalKind,
  ): Promise<{ rows: RenewalListRow[]; total: number }> {
    const where = renewalPredicate(statuses, kind);
    const [rows, counted] = await Promise.all([
      tx
        .select({
          id: productCertifications.id,
          status: productCertifications.status,
          certificateNumber: productCertifications.certificateNumber,
          starRating: productCertifications.starRating,
          createdAt: productCertifications.createdAt,
          reviewNote: productCertifications.reviewNote,
          productId: products.id,
          productName: products.name,
          vendorId: vendors.id,
          vendorName: vendors.name,
          previousId: prev.id,
          previousCertificateNumber: prev.certificateNumber,
          previousExpiresAt: prev.expiresAt,
        })
        .from(productCertifications)
        .innerJoin(products, eq(products.id, productCertifications.productId))
        .innerJoin(vendors, eq(vendors.id, productCertifications.vendorId))
        .leftJoin(prev, eq(prev.id, PREVIOUS_ID))
        .where(where)
        // The certificate closest to lapsing first: its products hide soonest.
        .orderBy(sql`${prev.expiresAt} asc nulls last`, asc(productCertifications.createdAt))
        .limit(limit)
        .offset((page - 1) * limit),
      tx
        .select({ total: sql<number>`count(*)::int` })
        .from(productCertifications)
        .innerJoin(products, eq(products.id, productCertifications.productId))
        .where(where),
    ]);
    return { rows, total: counted[0]?.total ?? 0 };
  }

  async findRenewal(
    id: string,
    tx: Tx,
  ): Promise<(RenewalHeader & { previousId: string | null }) | null> {
    const [row] = await tx
      .select({
        ...SNAPSHOT_COLUMNS,
        productId: products.id,
        productName: products.name,
        productDeletedAt: products.deletedAt,
        vendorId: vendors.id,
        vendorName: vendors.name,
        deletedAt: productCertifications.deletedAt,
        previousId: PREVIOUS_ID,
      })
      .from(productCertifications)
      .innerJoin(products, eq(products.id, productCertifications.productId))
      .innerJoin(vendors, eq(vendors.id, productCertifications.vendorId))
      .leftJoin(mediaAssets, eq(mediaAssets.id, productCertifications.documentAssetId))
      .where(eq(productCertifications.id, id))
      .limit(1);
    if (row?.deletedAt !== null || row.productDeletedAt !== null) return null;

    return {
      certification: {
        id: row.id,
        status: row.status,
        isCurrent: row.isCurrent,
        certificateNumber: row.certificateNumber,
        starRating: row.starRating,
        issuingAuthority: row.issuingAuthority,
        issuedAt: row.issuedAt,
        expiresAt: row.expiresAt,
        createdAt: row.createdAt,
        verifiedAt: row.verifiedAt,
        reviewNote: row.reviewNote,
        renewsCertificationId: row.renewsCertificationId,
        documentFileName: row.documentFileName,
        documentStorageKey: row.documentStorageKey,
      },
      productId: row.productId,
      productName: row.productName,
      vendorId: row.vendorId,
      vendorName: row.vendorName,
      previousId: row.previousId,
    };
  }

  async findSnapshot(id: string, tx: Tx): Promise<CertificationSnapshot | null> {
    const [row] = await tx
      .select(SNAPSHOT_COLUMNS)
      .from(productCertifications)
      .leftJoin(mediaAssets, eq(mediaAssets.id, productCertifications.documentAssetId))
      .where(eq(productCertifications.id, id))
      .limit(1);
    return row ?? null;
  }

  /**
   * "Sản phẩm bị ảnh hưởng": the renewal's own product, plus the gian hàng's
   * other live products whose current certificate carries the same decision
   * number — one OCOP decision often covers a product line, and each product
   * holds its own copy here.
   */
  async findAffectedProducts(
    productId: string,
    vendorId: string,
    previousCertificateNumber: string | null,
    tx: Tx,
  ): Promise<AffectedProductRow[]> {
    const sameDecision =
      previousCertificateNumber === null
        ? undefined
        : sql`exists (
            select 1 from product_certifications cur
            where cur.product_id = ${products.id}
              and cur.is_current = true
              and cur.deleted_at is null
              and cur.certificate_number = ${previousCertificateNumber}
          )`;
    return tx
      .select({
        id: products.id,
        name: products.name,
        slug: products.slug,
        status: products.status,
      })
      .from(products)
      .where(
        and(
          eq(products.vendorId, vendorId),
          isNull(products.deletedAt),
          sameDecision === undefined
            ? eq(products.id, productId)
            : or(eq(products.id, productId), sameDecision),
        ),
      )
      .orderBy(desc(eq(products.id, productId)), asc(products.name));
  }

  /** Lock the product, then the row, in the order `ProductCertificationService` uses. */
  async lockForDecision(
    id: string,
    tx: Tx,
  ): Promise<{
    id: string;
    productId: string;
    vendorId: string;
    status: ProductCertificationStatus;
    deletedAt: Date | null;
  } | null> {
    const [initial] = await tx
      .select({ productId: productCertifications.productId })
      .from(productCertifications)
      .where(eq(productCertifications.id, id))
      .limit(1);
    if (initial === undefined) return null;
    await tx
      .select({ id: products.id })
      .from(products)
      .where(eq(products.id, initial.productId))
      .for('update');
    const [row] = await tx
      .select({
        id: productCertifications.id,
        productId: productCertifications.productId,
        vendorId: productCertifications.vendorId,
        status: productCertifications.status,
        deletedAt: productCertifications.deletedAt,
      })
      .from(productCertifications)
      .where(eq(productCertifications.id, id))
      .for('update');
    return row ?? null;
  }

  /** `PENDING → NEED_INFO` with the reviewer's note (ck_product_certifications_need_info_note). */
  async markNeedInfo(id: string, note: string, now: Date, tx: Tx): Promise<boolean> {
    const updated = await tx
      .update(productCertifications)
      .set({ status: 'NEED_INFO', reviewNote: note, updatedAt: now })
      .where(and(eq(productCertifications.id, id), eq(productCertifications.status, 'PENDING')))
      .returning({ id: productCertifications.id });
    return updated.length > 0;
  }

  /**
   * "Từ chối": the row closes as `REVOKED` with the reviewer and the reason.
   * The table has no `REJECTED`; `REVOKED` with a `review_note` and without
   * ever having been current is how a refused renewal reads (DR-0044 §7).
   */
  async markRejected(
    id: string,
    note: string,
    actorId: string,
    now: Date,
    tx: Tx,
  ): Promise<boolean> {
    const updated = await tx
      .update(productCertifications)
      .set({
        status: 'REVOKED',
        reviewNote: note,
        verifiedByUserId: actorId,
        verifiedAt: now,
        isCurrent: false,
        updatedAt: now,
      })
      .where(
        and(
          eq(productCertifications.id, id),
          inArray(productCertifications.status, [...OPEN_RENEWAL_STATUSES]),
        ),
      )
      .returning({ id: productCertifications.id });
    return updated.length > 0;
  }

  /**
   * Published products whose current certificate has lapsed. `is_current`
   * stays on the lapsed row (it is still the latest verified one); the product
   * is what goes dark.
   */
  async findPublishedWithLapsedCertificate(
    now: Date,
    limit: number,
    tx: Tx,
  ): Promise<{ productId: string; vendorId: string; certificationId: string; expiresAt: Date }[]> {
    return tx
      .select({
        productId: products.id,
        vendorId: products.vendorId,
        certificationId: productCertifications.id,
        expiresAt: productCertifications.expiresAt,
      })
      .from(products)
      .innerJoin(
        productCertifications,
        and(
          eq(productCertifications.productId, products.id),
          eq(productCertifications.isCurrent, true),
          isNull(productCertifications.deletedAt),
        ),
      )
      .where(
        and(
          eq(products.status, 'PUBLISHED'),
          isNull(products.deletedAt),
          lte(productCertifications.expiresAt, now),
        ),
      )
      .orderBy(asc(productCertifications.expiresAt))
      .limit(limit);
  }

  /**
   * `PUBLISHED → DRAFT`, the same move `ProductPublicationService.unpublishProduct`
   * makes. The status sits in the `WHERE`, so a product published or hidden
   * meanwhile is left alone.
   */
  async hideProduct(productId: string, now: Date, tx: Tx): Promise<boolean> {
    const updated = await tx
      .update(products)
      .set({ status: 'DRAFT', publishedAt: null, updatedAt: now })
      .where(and(eq(products.id, productId), eq(products.status, 'PUBLISHED')))
      .returning({ id: products.id });
    return updated.length > 0;
  }

  async audit(
    entry: {
      actorId: string | null;
      vendorId: string;
      action:
        | 'PRODUCT_CERTIFICATION_RENEWAL_NEED_INFO'
        | 'PRODUCT_CERTIFICATION_RENEWAL_REJECTED'
        | 'PRODUCT_AUTO_HIDDEN_CERTIFICATION_EXPIRED';
      resourceType: 'ProductCertification' | 'Product';
      resourceId: string;
      beforeState: Record<string, unknown> | null;
      afterState: Record<string, unknown>;
    },
    tx: Tx,
  ): Promise<void> {
    await tx.insert(auditLogs).values(entry);
  }
}
