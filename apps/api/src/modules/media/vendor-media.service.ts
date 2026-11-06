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

/**
 * `media_assets` has no purpose column, so the purpose of a staged image rides
 * in its key: a product photo is staged under `media/staging/products/`, which
 * still satisfies `finalizeMediaUpload`'s `media/staging/` check. That prefix is
 * the only thing `confirmUpload` needs to leave the photo `PENDING` for review
 * instead of publishing it (DR-0055 §2). Logos and covers keep the plain prefix.
 */
const STAGING_PREFIX = 'media/staging/';
const PRODUCT_STAGING_PREFIX = `${STAGING_PREFIX}products/`;

function purposeStagingPrefix(purpose: VendorMediaPurpose): string {
  return purpose === 'PRODUCT_IMAGE' ? PRODUCT_STAGING_PREFIX : STAGING_PREFIX;
}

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
 *   re-encoded by `finalizeMediaUpload`. A logo or a cover then lands `PUBLIC` +
 *   `PUBLISHED` in the shared bucket: it proves nothing, so making a
 *   cooperative wait days to see its own new logo would buy nothing. A product
 *   photo lands `PUBLIC` + `PENDING` and waits for the platform (DR-0055 §2,
 *   which replaces DR-0025 Q27 for this one purpose).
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
      ? `${purposeStagingPrefix(dto.purpose)}${randomUUID()}`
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

    /*
     * Already normalized: `finalizeMediaUpload` moved the key off
     * `media/staging/` and set the dimensions, so the staging prefix that said
     * "product photo" is gone. A second confirmation of a photo waiting for
     * review is a repeat, not a new upload; answer it with what is stored.
     */
    if (asset.width !== null) {
      return toMediaAssetResponse(asset, this.storage.getPublicUrl(asset.storageKey));
    }

    const isProductImage = asset.storageKey.startsWith(PRODUCT_STAGING_PREFIX);
    const verified = await this.storage.finalizeMediaUpload(asset.storageKey, true).catch(() => {
      throw new MediaUploadNotVerifiedError(
        'Không thể kiểm tra ảnh đã upload; hãy thử lại với ảnh JPEG, PNG hoặc WebP hợp lệ (tối đa 10 MiB).',
      );
    });

    const updated = await this.txManager.runAsAdmin(
      `vendor:confirm-media-upload:${vendorId}`,
      async (tx) => {
        /*
         * A product photo waits for the platform; a logo or a cover goes live.
         * Only photos confirmed after this change take the new path — one
         * uploaded under the old key shape has no `products/` segment and
         * publishes as before, and an already `PUBLISHED` asset is never
         * touched (plan/12 risk table).
         */
        const result = await this.repo.updateStatus(
          id,
          isProductImage ? 'PENDING' : 'PUBLISHED',
          verified,
          tx,
        );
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

    // A normalized photo waiting for review already sits in the public bucket.
    const isLive =
      asset.visibility === 'PUBLIC' &&
      (asset.status === 'PUBLISHED' || (asset.status === 'PENDING' && asset.width !== null));
    if (isLive) {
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
