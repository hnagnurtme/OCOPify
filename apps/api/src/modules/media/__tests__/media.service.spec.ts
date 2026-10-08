import { describe, expect, it, vi, beforeEach } from 'vitest';

import { type Tx } from '@/core/database/drizzle.module.js';
import { type TransactionManager } from '@/core/database/transaction.manager.js';
import { type StorageProvider } from '@/integrations/storage/storage.interface.js';
import {
  MediaAssetNotFoundError,
  MediaUploadNotVerifiedError,
} from '@/modules/media/errors/media.errors.js';
import { type MediaRepository } from '@/modules/media/media.repository.js';
import { MediaService } from '@/modules/media/media.service.js';

describe('MediaService', () => {
  let service: MediaService;
  let mockRepo: Partial<MediaRepository>;
  let mockTxManager: Partial<TransactionManager>;
  let mockStorage: Partial<StorageProvider>;

  const mockUserId = '11111111-1111-1111-1111-111111111111';
  const mockAssetId = '22222222-2222-2222-2222-222222222222';
  const dummyTx = {} as unknown as Tx;

  beforeEach(() => {
    mockRepo = {
      audit: vi.fn(),
      insert: vi.fn(),
      findById: vi.fn(),
      updateStatus: vi.fn(),
      softDelete: vi.fn(),
    };

    mockTxManager = {
      runAsAdmin: vi
        .fn()
        .mockImplementation((_userId: string, callback: (tx: Tx) => Promise<unknown>) =>
          callback(dummyTx),
        ),
    };

    mockStorage = {
      createMediaUpload: vi.fn().mockResolvedValue({
        uploadUrl: 'https://r2.cloudflarestorage.com/mock-upload',
        storageKey: 'media/public/uuid.jpg',
      }),
      finalizeMediaUpload: vi.fn(),
      getPublicUrl: vi.fn().mockReturnValue('https://cdn.ocopify.vn/media/public/uuid.jpg'),
    };

    service = new MediaService(
      mockRepo as MediaRepository,
      mockTxManager as TransactionManager,
      mockStorage as StorageProvider,
    );
  });

  it('phải tạo được yêu cầu upload media và trả về presigned URL', async () => {
    const mockCreated = {
      id: mockAssetId,
      storageKey: 'media/public/mock.jpg',
      originalFileName: 'banner.jpg',
      mimeType: 'image/jpeg',
      sizeBytes: 1024,
      width: 1200,
      height: 600,
      visibility: 'PUBLIC' as const,
      status: 'PENDING' as const,
      createdByUserId: mockUserId,
      createdAt: new Date(),
      updatedAt: new Date(),
      deletedAt: null,
    };

    (mockRepo.insert as ReturnType<typeof vi.fn>).mockResolvedValue(mockCreated);

    const result = await service.createUpload(mockUserId, {
      fileName: 'banner.jpg',
      mimeType: 'image/jpeg',
      fileSizeBytes: 1024,
      visibility: 'PUBLIC',
      width: 1200,
      height: 600,
    });

    expect(result.uploadUrl).toBe('https://r2.cloudflarestorage.com/mock-upload');
    expect(result.asset.id).toBe(mockAssetId);
    expect(result.asset.status).toBe('PENDING');
    expect(result.asset.publicUrl).toBeUndefined();
  });

  it('phải ném lỗi nếu xác nhận upload mà file chưa tồn tại trên R2', async () => {
    (mockRepo.findById as ReturnType<typeof vi.fn>).mockResolvedValue({
      id: mockAssetId,
      storageKey: 'media/public/mock.jpg',
      status: 'PENDING',
    });
    (mockStorage.finalizeMediaUpload as ReturnType<typeof vi.fn>).mockRejectedValue(
      new Error('Invalid image'),
    );

    await expect(service.confirmUpload(mockAssetId, mockUserId, {})).rejects.toThrow(
      MediaUploadNotVerifiedError,
    );
  });

  it('phải xác nhận thành công và xuất bản ảnh với metadata từ bytes thay vì kích thước client khai báo', async () => {
    (mockRepo.findById as ReturnType<typeof vi.fn>).mockResolvedValue({
      id: mockAssetId,
      storageKey: 'media/public/mock.jpg',
      status: 'PENDING',
      visibility: 'PUBLIC',
      createdAt: new Date(),
      updatedAt: new Date(),
    });
    (mockStorage.finalizeMediaUpload as ReturnType<typeof vi.fn>).mockResolvedValue({
      storageKey: 'media/public/final.webp',
      mimeType: 'image/webp',
      sizeBytes: 512,
      width: 600,
      height: 300,
    });
    (mockRepo.updateStatus as ReturnType<typeof vi.fn>).mockResolvedValue({
      id: mockAssetId,
      storageKey: 'media/public/mock.jpg',
      originalFileName: 'banner.jpg',
      mimeType: 'image/jpeg',
      sizeBytes: 1024,
      width: 1200,
      height: 600,
      visibility: 'PUBLIC',
      status: 'PUBLISHED',
      createdAt: new Date(),
      updatedAt: new Date(),
    });

    const result = await service.confirmUpload(mockAssetId, mockUserId, {
      width: 1200,
      height: 600,
    });

    expect(result.status).toBe('PUBLISHED');
    expect(mockRepo.updateStatus).toHaveBeenCalledWith(
      mockAssetId,
      'PUBLISHED',
      {
        storageKey: 'media/public/final.webp',
        mimeType: 'image/webp',
        sizeBytes: 512,
        width: 600,
        height: 300,
      },
      expect.anything(),
    );
  });

  it('phải ném lỗi MediaAssetNotFoundError khi tìm ID không tồn tại', async () => {
    (mockRepo.findById as ReturnType<typeof vi.fn>).mockResolvedValue(null);

    await expect(service.getById('non-existent-id', mockUserId)).rejects.toThrow(
      MediaAssetNotFoundError,
    );
  });
});
