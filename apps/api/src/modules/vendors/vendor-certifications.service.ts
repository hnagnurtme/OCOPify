import { Inject, Injectable } from '@nestjs/common';

import type { PaginationMeta } from '@repo/shared-types';

import type { AuthContext } from '@/common/index.js';
import type { Tx } from '@/core/database/drizzle.module.js';
import { TransactionManager } from '@/core/database/transaction.manager.js';
import { VENDOR_CERTIFICATION_PREFIX } from '@/integrations/storage/r2-storage.service.js';
import {
  STORAGE_PROVIDER,
  type StorageProvider,
} from '@/integrations/storage/storage.interface.js';

import {
  type CreateVendorCertificationDto,
  type QueryAdminVendorCertificationsDto,
  type QueryVendorCertificationsDto,
  type UpdateVendorCertificationDto,
} from './dto/vendor-certification.dto.js';
import {
  VendorCertificationNotFoundError,
  VendorCertificationStateError,
  VendorMediaAssetInvalidError,
} from './errors/vendor-ops.errors.js';
import { toVendorCertification, type VendorCertification } from './vendor-certifications.mapper.js';
import {
  VendorCertificationsRepository,
  type VendorCertificationRow,
} from './vendor-certifications.repository.js';
import { CERTIFICATION_EXPIRY_WARNING_MS } from './vendor-ops.constants.js';
import { requireVendorId } from './vendor-ops.context.js';

export interface VendorCertificationListMeta extends PaginationMeta {
  expiringSoonCount?: number;
}

export interface VendorCertificationListResult {
  items: VendorCertification[];
  meta: VendorCertificationListMeta;
}

/**
 * "Hồ sơ sao & ATTP" — the papers of the production site.
 *
 * Three rules live here and nowhere else:
 *
 * 1. A shop edits a record only while it is a draft or has come back rejected.
 *    Once submitted, it is in front of a reviewer.
 * 2. Approving a renewal demotes the previous paper of the same kind *inside
 *    one transaction*; `uq_vendor_certifications_current` rejects any moment
 *    where both are in force.
 * 3. The document is read through a signed URL every time. It is a legal
 *    paper of an organisation and lives in the private bucket (DR-0023).
 */
@Injectable()
export class VendorCertificationsService {
  constructor(
    @Inject(VendorCertificationsRepository)
    private readonly repo: VendorCertificationsRepository,
    @Inject(TransactionManager) private readonly txManager: TransactionManager,
    @Inject(STORAGE_PROVIDER) private readonly storage: StorageProvider,
  ) {}

  async listOwn(
    dto: QueryVendorCertificationsDto,
    user: AuthContext,
  ): Promise<VendorCertificationListResult> {
    const vendorId = requireVendorId(user);

    return this.txManager.runInRequestContext(async (tx) => {
      const { items, total } = await this.repo.findAllForVendor(vendorId, dto, tx);
      const expiringSoonCount = await this.repo.countExpiringSoon(
        vendorId,
        CERTIFICATION_EXPIRY_WARNING_MS,
        tx,
      );

      return {
        items: await this.decorate(items),
        meta: {
          page: dto.page,
          limit: dto.limit,
          total,
          totalPages: total === 0 ? 0 : Math.ceil(total / dto.limit),
          expiringSoonCount,
        },
      };
    });
  }

  async getOwn(id: string, user: AuthContext): Promise<VendorCertification> {
    const vendorId = requireVendorId(user);

    return this.txManager.runInRequestContext(async (tx) => {
      const row = await this.repo.findById(id, tx);
      if (row?.certification.vendorId !== vendorId) {
        throw new VendorCertificationNotFoundError(id);
      }
      return this.decorateOne(row);
    });
  }

  async createOwn(
    dto: CreateVendorCertificationDto,
    user: AuthContext,
  ): Promise<VendorCertification> {
    const vendorId = requireVendorId(user);

    return this.txManager.runInRequestContext(async (tx) => {
      await this.assertDocumentAsset(dto.documentAssetId, vendorId, tx);

      const created = await this.repo.insert(vendorId, dto, tx);
      await this.repo.audit(user.id, vendorId, created.id, 'VENDOR_CERTIFICATION_CREATED', tx);

      return this.readOwnAfterWrite(created.id, vendorId, tx);
    });
  }

  async updateOwn(
    id: string,
    dto: UpdateVendorCertificationDto,
    user: AuthContext,
  ): Promise<VendorCertification> {
    const vendorId = requireVendorId(user);

    return this.txManager.runInRequestContext(async (tx) => {
      const current = await this.repo.lockById(id, tx);
      if (current?.vendorId !== vendorId) {
        throw new VendorCertificationNotFoundError(id);
      }
      if (current.status !== 'DRAFT' && current.status !== 'REJECTED') {
        throw new VendorCertificationStateError(
          current.status,
          'Chỉ sửa được hồ sơ ở trạng thái bản nháp hoặc bị trả lại',
        );
      }
      if (dto.documentAssetId !== undefined) {
        await this.assertDocumentAsset(dto.documentAssetId, vendorId, tx);
      }

      const issuedAt = dto.issuedAt === undefined ? current.issuedAt : new Date(dto.issuedAt);
      const expiresAt = dto.expiresAt === undefined ? current.expiresAt : new Date(dto.expiresAt);
      if (expiresAt.getTime() <= issuedAt.getTime()) {
        throw new VendorCertificationStateError(current.status, 'Hạn sử dụng phải sau ngày cấp');
      }

      const updated = await this.repo.update(id, dto, tx);
      if (!updated) throw new VendorCertificationNotFoundError(id);

      await this.repo.audit(user.id, vendorId, id, 'VENDOR_CERTIFICATION_UPDATED', tx);
      return this.readOwnAfterWrite(id, vendorId, tx);
    });
  }

  /** "Nộp hồ sơ gia hạn": `DRAFT → PENDING`, the one transition a shop owns. */
  async submitOwn(id: string, user: AuthContext): Promise<VendorCertification> {
    const vendorId = requireVendorId(user);

    return this.txManager.runInRequestContext(async (tx) => {
      const current = await this.repo.lockById(id, tx);
      if (current?.vendorId !== vendorId) {
        throw new VendorCertificationNotFoundError(id);
      }
      if (current.status !== 'DRAFT') {
        throw new VendorCertificationStateError(
          current.status,
          'Chỉ hồ sơ ở trạng thái bản nháp mới nộp được',
        );
      }

      const submitted = await this.repo.submit(id, tx);
      if (!submitted) throw new VendorCertificationNotFoundError(id);

      await this.repo.audit(user.id, vendorId, id, 'VENDOR_CERTIFICATION_SUBMITTED', tx);
      return this.readOwnAfterWrite(id, vendorId, tx);
    });
  }

  async deleteOwn(id: string, user: AuthContext): Promise<void> {
    const vendorId = requireVendorId(user);

    await this.txManager.runInRequestContext(async (tx) => {
      const current = await this.repo.lockById(id, tx);
      if (current?.vendorId !== vendorId) {
        throw new VendorCertificationNotFoundError(id);
      }
      if (current.status !== 'DRAFT') {
        throw new VendorCertificationStateError(
          current.status,
          'Chỉ xóa được hồ sơ ở trạng thái bản nháp',
        );
      }

      await this.repo.softDelete(id, tx);
      await this.repo.audit(user.id, vendorId, id, 'VENDOR_CERTIFICATION_ARCHIVED', tx);
    });
  }

  /* ── Platform surface ────────────────────────────────────────────────── */

  async listForAdmin(
    dto: QueryAdminVendorCertificationsDto,
  ): Promise<VendorCertificationListResult> {
    return this.txManager.runAsAdmin('admin:list-vendor-certifications', async (tx) => {
      const { items, total } = await this.repo.findAllForAdmin(dto, tx);

      return {
        items: await this.decorate(items),
        meta: {
          page: dto.page,
          limit: dto.limit,
          total,
          totalPages: total === 0 ? 0 : Math.ceil(total / dto.limit),
        },
      };
    });
  }

  /**
   * Approve. One transaction: demote whatever is in force for this
   * `(vendor, type)`, then promote this one. Two statements apart would mean a
   * window where neither — or both — is current.
   */
  async verifyForAdmin(id: string, user: AuthContext): Promise<VendorCertification> {
    return this.txManager.runAsAdmin(`admin:verify-vendor-certification:${id}`, async (tx) => {
      const current = await this.repo.lockById(id, tx);
      if (current === null) throw new VendorCertificationNotFoundError(id);
      if (current.status !== 'PENDING') {
        throw new VendorCertificationStateError(
          current.status,
          'Chỉ duyệt được hồ sơ đang chờ thẩm định',
        );
      }

      await this.repo.demoteCurrent(current.vendorId, current.certificationType, id, tx);
      const verified = await this.repo.setVerification(id, user.id, tx);
      if (!verified) throw new VendorCertificationNotFoundError(id);

      await this.repo.audit(
        user.id,
        current.vendorId,
        id,
        'ADMIN_VENDOR_CERTIFICATION_VERIFIED',
        tx,
      );
      return this.readAfterAdminWrite(id, tx);
    });
  }

  /**
   * Refuse. The same endpoint covers both refusals because they are the same
   * act at two moments: a paper still waiting becomes `REJECTED` and goes back
   * to the shop to fix, one already in force becomes `REVOKED` and leaves the
   * storefront at once. Both carry the reason, which is what keeps "hồ sơ bị
   * trả" from being a dead end for the cooperative (plan/07 §3.2).
   */
  async revokeForAdmin(
    id: string,
    reason: string | null,
    user: AuthContext,
  ): Promise<VendorCertification> {
    return this.txManager.runAsAdmin(`admin:revoke-vendor-certification:${id}`, async (tx) => {
      const current = await this.repo.lockById(id, tx);
      if (current === null) throw new VendorCertificationNotFoundError(id);
      if (current.status !== 'PENDING' && current.status !== 'VERIFIED') {
        throw new VendorCertificationStateError(
          current.status,
          'Chỉ hồ sơ đang chờ hoặc đã duyệt mới trả lại hay thu hồi được',
        );
      }

      const nextStatus = current.status === 'PENDING' ? 'REJECTED' : 'REVOKED';
      const updated = await this.repo.setRefusal(id, nextStatus, reason, tx);
      if (!updated) throw new VendorCertificationNotFoundError(id);

      await this.repo.audit(
        user.id,
        current.vendorId,
        id,
        nextStatus === 'REJECTED'
          ? 'ADMIN_VENDOR_CERTIFICATION_REJECTED'
          : 'ADMIN_VENDOR_CERTIFICATION_REVOKED',
        tx,
      );
      return this.readAfterAdminWrite(id, tx);
    });
  }

  /* ── Helpers ─────────────────────────────────────────────────────────── */

  private async readOwnAfterWrite(
    id: string,
    vendorId: string,
    tx: Tx,
  ): Promise<VendorCertification> {
    const row = await this.repo.findById(id, tx);
    if (row?.certification.vendorId !== vendorId) {
      throw new VendorCertificationNotFoundError(id);
    }
    return this.decorateOne(row);
  }

  private async readAfterAdminWrite(id: string, tx: Tx): Promise<VendorCertification> {
    const row = await this.repo.findById(id, tx);
    if (row === null) throw new VendorCertificationNotFoundError(id);
    return this.decorateOne(row);
  }

  private async decorate(rows: VendorCertificationRow[]): Promise<VendorCertification[]> {
    const now = new Date();
    return Promise.all(rows.map(async (row) => this.decorateOne(row, now)));
  }

  private async decorateOne(
    row: VendorCertificationRow,
    now: Date = new Date(),
  ): Promise<VendorCertification> {
    const key = row.documentAsset?.storageKey;
    const documentUrl =
      key === undefined ? null : await this.storage.generateSignedDownloadUrl(key);

    return toVendorCertification(row, documentUrl, now);
  }

  /**
   * The scan a shop points at must be its own and must have been uploaded as a
   * certification document — the same ownership-plus-purpose check DR-0023
   * demanded for the onboarding wizard. The purpose is read off the key
   * prefix and the visibility, which the server set from `purpose` at upload
   * time (DR-0025 Q27).
   */
  private async assertDocumentAsset(assetId: string, vendorId: string, tx: Tx): Promise<void> {
    const asset = await this.repo.findOwnAsset(assetId, tx);
    if (asset?.vendorId !== vendorId) {
      throw new VendorMediaAssetInvalidError('Không tìm thấy tài liệu trong kho của gian hàng');
    }
    if (
      asset.visibility !== 'PRIVATE' ||
      !asset.storageKey.startsWith(VENDOR_CERTIFICATION_PREFIX)
    ) {
      throw new VendorMediaAssetInvalidError(
        'Tài liệu chứng nhận phải được tải lên với mục đích CERTIFICATION_DOCUMENT',
      );
    }
  }
}
