import { Inject, Injectable } from '@nestjs/common';

import type { AuthContext } from '@/common/index.js';
import type { Tx } from '@/core/database/drizzle.module.js';
import { TransactionManager } from '@/core/database/transaction.manager.js';
import {
  STORAGE_PROVIDER,
  type StorageProvider,
} from '@/integrations/storage/storage.interface.js';

import { type UpdateVendorSelfProfileDto } from './dto/vendor-profile.dto.js';
import { VendorMediaAssetInvalidError } from './errors/vendor-ops.errors.js';
import { VendorNotFoundError } from './errors/vendor.errors.js';
import { requireVendorId } from './vendor-ops.context.js';
import { toVendorSelfProfile, type VendorSelfProfile } from './vendor-profile.mapper.js';
import { VendorProfileRepository } from './vendor-profile.repository.js';

/**
 * "Thông tin cửa hàng" — the half of the shop record its own chairperson owns.
 *
 * The platform's half stays on `AdminVendorsController`: operational status,
 * the active switch, the editorial feature flag and the legal fields are all
 * refused here by `UpdateVendorSelfProfileSchema` not naming them
 * (plan/06 §4.3).
 */
@Injectable()
export class VendorProfileService {
  constructor(
    @Inject(VendorProfileRepository) private readonly repo: VendorProfileRepository,
    @Inject(TransactionManager) private readonly txManager: TransactionManager,
    @Inject(STORAGE_PROVIDER) private readonly storage: StorageProvider,
  ) {}

  async getOwnProfile(user: AuthContext): Promise<VendorSelfProfile> {
    const vendorId = requireVendorId(user);

    return this.txManager.runInRequestContext(async (tx) => this.readProfile(vendorId, tx));
  }

  async updateOwnProfile(
    dto: UpdateVendorSelfProfileDto,
    user: AuthContext,
  ): Promise<VendorSelfProfile> {
    const vendorId = requireVendorId(user);

    return this.txManager.runInRequestContext(async (tx) => {
      await this.assertBrandingAsset(dto.logoAssetId, vendorId, 'logo', tx);
      await this.assertBrandingAsset(dto.coverAssetId, vendorId, 'ảnh bìa', tx);

      const updated = await this.repo.updateOwnProfile(vendorId, dto, tx);
      if (!updated) throw new VendorNotFoundError(vendorId);

      /*
       * Logo and cover go live without the platform reviewing them, so the
       * trade DR-0025 Q27 names is a trail: every branding change writes an
       * audit row, and the platform can still strip an image with the
       * `PATCH admin/vendors/:id/profile` it already has.
       */
      const action =
        dto.logoAssetId === undefined && dto.coverAssetId === undefined
          ? 'VENDOR_PROFILE_UPDATED'
          : 'VENDOR_BRANDING_UPDATED';
      await this.repo.audit(user.id, vendorId, action, tx);

      return this.readProfile(vendorId, tx);
    });
  }

  private async readProfile(vendorId: string, tx: Tx): Promise<VendorSelfProfile> {
    const row = await this.repo.findOwnProfile(vendorId, tx);
    if (!row) throw new VendorNotFoundError(vendorId);

    return toVendorSelfProfile(
      row,
      row.logoAsset ? this.storage.getPublicUrl(row.logoAsset.storageKey) : undefined,
      row.coverAsset ? this.storage.getPublicUrl(row.coverAsset.storageKey) : undefined,
    );
  }

  /**
   * An asset may be linked as branding only when it belongs to this shop and
   * was uploaded as branding — the same check DR-0023 asked for on the
   * onboarding wizard's `documentFileId`. Without it, a shop could point its
   * logo at a certificate scan, or at an id it guessed.
   *
   * "Uploaded as branding" is read off the asset itself rather than a
   * `purpose` column: the server decided visibility from the purpose at upload
   * time, so a `PUBLIC`, `PUBLISHED` image owned by this shop is exactly the
   * set `STORE_LOGO` and `STORE_COVER` produce (DR-0025 Q27).
   */
  private async assertBrandingAsset(
    assetId: string | null | undefined,
    vendorId: string,
    label: string,
    tx: Tx,
  ): Promise<void> {
    if (assetId === undefined || assetId === null) return;

    const asset = await this.repo.findOwnAsset(assetId, tx);
    if (asset?.vendorId !== vendorId) {
      throw new VendorMediaAssetInvalidError(`Không tìm thấy ${label} trong kho ảnh của gian hàng`);
    }
    if (asset.visibility !== 'PUBLIC' || asset.status !== 'PUBLISHED') {
      throw new VendorMediaAssetInvalidError(
        `Tệp dùng làm ${label} phải là ảnh đã tải lên xong của gian hàng`,
      );
    }
    if (!asset.mimeType.startsWith('image/')) {
      throw new VendorMediaAssetInvalidError(`Tệp dùng làm ${label} phải là ảnh`);
    }
  }
}
