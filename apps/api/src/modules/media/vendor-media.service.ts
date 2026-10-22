import { randomUUID } from 'node:crypto';

import { Inject, Injectable } from '@nestjs/common';

import type { AuthContext } from '@/common/index.js';
import { TransactionManager } from '@/core/database/transaction.manager.js';
import { VENDOR_CERTIFICATION_PREFIX } from '@/integrations/storage/r2-storage.service.js';
import {
  STORAGE_PROVIDER,
  type StorageProvider,
} from '@/integrations/storage/storage.interface.js';

import {
  VENDOR_MEDIA_IMAGE_MIME_TYPES,
  type CreateVendorMediaUploadDto,
  type VendorMediaPurpose,
} from './dto/vendor-media.dto.js';
import {
  InvalidMediaOperationError,
  MediaAssetNotFoundError,
  MediaUploadNotVerifiedError,
} from './errors/media.errors.js';
import { toMediaAssetResponse, type MediaAssetResponse } from './media.mapper.js';
import { MediaRepository, type MediaAssetEntity } from './media.repository.js';
import { type PresignedUploadResponse } from './media.service.js';

const EXTENSION_BY_MIME_TYPE: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'application/pdf': 'pdf',
};

function isImagePurpose(purpose: VendorMediaPurpose): boolean {
  return purpose !== 'CERTIFICATION_DOCUMENT';
}

/**
 * The vendor-facing half of the media module.
 *
 * Two flows, because the two kinds of file carry two levels of risk
 * (DR-0025 Q27):
 *
 * - A logo, a cover or a product photo is decoded, stripped of EXIF and
 *   re-encoded by `finalizeMediaUpload`, then lands `PUBLIC` + `PUBLISHED` in
 *   the shared bucket. It proves nothing, so making a cooperative wait days to
 *   see its own new logo would buy nothing.
 * - A certificate scan lands `PRIVATE` + `PENDING` under
 *   `vendor-certifications/`, which `R2StorageService.bucketFor` routes to the
 *   private bucket. It is the evidence the platform checks before a badge
 *   appears on the storefront, and it is an organisation's legal paper, so it
 *   is never readable without a signed URL.
 *
 * No second signing path: both flows go through `R2StorageService`, the same
 * one `AdminMediaController` and the onboarding wizard already use.
 */
@Injectable()
export class VendorMediaService {
  constructor(
    @Inject(MediaRepository) private readonly repo: MediaRepository,
    @Inject(TransactionManager) private readonly txManager: TransactionManager,
    @Inject(STORAGE_PROVIDER) private readonly storage: StorageProvider,
  ) {}

  async createUpload(
    vendorId: string,
    user: AuthContext,
    dto: CreateVendorMediaUploadDto,
  ): Promise<PresignedUploadResponse> {
    const isImage = isImagePurpose(dto.purpose);

    if (isImage && !VENDOR_MEDIA_IMAGE_MIME_TYPES.some((mime) => mime === dto.mimeType)) {
      throw new InvalidMediaOperationError('Ảnh gian hàng chỉ nhận JPEG, PNG hoặc WebP');
    }

    const extension = EXTENSION_BY_MIME_TYPE[dto.mimeType] ?? 'bin';
    /*
     * Image keys keep the `media/staging/` shape `finalizeMediaUpload` demands;
     * the finalize step then writes the normalized file under `media/public/`.
     * Certificate keys carry their own prefix, which is what sends them to the
     * private bucket in all four storage operations.
     */
    const storageKey = isImage
      ? `media/staging/${randomUUID()}`
      : `${VENDOR_CERTIFICATION_PREFIX}${vendorId}/${randomUUID()}.${extension}`;

    const upload = isImage
      ? await this.storage.createMediaUpload(storageKey, dto.mimeType)
      : await this.storage.generatePresignedUploadUrl({
          path: storageKey,
          mimeType: dto.mimeType,
          maxSizeBytes: dto.fileSizeBytes,
          originalFileName: dto.fileName,
          expiresInSeconds: 900,
        });

    /*
     * Written in `admin` mode: the row carries values a vendor-mode statement
     * is forbidden to set — the shop id comes from the session, not the body
     * (Q26), and the visibility comes from the purpose (Q27).
     */
    const asset = await this.txManager.runAsAdmin(
      `vendor:create-media-upload:${vendorId}`,
      async (tx) => {
        const inserted = await this.repo.insert(
          {
            storageKey,
            originalFileName: dto.fileName,
            mimeType: dto.mimeType,
            sizeBytes: dto.fileSizeBytes,
            visibility: isImage ? 'PUBLIC' : 'PRIVATE',
            status: 'PENDING',
            createdByUserId: user.id,
            vendorId,
          },
          tx,
        );
        await this.repo.audit(user.id, inserted.id, 'VENDOR_MEDIA_UPLOAD_CREATED', tx);
        return inserted;
      },
    );

    return { asset: toMediaAssetResponse(asset), uploadUrl: upload.uploadUrl };
  }

  async confirmUpload(
    id: string,
    vendorId: string,
    user: AuthContext,
  ): Promise<MediaAssetResponse> {
    const asset = await this.readOwnAsset(id, vendorId);

    if (asset.status !== 'PENDING') {
      throw new InvalidMediaOperationError(
        `Không thể xác nhận asset đang ở trạng thái ${asset.status}`,
      );
    }

    if (asset.storageKey.startsWith(VENDOR_CERTIFICATION_PREFIX)) {
      /*
       * A document is not decoded — it may be a PDF — so the only check is
       * that the object the shop was given a URL for actually arrived. It
       * stays `PENDING` until the platform verifies the certification that
       * references it (Q27).
       */
      const exists = await this.storage.checkObjectExists(asset.storageKey);
      if (!exists) {
        throw new MediaUploadNotVerifiedError('Tệp chưa được tải lên thành công');
      }
      return toMediaAssetResponse(asset);
    }

    const verified = await this.storage.finalizeMediaUpload(asset.storageKey, true).catch(() => {
      throw new MediaUploadNotVerifiedError(
        'Không thể kiểm tra ảnh đã upload; hãy thử lại với ảnh JPEG, PNG hoặc WebP hợp lệ (tối đa 10 MiB).',
      );
    });

    const updated = await this.txManager.runAsAdmin(
      `vendor:confirm-media-upload:${vendorId}`,
      async (tx) => {
        const result = await this.repo.updateStatus(id, 'PUBLISHED', verified, tx);
        if (result) await this.repo.audit(user.id, id, 'VENDOR_MEDIA_UPLOAD_CONFIRMED', tx);
        return result;
      },
    );

    if (!updated) throw new MediaAssetNotFoundError(id);

    return toMediaAssetResponse(updated, this.storage.getPublicUrl(updated.storageKey));
  }

  /** Metadata, plus a signed URL when the asset is private. */
  async getAsset(id: string, vendorId: string): Promise<MediaAssetResponse> {
    const asset = await this.readOwnAsset(id, vendorId);

    if (asset.visibility === 'PUBLIC' && asset.status === 'PUBLISHED') {
      return toMediaAssetResponse(asset, this.storage.getPublicUrl(asset.storageKey));
    }

    return {
      ...toMediaAssetResponse(asset),
      signedUrl: await this.storage.generateSignedDownloadUrl(asset.storageKey),
    };
  }

  /**
   * The read runs in `vendor` mode, so `media_assets_access_policy` has already
   * hidden other shops' rows; the ownership test below turns "hidden" into the
   * same 404 the rest of the surface answers with.
   */
  private async readOwnAsset(id: string, vendorId: string): Promise<MediaAssetEntity> {
    const asset = await this.txManager.runInRequestContext((tx) => this.repo.findById(id, tx));
    if (asset?.vendorId !== vendorId) throw new MediaAssetNotFoundError(id);
    return asset;
  }
}
