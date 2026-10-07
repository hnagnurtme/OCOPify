import { randomUUID } from 'node:crypto';

import { Inject, Injectable } from '@nestjs/common';

import { TransactionManager } from '@/core/database/transaction.manager.js';
import {
  STORAGE_PROVIDER,
  type StorageProvider,
} from '@/integrations/storage/storage.interface.js';

import { type ConfirmMediaUploadDto } from './dto/confirm-media-upload.dto.js';
import { type CreateMediaUploadDto } from './dto/create-media-upload.dto.js';
import {
  InvalidMediaOperationError,
  MediaAssetNotFoundError,
  MediaUploadNotVerifiedError,
} from './errors/media.errors.js';
import { toMediaAssetResponse, type MediaAssetResponse } from './media.mapper.js';
import { MediaRepository } from './media.repository.js';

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

  /** Khởi tạo yêu cầu upload và sinh presigned URL R2 */
  async createUpload(userId: string, dto: CreateMediaUploadDto): Promise<PresignedUploadResponse> {
    const extensionByMime: Record<string, string> = {
      'image/jpeg': 'jpg',
      'image/png': 'png',
      'image/webp': 'webp',
    };
    const ext = extensionByMime[dto.mimeType] ?? 'bin';
    const folder = dto.visibility === 'PUBLIC' ? 'public' : 'private';
    const storageKey = `media/${folder}/${randomUUID()}.${ext}`;

    // 1. Sinh presigned upload URL từ Cloudflare R2 (15 phút)
    const storageResult = await this.storage.generatePresignedUploadUrl({
      path: storageKey,
      mimeType: dto.mimeType,
      maxSizeBytes: dto.fileSizeBytes,
      isPublic: dto.visibility === 'PUBLIC',
      expiresInSeconds: 900,
    });

    // 2. Lưu trạng thái PENDING vào database
    const asset = await this.txManager.runAsAdmin(userId, async (tx) => {
      return this.repo.insert(
        {
          storageKey,
          originalFileName: dto.fileName,
          mimeType: dto.mimeType,
          sizeBytes: dto.fileSizeBytes,
          width: dto.width,
          height: dto.height,
          visibility: dto.visibility,
          status: 'PENDING',
          createdByUserId: userId,
        },
        tx,
      );
    });

    const publicUrl =
      dto.visibility === 'PUBLIC' ? this.storage.getPublicUrl(storageKey) : undefined;

    return {
      asset: toMediaAssetResponse(asset, publicUrl),
      uploadUrl: storageResult.uploadUrl,
    };
  }

  /** Xác nhận client đã upload file thành công lên R2 */
  async confirmUpload(
    id: string,
    userId: string,
    dto: ConfirmMediaUploadDto,
  ): Promise<MediaAssetResponse> {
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

    // 2. Kiểm tra vật lý file có thực sự tồn tại trên R2
    const exists = await this.storage.checkObjectExists(asset.storageKey);
    if (!exists) {
      throw new MediaUploadNotVerifiedError(
        'File chưa được upload thành công lên hệ thống lưu trữ R2',
      );
    }

    // 3. Cập nhật trạng thái VERIFIED
    const updated = await this.txManager.runAsAdmin(userId, async (tx) => {
      return this.repo.updateStatus(
        id,
        'VERIFIED',
        {
          width: dto.width ?? asset.width ?? undefined,
          height: dto.height ?? asset.height ?? undefined,
        },
        tx,
      );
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
      asset.visibility === 'PUBLIC' ? this.storage.getPublicUrl(asset.storageKey) : undefined;

    return toMediaAssetResponse(asset, publicUrl);
  }

  /** Đánh dấu xóa mềm asset */
  async deleteById(id: string, userId: string): Promise<void> {
    await this.txManager.runAsAdmin(userId, async (tx) => {
      const asset = await this.repo.findById(id, tx);
      if (!asset) {
        throw new MediaAssetNotFoundError(id);
      }
      await this.repo.softDelete(id, tx);
    });
  }
}
