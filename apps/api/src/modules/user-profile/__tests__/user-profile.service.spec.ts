import { beforeEach, describe, expect, it, vi } from 'vitest';

import { type TransactionManager } from '@/core/database/transaction.manager.js';
import { type StorageProvider } from '@/integrations/storage/storage.interface.js';
import { UserProfileService } from '@/modules/user-profile/user-profile.service.js';

describe('UserProfileService - getAvatarPresignedUrl', () => {
  let service: UserProfileService;
  let mockTxManager: Partial<TransactionManager>;
  let mockStorage: Partial<StorageProvider>;

  const mockUserId = '11111111-1111-1111-1111-111111111111';

  beforeEach(() => {
    mockTxManager = {
      run: vi.fn(),
    };

    mockStorage = {
      generatePresignedUploadUrl: vi.fn().mockResolvedValue({
        uploadUrl: 'https://r2.cloudflarestorage.com/mock-avatar-upload',
        storageKey: 'avatars/11111111-1111-1111-1111-111111111111/avatar.webp',
        publicUrl:
          'https://pub-1ed40b4236454a938805f8ca98050b53.r2.dev/avatars/11111111-1111-1111-1111-111111111111/avatar.webp',
      }),
      getPublicUrl: vi
        .fn()
        .mockReturnValue(
          'https://pub-1ed40b4236454a938805f8ca98050b53.r2.dev/avatars/11111111-1111-1111-1111-111111111111/avatar.webp',
        ),
    };

    service = new UserProfileService(
      mockTxManager as TransactionManager,
      mockStorage as StorageProvider,
    );
  });

  it('sinh presigned upload URL cho ảnh avatar thành công', async () => {
    const result = await service.getAvatarPresignedUrl(mockUserId, {
      fileName: 'my-avatar.jpg',
      mimeType: 'image/jpeg',
      fileSizeBytes: 1024 * 500,
    });

    expect(result.uploadUrl).toBe('https://r2.cloudflarestorage.com/mock-avatar-upload');
    expect(result.publicUrl).toBe(
      'https://pub-1ed40b4236454a938805f8ca98050b53.r2.dev/avatars/11111111-1111-1111-1111-111111111111/avatar.webp',
    );
    expect(mockStorage.generatePresignedUploadUrl).toHaveBeenCalledWith(
      expect.objectContaining({
        isPublic: true,
        mimeType: 'image/jpeg',
        maxSizeBytes: 1024 * 500,
        originalFileName: 'my-avatar.jpg',
      }),
    );
  });
});
