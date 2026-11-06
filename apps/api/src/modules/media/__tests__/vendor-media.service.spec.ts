import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { AuthContext } from '@/common/index.js';
import { type Tx } from '@/core/database/drizzle.module.js';
import { type TransactionManager } from '@/core/database/transaction.manager.js';
import { type StorageProvider } from '@/integrations/storage/storage.interface.js';
import { MediaAssetNotFoundError } from '@/modules/media/errors/media.errors.js';
import { type MediaAssetEntity, type MediaRepository } from '@/modules/media/media.repository.js';
import { VendorMediaService } from '@/modules/media/vendor-media.service.js';

const VENDOR_ID = '22222222-2222-2222-2222-222222222222';
const USER_ID = '11111111-1111-1111-1111-111111111111';
const ASSET_ID = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa';

const user: AuthContext = {
  id: USER_ID,
  email: 'chu.nhiem@htx.test',
  jti: 'jti',
  role: 'VENDOR_ADMIN',
  activeVendorId: VENDOR_ID,
  activeVendorRole: 'OWNER',
};

function makeAsset(overrides: Partial<MediaAssetEntity> = {}): MediaAssetEntity {
  return {
    id: ASSET_ID,
    storageKey: 'media/staging/products/abc',
    originalFileName: 'che.jpg',
    mimeType: 'image/jpeg',
    sizeBytes: 4096,
    width: null,
    height: null,
    visibility: 'PUBLIC',
    status: 'PENDING',
    vendorId: VENDOR_ID,
    createdByUserId: USER_ID,
    createdAt: new Date('2026-01-01'),
    updatedAt: new Date('2026-01-01'),
    deletedAt: null,
    ...overrides,
  };
}

const VERIFIED = {
  storageKey: 'media/public/normalized.webp',
  mimeType: 'image/webp',
  sizeBytes: 2048,
  width: 800,
  height: 600,
};

describe('VendorMediaService, ảnh sản phẩm chờ duyệt (DR-0055 §2)', () => {
  let service: VendorMediaService;
  let repo: {
    insert: ReturnType<typeof vi.fn>;
    findById: ReturnType<typeof vi.fn>;
    updateStatus: ReturnType<typeof vi.fn>;
    audit: ReturnType<typeof vi.fn>;
  };
  let storage: {
    createMediaUpload: ReturnType<typeof vi.fn>;
    finalizeMediaUpload: ReturnType<typeof vi.fn>;
    checkObjectExists: ReturnType<typeof vi.fn>;
    getPublicUrl: ReturnType<typeof vi.fn>;
  };

  const tx = {} as unknown as Tx;

  beforeEach(() => {
    repo = {
      insert: vi
        .fn()
        .mockImplementation((params: Partial<MediaAssetEntity>) =>
          Promise.resolve(makeAsset({ storageKey: params.storageKey ?? '' })),
        ),
      findById: vi.fn().mockResolvedValue(makeAsset()),
      updateStatus: vi
        .fn()
        .mockImplementation((_id: string, status: MediaAssetEntity['status']) =>
          Promise.resolve(makeAsset({ ...VERIFIED, status })),
        ),
      audit: vi.fn(),
    };
    storage = {
      createMediaUpload: vi.fn().mockResolvedValue({ uploadUrl: 'https://r2.test/put' }),
      finalizeMediaUpload: vi.fn().mockResolvedValue(VERIFIED),
      checkObjectExists: vi.fn().mockResolvedValue(true),
      getPublicUrl: vi.fn((key: string) => `https://cdn.test/${key}`),
    };
    const txManager = {
      runAsAdmin: vi.fn((_label: string, cb: (t: Tx) => Promise<unknown>) => cb(tx)),
      runInRequestContext: vi.fn((cb: (t: Tx) => Promise<unknown>) => cb(tx)),
    };
    service = new VendorMediaService(
      repo as unknown as MediaRepository,
      txManager as unknown as TransactionManager,
      storage as unknown as StorageProvider,
    );
  });

  describe('tạo upload', () => {
    it('ảnh sản phẩm đi khoá media/staging/products/', async () => {
      await service.createUpload(VENDOR_ID, user, {
        purpose: 'PRODUCT_IMAGE',
        fileName: 'che.jpg',
        mimeType: 'image/jpeg',
        fileSizeBytes: 4096,
      });

      const key = storage.createMediaUpload.mock.calls[0]?.[0] as string;
      expect(key).toMatch(/^media\/staging\/products\/[0-9a-f-]{36}$/);
      // Still satisfies `finalizeMediaUpload`'s `startsWith('media/staging/')` check.
      expect(key.startsWith('media/staging/')).toBe(true);
    });

    it.each(['STORE_LOGO', 'STORE_COVER'] as const)(
      '%s giữ khoá media/staging/<uuid>',
      async (purpose) => {
        await service.createUpload(VENDOR_ID, user, {
          purpose,
          fileName: 'logo.png',
          mimeType: 'image/png',
          fileSizeBytes: 4096,
        });

        const key = storage.createMediaUpload.mock.calls[0]?.[0] as string;
        expect(key).toMatch(/^media\/staging\/[0-9a-f-]{36}$/);
      },
    );
  });

  describe('xác nhận upload', () => {
    it('ảnh sản phẩm chuẩn hoá xong thì để PENDING, chờ sàn duyệt', async () => {
      const result = await service.confirmUpload(ASSET_ID, VENDOR_ID, user);

      expect(storage.finalizeMediaUpload).toHaveBeenCalledWith('media/staging/products/abc', true);
      expect(repo.updateStatus).toHaveBeenCalledWith(ASSET_ID, 'PENDING', VERIFIED, tx);
      expect(result.status).toBe('PENDING');
    });

    it.each(['media/staging/abc'])('logo hoặc ảnh bìa (%s) vẫn PUBLISHED ngay', async (key) => {
      repo.findById.mockResolvedValue(makeAsset({ storageKey: key }));

      const result = await service.confirmUpload(ASSET_ID, VENDOR_ID, user);

      expect(repo.updateStatus).toHaveBeenCalledWith(ASSET_ID, 'PUBLISHED', VERIFIED, tx);
      expect(result.status).toBe('PUBLISHED');
    });

    it('xác nhận lần hai một ảnh đã chuẩn hoá và đang chờ duyệt thì trả lại như cũ, không chuẩn hoá lại', async () => {
      repo.findById.mockResolvedValue(makeAsset({ ...VERIFIED, status: 'PENDING' }));

      const result = await service.confirmUpload(ASSET_ID, VENDOR_ID, user);

      expect(storage.finalizeMediaUpload).not.toHaveBeenCalled();
      expect(repo.updateStatus).not.toHaveBeenCalled();
      expect(result.status).toBe('PENDING');
    });

    it('tệp chứng nhận không đổi: kiểm tệp có mặt và để PENDING', async () => {
      repo.findById.mockResolvedValue(
        makeAsset({
          storageKey: `vendor-certifications/${VENDOR_ID}/x.pdf`,
          visibility: 'PRIVATE',
          mimeType: 'application/pdf',
        }),
      );

      const result = await service.confirmUpload(ASSET_ID, VENDOR_ID, user);

      expect(storage.checkObjectExists).toHaveBeenCalled();
      expect(storage.finalizeMediaUpload).not.toHaveBeenCalled();
      expect(repo.updateStatus).not.toHaveBeenCalled();
      expect(result.status).toBe('PENDING');
    });

    it('trả 404 khi asset của gian hàng khác', async () => {
      repo.findById.mockResolvedValue(
        makeAsset({ vendorId: '33333333-3333-3333-3333-333333333333' }),
      );

      await expect(service.confirmUpload(ASSET_ID, VENDOR_ID, user)).rejects.toThrow(
        MediaAssetNotFoundError,
      );
    });
  });

  describe('xem asset', () => {
    it('ảnh đã chuẩn hoá đang chờ duyệt xem được bằng URL công khai để gian hàng xem trước', async () => {
      repo.findById.mockResolvedValue(makeAsset({ ...VERIFIED, status: 'PENDING' }));

      const asset = await service.getAsset(ASSET_ID, VENDOR_ID);

      expect(asset.signedUrl).toBeUndefined();
      expect(storage.getPublicUrl).toHaveBeenCalledWith('media/public/normalized.webp');
    });
  });
});
