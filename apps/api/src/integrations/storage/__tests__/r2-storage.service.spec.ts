import { Readable } from 'node:stream';

import sharp from 'sharp';
import { describe, expect, it, vi, beforeEach } from 'vitest';

import type { AppConfig } from '@/config/index.js';
import { R2StorageService } from '@/integrations/storage/r2-storage.service.js';

// 1. Mock hàm sinh Presigned URL từ SDK
vi.mock('@aws-sdk/s3-request-presigner', () => ({
  getSignedUrl: vi.fn().mockResolvedValue('https://mock-presigned-url.com/file'),
}));

// 2. Mock các Class của @aws-sdk/client-s3 chuẩn constructor
const mockSend = vi.fn();
vi.mock('@aws-sdk/client-s3', () => {
  class MockS3Client {
    send = mockSend;
  }
  class MockPutObjectCommand {
    constructor(public input: unknown) {}
  }
  class MockGetObjectCommand {
    constructor(public input: unknown) {}
  }
  class MockHeadObjectCommand {
    constructor(public input: unknown) {}
  }
  class MockDeleteObjectCommand {
    constructor(public input: unknown) {}
  }
  class MockCopyObjectCommand {
    constructor(public input: unknown) {}
  }

  return {
    S3Client: MockS3Client,
    PutObjectCommand: MockPutObjectCommand,
    GetObjectCommand: MockGetObjectCommand,
    HeadObjectCommand: MockHeadObjectCommand,
    DeleteObjectCommand: MockDeleteObjectCommand,
    CopyObjectCommand: MockCopyObjectCommand,
  };
});

describe('R2StorageService', () => {
  let service: R2StorageService;
  let mockConfig: Partial<AppConfig>;

  beforeEach(() => {
    vi.clearAllMocks();

    mockConfig = {
      storage: {
        driver: 'r2',
        accountId: 'test-account-id',
        accessKeyId: 'test-access-key',
        secretAccessKey: 'test-secret-key',
        bucketName: 'test-bucket',
        mediaPrivateBucketName: 'private-media',
        mediaPublicBucketName: 'public-media',
        publicDomain: 'https://cdn.ocopify.vn',
      },
    };

    service = new R2StorageService(mockConfig as AppConfig);
  });

  it('phải sinh được presigned upload URL cho file private', async () => {
    const result = await service.generatePresignedUploadUrl({
      path: 'applications/app_123',
      mimeType: 'image/jpeg',
      maxSizeBytes: 5 * 1024 * 1024,
      originalFileName: 'cccd_front.jpg',
      isPublic: false,
    });

    expect(result.uploadUrl).toBe('https://mock-presigned-url.com/file');
    expect(result.storageKey).toMatch(/^applications\/app_123\/[a-f0-9-]+\.jpg$/);
    expect(result.publicUrl).toBeUndefined();
  });

  it('phải sinh được presigned upload URL kèm publicUrl cho file public', async () => {
    const result = await service.generatePresignedUploadUrl({
      path: 'vendors/v_123/branding',
      mimeType: 'image/png',
      maxSizeBytes: 2 * 1024 * 1024,
      originalFileName: 'logo.png',
      isPublic: true,
    });

    expect(result.uploadUrl).toBe('https://mock-presigned-url.com/file');
    expect(result.storageKey).toMatch(/^vendors\/v_123\/branding\/[a-f0-9-]+\.png$/);
    expect(result.publicUrl).toBe(`https://cdn.ocopify.vn/${result.storageKey}`);
  });

  it('phải sinh được signed download URL với thời hạn tùy chỉnh', async () => {
    const url = await service.generateSignedDownloadUrl('applications/app_123/secret.pdf', 300);

    expect(url).toBe('https://mock-presigned-url.com/file');
  });

  it('phải trả về public URL chính xác', () => {
    const url = service.getPublicUrl('products/p_123/image.webp');

    expect(url).toBe('https://cdn.ocopify.vn/products/p_123/image.webp');
  });

  it('phải kiểm tra được file tồn tại (checkObjectExists trả về true)', async () => {
    mockSend.mockResolvedValueOnce({});

    const exists = await service.checkObjectExists('some-key.jpg');
    expect(exists).toBe(true);
  });

  it('phải xử lý khi file không tồn tại (checkObjectExists trả về false khi lỗi 404)', async () => {
    const notFoundError = new Error('NotFound');
    notFoundError.name = 'NotFound';
    mockSend.mockRejectedValueOnce(notFoundError);

    const exists = await service.checkObjectExists('non-existent.jpg');
    expect(exists).toBe(false);
  });

  it('phải gọi lệnh xóa file thành công', async () => {
    mockSend.mockResolvedValueOnce({});

    await expect(service.deleteObject('to-delete.jpg')).resolves.toBeUndefined();
    expect(mockSend).toHaveBeenCalledTimes(1);
  });
  describe('vendor application documents (DR-0023)', () => {
    const key = 'vendor-applications/app-1/CCCD_FRONT-1.png';
    const bucketOf = (call: unknown): unknown =>
      (call as { input: { Bucket: string } }).input.Bucket;

    it('signs the upload against the private bucket, not the shared one', async () => {
      const { getSignedUrl } = await import('@aws-sdk/s3-request-presigner');

      await service.generatePresignedUploadUrl({
        path: key,
        mimeType: 'image/png',
        maxSizeBytes: 1024,
      });

      expect(bucketOf(vi.mocked(getSignedUrl).mock.calls.at(-1)?.[1])).toBe('private-media');
    });

    it('reads, checks and deletes from the private bucket too', async () => {
      const { getSignedUrl } = await import('@aws-sdk/s3-request-presigner');
      mockSend.mockResolvedValue({});

      await service.generateSignedDownloadUrl(key, 600);
      await service.checkObjectExists(key);
      await service.deleteObject(key);

      expect(bucketOf(vi.mocked(getSignedUrl).mock.calls.at(-1)?.[1])).toBe('private-media');
      expect(mockSend.mock.calls.map(([command]) => bucketOf(command))).toEqual([
        'private-media',
        'private-media',
      ]);
    });

    it('copies an application document to a certificate key inside the private bucket', async () => {
      mockSend.mockResolvedValue({});

      await service.copyObject(key, 'vendor-certifications/v-1/doc 1.pdf');

      expect(mockSend).toHaveBeenCalledTimes(1);
      expect(mockSend.mock.calls[0]?.[0]).toMatchObject({
        input: {
          Bucket: 'private-media',
          Key: 'vendor-certifications/v-1/doc 1.pdf',
          CopySource: 'private-media/vendor-applications/app-1/CCCD_FRONT-1.png',
        },
      });
    });

    it('encodes each segment of the copy source', async () => {
      mockSend.mockResolvedValue({});

      await service.copyObject(
        'vendor-applications/app-1/giay chung nhan.pdf',
        'vendor-certifications/v-1/a.pdf',
      );

      expect(mockSend.mock.calls[0]?.[0]).toMatchObject({
        input: { CopySource: 'private-media/vendor-applications/app-1/giay%20chung%20nhan.pdf' },
      });
    });

    it('refuses a key that climbs out of its prefix', async () => {
      await expect(service.copyObject(key, 'vendor-certifications/../x')).rejects.toThrow(
        /normalized/,
      );
      expect(mockSend).not.toHaveBeenCalled();
    });

    it('deletes a normalized public image from the public media bucket', async () => {
      mockSend.mockResolvedValue({});

      await service.deleteObject('media/public/abc.webp');

      expect(bucketOf(mockSend.mock.calls.at(-1)?.[0])).toBe('public-media');
    });

    it('leaves every other key in the shared bucket', async () => {
      mockSend.mockResolvedValue({});

      await service.deleteObject('avatars/u-1.png');

      expect(bucketOf(mockSend.mock.calls.at(-1)?.[0])).toBe('test-bucket');
    });

    it('refuses rather than falling back to the shared bucket when no private one is set', async () => {
      const bareConfig: Partial<AppConfig> = {
        storage: { ...mockConfig.storage!, mediaPrivateBucketName: undefined },
      };
      const bare = new R2StorageService(bareConfig as AppConfig);

      await expect(
        bare.generatePresignedUploadUrl({ path: key, mimeType: 'image/png', maxSizeBytes: 1024 }),
      ).rejects.toThrow(/R2_MEDIA_PRIVATE_BUCKET_NAME/);
    });
  });

  it('publishes a decoded copy under a new key with actual dimensions', async () => {
    const png = await sharp({
      create: { width: 12, height: 8, channels: 3, background: '#ffffff' },
    })
      .png()
      .toBuffer();
    mockSend
      .mockResolvedValueOnce({ Body: Readable.from([png]), ContentLength: png.length })
      .mockResolvedValueOnce({});
    const result = await service.finalizeMediaUpload('media/staging/test', true);
    expect(result).toMatchObject({ width: 12, height: 8, mimeType: 'image/webp' });
    expect(result.storageKey).toMatch(/^media\/public\/.+\.webp$/);
    expect(mockSend.mock.calls[1]?.[0]).toMatchObject({
      input: {
        Bucket: 'public-media',
        Key: result.storageKey,
        ContentType: 'image/webp',
      },
    });
  });

  it('keeps verified private documents out of the public bucket', async () => {
    const png = await sharp({ create: { width: 4, height: 4, channels: 3, background: '#ffffff' } })
      .png()
      .toBuffer();
    mockSend.mockResolvedValueOnce({ Body: Readable.from([png]) }).mockResolvedValueOnce({});
    const result = await service.finalizeMediaUpload('media/staging/test', false);
    expect(result.storageKey).toMatch(/^media\/private\//);
    expect(mockSend.mock.calls[1]?.[0]).toMatchObject({
      input: { Bucket: 'private-media' },
    });
  });

  it('rejects forged image content before writing any public object', async () => {
    mockSend.mockResolvedValueOnce({
      Body: Readable.from([Buffer.from('<script>not an image</script>')]),
    });
    await expect(service.finalizeMediaUpload('media/staging/test', true)).rejects.toThrow();
    expect(mockSend).toHaveBeenCalledTimes(1);
  });

  it('rejects oversized streams even without a content-length header', async () => {
    mockSend.mockResolvedValueOnce({ Body: Readable.from([Buffer.alloc(10 * 1024 * 1024 + 1)]) });
    await expect(service.finalizeMediaUpload('media/staging/test', true)).rejects.toThrow('10 MiB');
    expect(mockSend).toHaveBeenCalledTimes(1);
  });
});
