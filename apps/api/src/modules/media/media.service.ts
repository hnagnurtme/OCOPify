import { randomUUID } from 'node:crypto';

import { Inject, Injectable } from '@nestjs/common';

import type { Tx } from '@/core/database/drizzle.module.js';
import { TransactionManager } from '@/core/database/transaction.manager.js';
import {
  STORAGE_PROVIDER,
  type StorageProvider,
} from '@/integrations/storage/storage.interface.js';

import {
  ConfirmMediaUploadSchema,
  type ConfirmMediaUploadDto,
} from './dto/confirm-media-upload.dto.js';
import { type CreateMediaUploadDto } from './dto/create-media-upload.dto.js';
import {
  InvalidMediaOperationError,
  MediaAssetNotFoundError,
  MediaUploadNotVerifiedError,
} from './errors/media.errors.js';
import { toMediaAssetResponse, type MediaAssetResponse } from './media.mapper.js';
import { MediaRepository, type MediaAssetEntity } from './media.repository.js';

export interface PresignedUploadResponse {
  asset: MediaAssetResponse;
  uploadUrl: string;
}

@Injectable()
export class MediaService {
  constructor(
    @Inject(MediaRepository) private readonly repo: MediaRepository,
    @Inject(TransactionManager) private readonly txManager: TransactionManager,
    @Inject(STORAGE_PROVIDER) private readonly storage: StorageProvider,
  ) {}

  /** Cross-module validation shares the caller transaction; locks prevent concurrent archival. */
  async requirePublicImages(ids: string[], tx: Tx): Promise<void> {
    for (const id of [...new Set(ids)].sort()) {
      const asset = await this.repo.lock(id, tx, 'share');
      if (asset?.visibility !== 'PUBLIC' || asset.status !== 'PUBLISHED') {
        throw new InvalidMediaOperationError('Ảnh phải có visibility PUBLIC và status PUBLISHED');
      }
    }
  }

  /** Tìm media asset theo ID dùng chung giữa các module trong transaction hiện tại */
  async findAssetById(id: string, tx: Tx): Promise<MediaAssetEntity | null> {
    return this.repo.findById(id, tx);
  }

  /** Khởi tạo yêu cầu upload và sinh presigned URL R2 */
  async createUpload(userId: string, dto: CreateMediaUploadDto): Promise<PresignedUploadResponse> {
    const storageKey = `media/staging/${randomUUID()}`;
    const storageResult = await this.storage.createMediaUpload(storageKey, dto.mimeType);

    // 2. Lưu trạng thái PENDING vào database
    const asset = await this.txManager.runAsAdmin(userId, async (tx) => {
      const inserted = await this.repo.insert(
        {
          storageKey,
          originalFileName: dto.fileName,
          mimeType: dto.mimeType,
          sizeBytes: dto.fileSizeBytes,

          visibility: dto.visibility,
          status: 'PENDING',
          createdByUserId: userId,
        },
        tx,
      );
      await this.repo.audit(userId, inserted.id, 'MEDIA_UPLOAD_CREATED', tx);
      return inserted;
    });

    return {
      asset: toMediaAssetResponse(asset),
      uploadUrl: storageResult.uploadUrl,
    };
  }

  /** Xác nhận client đã upload file thành công lên R2 */
  async confirmUpload(
    id: string,
    userId: string,
    dto: ConfirmMediaUploadDto,
  ): Promise<MediaAssetResponse> {
    ConfirmMediaUploadSchema.parse(dto); // Metadata still comes exclusively from decoded bytes.
    // 1. Tìm asset trong DB
    const asset = await this.txManager.runAsAdmin(userId, async (tx) => {
      return this.repo.findById(id, tx);
    });

    if (!asset) {
      throw new MediaAssetNotFoundError(id);
    }

    if (asset.status !== 'PENDING') {
      throw new InvalidMediaOperationError(
        `Không thể xác nhận asset đang ở trạng thái ${asset.status}`,
      );
    }

    const verified = await this.storage
      .finalizeMediaUpload(asset.storageKey, asset.visibility === 'PUBLIC')
      .catch(() => {
        throw new MediaUploadNotVerifiedError(
          'Không thể kiểm tra ảnh đã upload; hãy thử lại với ảnh JPEG, PNG hoặc WebP hợp lệ (tối đa 10 MiB).',
        );
      });
    const updated = await this.txManager.runAsAdmin(userId, async (tx) => {
      const result = await this.repo.updateStatus(
        id,
        asset.visibility === 'PUBLIC' ? 'PUBLISHED' : 'VERIFIED',
        verified,
        tx,
      );
      if (result) await this.repo.audit(userId, id, 'MEDIA_UPLOAD_CONFIRMED', tx);
      return result;
    });

    if (!updated) {
      throw new MediaAssetNotFoundError(id);
    }

    const publicUrl =
      updated.visibility === 'PUBLIC' ? this.storage.getPublicUrl(updated.storageKey) : undefined;

    return toMediaAssetResponse(updated, publicUrl);
  }

  /** Lấy thông tin chi tiết của một media asset */
  async getById(id: string, userId: string): Promise<MediaAssetResponse> {
    const asset = await this.txManager.runAsAdmin(userId, async (tx) => {
      return this.repo.findById(id, tx);
    });

    if (!asset) {
      throw new MediaAssetNotFoundError(id);
    }

    const publicUrl =
      asset.visibility === 'PUBLIC' && asset.status === 'PUBLISHED'
        ? this.storage.getPublicUrl(asset.storageKey)
        : undefined;

    return toMediaAssetResponse(asset, publicUrl);
  }

  /** Đánh dấu xóa mềm asset */
  async deleteById(id: string, userId: string): Promise<void> {
    await this.txManager.runAsAdmin(userId, async (tx) => {
      const asset = await this.repo.lock(id, tx, 'update');
      if (!asset) {
        throw new MediaAssetNotFoundError(id);
      }
      if (await this.repo.hasReferences(id, tx))
        throw new InvalidMediaOperationError(
          'Asset đang được tham chiếu; gỡ liên kết trước khi lưu trữ',
        );
      await this.repo.softDelete(id, tx);
      await this.repo.audit(userId, id, 'MEDIA_ARCHIVED', tx);
    });
  }
}
