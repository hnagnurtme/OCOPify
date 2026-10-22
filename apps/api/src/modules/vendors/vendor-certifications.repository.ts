import { Injectable } from '@nestjs/common';
import { and, count, desc, eq, isNull, ne, sql, type SQL } from 'drizzle-orm';

import { type Tx } from '@/core/database/drizzle.module.js';
import { auditLogs } from '@/core/database/schema/audit-logs.js';
import { mediaAssets } from '@/core/database/schema/media-assets.js';
import {
  vendorCertifications,
  type VendorCertificationStatus,
} from '@/core/database/schema/vendor-certifications.js';
import { vendors } from '@/core/database/schema/vendors.js';

import {
  type CreateVendorCertificationDto,
  type QueryAdminVendorCertificationsDto,
  type QueryVendorCertificationsDto,
  type UpdateVendorCertificationDto,
} from './dto/vendor-certification.dto.js';

export type VendorCertificationEntity = typeof vendorCertifications.$inferSelect;
export type MediaAssetEntity = typeof mediaAssets.$inferSelect;

export interface VendorCertificationRow {
  certification: VendorCertificationEntity;
  documentAsset: MediaAssetEntity | null;
  /** Only read on the platform queue, where rows span shops. */
  vendorName: string | null;
}

export interface VendorCertificationPage {
  items: VendorCertificationRow[];
  total: number;
}

@Injectable()
export class VendorCertificationsRepository {
  private selection() {
    return {
      certification: vendorCertifications,
      documentAsset: mediaAssets,
      vendorName: vendors.name,
    };
  }

  private async page(
    where: SQL | undefined,
    dto: { page: number; limit: number },
    tx: Tx,
  ): Promise<VendorCertificationPage> {
    const [items, [totalRow]] = await Promise.all([
      tx
        .select(this.selection())
        .from(vendorCertifications)
        .leftJoin(mediaAssets, eq(mediaAssets.id, vendorCertifications.documentAssetId))
        .leftJoin(vendors, eq(vendors.id, vendorCertifications.vendorId))
        .where(where)
        .orderBy(desc(vendorCertifications.createdAt), desc(vendorCertifications.id))
        .limit(dto.limit)
        .offset((dto.page - 1) * dto.limit),
      tx.select({ value: count() }).from(vendorCertifications).where(where),
    ]);

    return { items, total: totalRow?.value ?? 0 };
  }

  async findAllForVendor(
    vendorId: string,
    dto: QueryVendorCertificationsDto,
    tx: Tx,
  ): Promise<VendorCertificationPage> {
    const filters: SQL[] = [
      eq(vendorCertifications.vendorId, vendorId),
      isNull(vendorCertifications.deletedAt),
    ];
    if (dto.status !== undefined) filters.push(eq(vendorCertifications.status, dto.status));
    if (dto.type !== undefined) filters.push(eq(vendorCertifications.certificationType, dto.type));

    return this.page(and(...filters), dto, tx);
  }

  /** The platform's review queue: every shop, defaulting to what is waiting. */
  async findAllForAdmin(
    dto: QueryAdminVendorCertificationsDto,
    tx: Tx,
  ): Promise<VendorCertificationPage> {
    const filters: SQL[] = [isNull(vendorCertifications.deletedAt)];
    filters.push(
      dto.status === undefined
        ? eq(vendorCertifications.status, 'PENDING')
        : eq(vendorCertifications.status, dto.status),
    );
    if (dto.type !== undefined) filters.push(eq(vendorCertifications.certificationType, dto.type));
    if (dto.vendorId !== undefined) filters.push(eq(vendorCertifications.vendorId, dto.vendorId));

    return this.page(and(...filters), dto, tx);
  }

  async findById(id: string, tx: Tx): Promise<VendorCertificationRow | null> {
    const [row] = await tx
      .select(this.selection())
      .from(vendorCertifications)
      .leftJoin(mediaAssets, eq(mediaAssets.id, vendorCertifications.documentAssetId))
      .leftJoin(vendors, eq(vendors.id, vendorCertifications.vendorId))
      .where(and(eq(vendorCertifications.id, id), isNull(vendorCertifications.deletedAt)))
      .limit(1);

    return row ?? null;
  }

  async lockById(id: string, tx: Tx): Promise<VendorCertificationEntity | null> {
    const [row] = await tx
      .select()
      .from(vendorCertifications)
      .where(and(eq(vendorCertifications.id, id), isNull(vendorCertifications.deletedAt)))
      .for('update');

    return row ?? null;
  }

  async findOwnAsset(assetId: string, tx: Tx): Promise<MediaAssetEntity | null> {
    const [row] = await tx
      .select()
      .from(mediaAssets)
      .where(and(eq(mediaAssets.id, assetId), isNull(mediaAssets.deletedAt)))
      .limit(1);

    return row ?? null;
  }

  async insert(
    vendorId: string,
    dto: CreateVendorCertificationDto,
    tx: Tx,
  ): Promise<VendorCertificationEntity> {
    const [inserted] = await tx
      .insert(vendorCertifications)
      .values({
        vendorId,
        certificationType: dto.certificationType,
        certificateNumber: dto.certificateNumber,
        issuingAuthority: dto.issuingAuthority,
        issuedAt: new Date(dto.issuedAt),
        expiresAt: new Date(dto.expiresAt),
        documentAssetId: dto.documentAssetId,
        status: 'DRAFT',
        isCurrent: false,
      })
      .returning();

    if (!inserted) throw new Error('Không thể tạo hồ sơ chứng nhận của gian hàng');
    return inserted;
  }

  async update(
    id: string,
    dto: UpdateVendorCertificationDto,
    tx: Tx,
  ): Promise<VendorCertificationEntity | null> {
    const [updated] = await tx
      .update(vendorCertifications)
      .set({
        ...(dto.certificationType === undefined
          ? {}
          : { certificationType: dto.certificationType }),
        ...(dto.certificateNumber === undefined
          ? {}
          : { certificateNumber: dto.certificateNumber }),
        ...(dto.issuingAuthority === undefined ? {} : { issuingAuthority: dto.issuingAuthority }),
        ...(dto.issuedAt === undefined ? {} : { issuedAt: new Date(dto.issuedAt) }),
        ...(dto.expiresAt === undefined ? {} : { expiresAt: new Date(dto.expiresAt) }),
        ...(dto.documentAssetId === undefined ? {} : { documentAssetId: dto.documentAssetId }),
        updatedAt: new Date(),
      })
      .where(and(eq(vendorCertifications.id, id), isNull(vendorCertifications.deletedAt)))
      .returning();

    return updated ?? null;
  }

  /** The one transition the shop owns: `DRAFT → PENDING`. */
  async submit(id: string, tx: Tx): Promise<VendorCertificationEntity | null> {
    const now = new Date();
    const [updated] = await tx
      .update(vendorCertifications)
      .set({ status: 'PENDING', rejectionReason: null, updatedAt: now })
      .where(
        and(
          eq(vendorCertifications.id, id),
          eq(vendorCertifications.status, 'DRAFT'),
          isNull(vendorCertifications.deletedAt),
        ),
      )
      .returning();

    return updated ?? null;
  }

  /**
   * Demotes every other in-force certificate of the same kind.
   *
   * Runs before the promotion, inside the caller's transaction:
   * `uq_vendor_certifications_current` is a unique index, so two rows carrying
   * `is_current = true` for one `(vendor_id, certification_type)` is a
   * violation at the moment the second one is written, not at commit.
   */
  async demoteCurrent(
    vendorId: string,
    certificationType: VendorCertificationEntity['certificationType'],
    exceptId: string,
    tx: Tx,
  ): Promise<void> {
    await tx
      .update(vendorCertifications)
      .set({ isCurrent: false, updatedAt: new Date() })
      .where(
        and(
          eq(vendorCertifications.vendorId, vendorId),
          eq(vendorCertifications.certificationType, certificationType),
          eq(vendorCertifications.isCurrent, true),
          ne(vendorCertifications.id, exceptId),
          isNull(vendorCertifications.deletedAt),
        ),
      );
  }

  async setVerification(
    id: string,
    verifiedByUserId: string,
    tx: Tx,
  ): Promise<VendorCertificationEntity | null> {
    const now = new Date();
    const [updated] = await tx
      .update(vendorCertifications)
      .set({
        status: 'VERIFIED',
        isCurrent: true,
        verifiedByUserId,
        verifiedAt: now,
        rejectionReason: null,
        updatedAt: now,
      })
      .where(and(eq(vendorCertifications.id, id), isNull(vendorCertifications.deletedAt)))
      .returning();

    return updated ?? null;
  }

  async setRefusal(
    id: string,
    status: Extract<VendorCertificationStatus, 'REJECTED' | 'REVOKED'>,
    reason: string | null,
    tx: Tx,
  ): Promise<VendorCertificationEntity | null> {
    const now = new Date();
    const [updated] = await tx
      .update(vendorCertifications)
      .set({
        status,
        isCurrent: false,
        rejectionReason: reason,
        updatedAt: now,
      })
      .where(and(eq(vendorCertifications.id, id), isNull(vendorCertifications.deletedAt)))
      .returning();

    return updated ?? null;
  }

  async softDelete(id: string, tx: Tx): Promise<VendorCertificationEntity | null> {
    const now = new Date();
    const [deleted] = await tx
      .update(vendorCertifications)
      .set({ deletedAt: now, updatedAt: now })
      .where(and(eq(vendorCertifications.id, id), isNull(vendorCertifications.deletedAt)))
      .returning();

    return deleted ?? null;
  }

  async countExpiringSoon(vendorId: string, withinMs: number, tx: Tx): Promise<number> {
    const [row] = await tx
      .select({ value: count() })
      .from(vendorCertifications)
      .where(
        and(
          eq(vendorCertifications.vendorId, vendorId),
          eq(vendorCertifications.status, 'VERIFIED'),
          eq(vendorCertifications.isCurrent, true),
          isNull(vendorCertifications.deletedAt),
          sql`${vendorCertifications.expiresAt} > now()`,
          sql`${vendorCertifications.expiresAt} <= now() + ${`${String(Math.round(withinMs / 1000))} seconds`}::interval`,
        ),
      );

    return row?.value ?? 0;
  }

  async audit(
    actorId: string,
    vendorId: string | null,
    certificationId: string,
    action: string,
    tx: Tx,
  ): Promise<void> {
    await tx.insert(auditLogs).values({
      actorId,
      vendorId,
      resourceType: 'VendorCertification',
      resourceId: certificationId,
      action,
    });
  }
}
