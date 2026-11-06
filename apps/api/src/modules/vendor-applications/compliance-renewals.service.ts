import { Inject, Injectable, Logger } from '@nestjs/common';

import { CacheService } from '@/core/cache/index.js';
import type { ProductCertificationStatus } from '@/core/database/schema/product-certifications.js';
import { TransactionManager } from '@/core/database/transaction.manager.js';
import { STORAGE_PROVIDER, type StorageProvider } from '@/integrations/storage/index.js';

import {
  ComplianceRenewalsRepository,
  EXPIRY_SWEEP_BATCH,
  OPEN_RENEWAL_STATUSES,
  type AffectedProductRow,
  type CertificationSnapshot,
  type OpenRenewalStatus,
  type RenewalKind,
  type RenewalListRow,
} from './compliance-renewals.repository.js';
import type { QueryRenewalsDto } from './dto/compliance-renewals.dto.js';
import { ProductRenewalNotFoundError, ProductRenewalStateError } from './errors/index.js';

const MS_PER_DAY = 24 * 60 * 60 * 1000;

/** Signed links to a certificate scan live as long as the admin document links. */
const DOCUMENT_URL_TTL_SECONDS = 900;

export interface RenewalListItem {
  id: string;
  /** `NEW` when the product had no current certificate to replace. */
  kind: RenewalKind;
  status: OpenRenewalStatus;
  certificateNumber: string;
  starRating: number;
  submittedAt: string;
  reviewNote: string | null;
  product: { id: string; name: string };
  vendor: { id: string; name: string };
  previous: { id: string; certificateNumber: string; expiresAt: string } | null;
  /** Whole days until the replaced certificate lapses; negative once it has. */
  daysUntilPreviousExpiry: number | null;
}

export interface RenewalPage {
  items: RenewalListItem[];
  meta: { page: number; limit: number; total: number; totalPages: number };
}

export interface CertificationView {
  id: string;
  status: ProductCertificationStatus;
  isCurrent: boolean;
  certificateNumber: string;
  starRating: number;
  issuingAuthority: string;
  issuedAt: string;
  expiresAt: string;
  submittedAt: string;
  verifiedAt: string | null;
  reviewNote: string | null;
  document: { fileName: string; url: string | null } | null;
}

export interface RenewalDetail {
  kind: RenewalKind;
  renewal: CertificationView;
  /** `null` for a `NEW` declaration: there is no older certificate to compare. */
  previous: CertificationView | null;
  product: { id: string; name: string };
  vendor: { id: string; name: string };
  affectedProducts: AffectedProductRow[];
  daysUntilPreviousExpiry: number | null;
}

/** The list query plus the `kind` filter; the DTO does not carry it yet (see `listRenewals`). */
export type RenewalListQuery = QueryRenewalsDto;

/** Days from `now` to `at`, rounded up: "còn 12 ngày" until the day it lapses. */
export function daysUntil(at: Date, now: Date): number {
  return Math.ceil((at.getTime() - now.getTime()) / MS_PER_DAY);
}

function isOpenStatus(status: ProductCertificationStatus): status is OpenRenewalStatus {
  return (OPEN_RENEWAL_STATUSES as readonly string[]).includes(status);
}

function toListItem(row: RenewalListRow, now: Date): RenewalListItem | null {
  if (!isOpenStatus(row.status)) return null;
  const previous =
    row.previousId === null ||
    row.previousCertificateNumber === null ||
    row.previousExpiresAt === null
      ? null
      : {
          id: row.previousId,
          certificateNumber: row.previousCertificateNumber,
          expiresAt: row.previousExpiresAt.toISOString(),
        };
  return {
    id: row.id,
    kind: row.previousId === null ? 'NEW' : 'RENEWAL',
    status: row.status,
    certificateNumber: row.certificateNumber,
    starRating: row.starRating,
    submittedAt: row.createdAt.toISOString(),
    reviewNote: row.reviewNote,
    product: { id: row.productId, name: row.productName },
    vendor: { id: row.vendorId, name: row.vendorName },
    previous,
    daysUntilPreviousExpiry:
      row.previousExpiresAt === null ? null : daysUntil(row.previousExpiresAt, now),
  };
}

/**
 * Renewal review of product OCOP certificates (plan/10 4b, Q49, Figma
 * `504:50694`, DR-0044 §7) and the sweep that hides products whose current
 * certificate has lapsed.
 *
 * Approval is not here: it is `POST admin/product-certifications/:id/verification`
 * (already on `ComplianceDesk`), which swaps the current certificate under the
 * product lock. This service adds the two refusals the table gained in 0039.
 * That endpoint refuses a certificate whose `issued_at` is still ahead, so a
 * renewal filed before its start date cannot be approved early —
 * TODO(plan10-4b-future-issue). Nothing moves `NEED_INFO` back to `PENDING`
 * yet: TODO(plan10-4b-vendor-renewal).
 */
@Injectable()
export class ComplianceRenewalsService {
  private readonly logger = new Logger(ComplianceRenewalsService.name);

  constructor(
    @Inject(TransactionManager) private readonly txManager: TransactionManager,
    @Inject(ComplianceRenewalsRepository) private readonly repo: ComplianceRenewalsRepository,
    @Inject(STORAGE_PROVIDER) private readonly storage: StorageProvider,
    @Inject(CacheService) private readonly cache: CacheService,
  ) {}

  /*
   * TODO(Q69): `kind` is read from `query` but `queryRenewalsSchema` (strict,
   * lane `contract`, dto/compliance-renewals.dto.ts) does not accept it yet, so
   * the HTTP filter is dormant until that DTO gains `kind`. See LANES.md.
   */
  async listRenewals(query: RenewalListQuery, now: Date = new Date()): Promise<RenewalPage> {
    const statuses = query.status === undefined ? OPEN_RENEWAL_STATUSES : [query.status];
    const { rows, total } = await this.txManager.runAsAdmin('compliance:renewals', (tx) =>
      this.repo.listRenewals(statuses, query.page, query.limit, tx, query.kind),
    );
    return {
      items: rows.flatMap((row) => {
        const item = toListItem(row, now);
        return item === null ? [] : [item];
      }),
      meta: {
        page: query.page,
        limit: query.limit,
        total,
        totalPages: Math.ceil(total / query.limit),
      },
    };
  }

  /** "Đối chiếu dữ liệu chứng nhận": the old and new certificate side by side. */
  async getRenewal(id: string, now: Date = new Date()): Promise<RenewalDetail> {
    const loaded = await this.txManager.runAsAdmin('compliance:renewal-detail', async (tx) => {
      const header = await this.repo.findRenewal(id, tx);
      if (header === null) return null;
      if (header.previousId === null) {
        // No predecessor: a declaration waiting on the desk. A verified one is a
        // first certificate already in force, not a queue entry.
        if (header.certification.status === 'VERIFIED') return null;
        const affected = await this.repo.findAffectedProducts(
          header.productId,
          header.vendorId,
          null,
          tx,
        );
        return { header, previous: null, affected };
      }
      const previous = await this.repo.findSnapshot(header.previousId, tx);
      if (previous === null) return null;
      const affected = await this.repo.findAffectedProducts(
        header.productId,
        header.vendorId,
        previous.certificateNumber,
        tx,
      );
      return { header, previous, affected };
    });
    if (loaded === null) throw new ProductRenewalNotFoundError(id);

    const { header, previous, affected } = loaded;
    return {
      kind: previous === null ? 'NEW' : 'RENEWAL',
      renewal: await this.toView(header.certification),
      previous: previous === null ? null : await this.toView(previous),
      product: { id: header.productId, name: header.productName },
      vendor: { id: header.vendorId, name: header.vendorName },
      affectedProducts: affected,
      daysUntilPreviousExpiry: previous === null ? null : daysUntil(previous.expiresAt, now),
    };
  }

  /** "Yêu cầu bổ sung": `PENDING → NEED_INFO`, note required. */
  async requestInfo(
    id: string,
    note: string,
    actorId: string,
    now: Date = new Date(),
  ): Promise<RenewalDetail> {
    await this.txManager.runAsAdmin('compliance:renewal-need-info', async (tx) => {
      const row = await this.repo.lockForDecision(id, tx);
      if (row?.deletedAt !== null) throw new ProductRenewalNotFoundError(id);
      if (row.status !== 'PENDING') throw new ProductRenewalStateError(id, row.status);
      if (!(await this.repo.markNeedInfo(id, note, now, tx))) {
        throw new ProductRenewalStateError(id, row.status);
      }
      await this.repo.audit(
        {
          actorId,
          vendorId: row.vendorId,
          action: 'PRODUCT_CERTIFICATION_RENEWAL_NEED_INFO',
          resourceType: 'ProductCertification',
          resourceId: id,
          beforeState: { status: row.status },
          afterState: { status: 'NEED_INFO', reviewNote: note },
        },
        tx,
      );
    });
    return this.getRenewal(id, now);
  }

  /** "Từ chối": closes a `PENDING` or `NEED_INFO` renewal, reason required. */
  async reject(
    id: string,
    note: string,
    actorId: string,
    now: Date = new Date(),
  ): Promise<RenewalDetail> {
    await this.txManager.runAsAdmin('compliance:renewal-reject', async (tx) => {
      const row = await this.repo.lockForDecision(id, tx);
      if (row?.deletedAt !== null) throw new ProductRenewalNotFoundError(id);
      if (!isOpenStatus(row.status)) throw new ProductRenewalStateError(id, row.status);
      if (!(await this.repo.markRejected(id, note, actorId, now, tx))) {
        throw new ProductRenewalStateError(id, row.status);
      }
      await this.repo.audit(
        {
          actorId,
          vendorId: row.vendorId,
          action: 'PRODUCT_CERTIFICATION_RENEWAL_REJECTED',
          resourceType: 'ProductCertification',
          resourceId: id,
          beforeState: { status: row.status },
          afterState: { status: 'REVOKED', reviewNote: note },
        },
        tx,
      );
    });
    // The refused row still names what it would have replaced: answer with it.
    return this.getRenewal(id, now);
  }

  /**
   * "Sản phẩm sẽ tự động ẩn" (Figma `504:50744`): every published product
   * whose current certificate has lapsed goes back to `DRAFT`, one audit row
   * each, actor NULL (the system). The catalog cache is retired after the
   * commit, as `VendorSuspensionsService` does.
   */
  async hideProductsWithLapsedCertificates(now: Date = new Date()): Promise<number> {
    const hidden = await this.txManager.runAsAdmin('compliance:hide-lapsed', async (tx) => {
      const candidates = await this.repo.findPublishedWithLapsedCertificate(
        now,
        EXPIRY_SWEEP_BATCH,
        tx,
      );
      let count = 0;
      for (const candidate of candidates) {
        if (!(await this.repo.hideProduct(candidate.productId, now, tx))) continue;
        count += 1;
        await this.repo.audit(
          {
            actorId: null,
            vendorId: candidate.vendorId,
            action: 'PRODUCT_AUTO_HIDDEN_CERTIFICATION_EXPIRED',
            resourceType: 'Product',
            resourceId: candidate.productId,
            beforeState: { status: 'PUBLISHED' },
            afterState: {
              status: 'DRAFT',
              certificationId: candidate.certificationId,
              certificationExpiresAt: candidate.expiresAt.toISOString(),
              source: 'SYSTEM_CRON',
            },
          },
          tx,
        );
      }
      return count;
    });
    if (hidden > 0) await this.cache.invalidateCatalog();
    return hidden;
  }

  private async toView(snapshot: CertificationSnapshot): Promise<CertificationView> {
    return {
      id: snapshot.id,
      status: snapshot.status,
      isCurrent: snapshot.isCurrent,
      certificateNumber: snapshot.certificateNumber,
      starRating: snapshot.starRating,
      issuingAuthority: snapshot.issuingAuthority,
      issuedAt: snapshot.issuedAt.toISOString(),
      expiresAt: snapshot.expiresAt.toISOString(),
      submittedAt: snapshot.createdAt.toISOString(),
      verifiedAt: snapshot.verifiedAt?.toISOString() ?? null,
      reviewNote: snapshot.reviewNote,
      document:
        snapshot.documentFileName === null || snapshot.documentStorageKey === null
          ? null
          : {
              fileName: snapshot.documentFileName,
              url: await this.signDocument(snapshot.documentStorageKey),
            },
    };
  }

  /** A storage outage costs the "Xem" link, not the whole review page. */
  private async signDocument(storageKey: string): Promise<string | null> {
    try {
      return await this.storage.generateSignedDownloadUrl(storageKey, DOCUMENT_URL_TTL_SECONDS);
    } catch (error: unknown) {
      this.logger.warn(`Không ký được link tài liệu chứng nhận: ${String(error)}`);
      return null;
    }
  }
}
