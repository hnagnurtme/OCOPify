import { beforeEach, describe, expect, it, vi } from 'vitest';

import { passThroughCache } from '@/core/cache/__tests__/cache.test-double.js';
import { type Tx } from '@/core/database/drizzle.module.js';
import { type TransactionManager } from '@/core/database/transaction.manager.js';
import { type StorageProvider } from '@/integrations/storage/storage.interface.js';
import type { MediaService } from '@/modules/media/index.js';
import {
  VendorNotFoundError,
  VendorSuspendedError,
} from '@/modules/vendors/errors/vendor.errors.js';
import { type VendorsRepository } from '@/modules/vendors/vendors.repository.js';
import { VendorsService } from '@/modules/vendors/vendors.service.js';

describe('VendorsService', () => {
  let service: VendorsService;
  let mockRepo: Partial<VendorsRepository>;
  let mockTxManager: Partial<TransactionManager>;
  let mockStorage: Partial<StorageProvider>;

  const mockUserId = '11111111-1111-1111-1111-111111111111';
  const mockVendorId = '22222222-2222-2222-2222-222222222222';
  const dummyTx = {} as unknown as Tx;

  beforeEach(() => {
    mockRepo = {
      audit: vi.fn(),
      lock: vi.fn(),
      hasAcceptedApplication: vi.fn().mockResolvedValue(true),
      findOpenSuspension: vi.fn().mockResolvedValue(undefined),
      isProvinceActive: vi.fn().mockResolvedValue(true),

      findPublicVendors: vi.fn(),
      findPublicBySlug: vi.fn(),
      findAllForAdmin: vi.fn(),
      findById: vi.fn(),
      updateProfile: vi.fn(),
      updateOperation: vi.fn(),
      updateFeatured: vi.fn(),
    };

    mockTxManager = {
      runAsPublic: vi
        .fn()
        .mockImplementation((callback: (tx: Tx) => Promise<unknown>) => callback(dummyTx)),
      runAsAdmin: vi
        .fn()
        .mockImplementation((_userId: string, callback: (tx: Tx) => Promise<unknown>) =>
          callback(dummyTx),
        ),
    };

    mockStorage = {
      getPublicUrl: vi.fn().mockReturnValue('https://cdn.ocopify.vn/media/public/vendor.png'),
    };

    service = new VendorsService(
      mockRepo as VendorsRepository,
      mockTxManager as TransactionManager,
      mockStorage as StorageProvider,
      { requirePublicImages: vi.fn() } as unknown as MediaService,
      passThroughCache(),
    );
  });

  it('phải lấy được danh sách HTX tiêu biểu trên trang chủ', async () => {
    (mockRepo.findPublicVendors as ReturnType<typeof vi.fn>).mockResolvedValue({
      items: [
        {
          vendor: {
            id: mockVendorId,
            name: 'Hợp tác xã Nông nghiệp A',
            displayName: 'HTX Nông Nghiệp A',
            slug: 'htx-nong-nghiep-a',
            description: 'Chuyên trà cổ thụ',
            operationalStatus: 'READY_FOR_SALE',
            isFeatured: true,
            featuredSortOrder: 1,
            isActive: true,
          },
          logoAsset: {
            storageKey: 'media/public/logo.png',
            width: 100,
            height: 100,
          },
          coverAsset: null,
          province: { code: '01', name: 'Hà Nội' },
          region: { code: 'DBSH', name: 'Đồng bằng sông Hồng' },
        },
      ],
      total: 1,
    });

    const result = await service.getPublicVendors({ page: 1, limit: 3, isFeatured: true });
    expect(result.items).toHaveLength(1);
    expect(result.items[0]?.displayName).toBe('HTX Nông Nghiệp A');
    expect(result.items[0]?.location?.provinceName).toBe('Hà Nội');
    expect(result.meta.total).toBe(1);
  });

  it('phải ném lỗi VendorNotFoundError khi slug không tồn tại', async () => {
    (mockRepo.findPublicBySlug as ReturnType<typeof vi.fn>).mockResolvedValue(null);

    await expect(service.getPublicVendorBySlug('non-existent')).rejects.toThrow(
      VendorNotFoundError,
    );
  });

  it('phải cập nhật trạng thái vận hành thành công', async () => {
    (mockRepo.findById as ReturnType<typeof vi.fn>).mockResolvedValue({
      vendor: {
        id: mockVendorId,
        name: 'HTX B',
        displayName: 'HTX B',
        description: 'Nông sản',
        provinceId: mockVendorId,
        logoAssetId: mockVendorId,
        coverAssetId: mockVendorId,
        slug: 'htx-b',
        operationalStatus: 'READY_FOR_SALE',
        isActive: true,
        createdAt: new Date(),
        updatedAt: new Date(),
      },
      logoAsset: null,
      coverAsset: null,
      province: null,
      region: null,
    });

    (mockRepo.updateOperation as ReturnType<typeof vi.fn>).mockResolvedValue({
      id: mockVendorId,
      operationalStatus: 'READY_FOR_SALE',
    });

    const result = await service.updateOperation(mockVendorId, mockUserId, {
      operationalStatus: 'READY_FOR_SALE',
      isActive: true,
    });

    expect(result.id).toBe(mockVendorId);
    expect(mockRepo.updateOperation).toHaveBeenCalled();
  });

  it('từ chối READY_FOR_SALE khi gian hàng còn lượt khoá chưa gỡ', async () => {
    const minLiftedAt = new Date('2026-11-08T00:00:00.000Z');
    (mockRepo.findById as ReturnType<typeof vi.fn>).mockResolvedValue({
      vendor: { id: mockVendorId, operationalStatus: 'OFFLINE', isActive: true },
    });
    (mockRepo.findOpenSuspension as ReturnType<typeof vi.fn>).mockResolvedValue({ minLiftedAt });

    const attempt = service.updateOperation(mockVendorId, mockUserId, {
      operationalStatus: 'READY_FOR_SALE',
      isActive: true,
    });

    await expect(attempt).rejects.toBeInstanceOf(VendorSuspendedError);
    await expect(attempt).rejects.toMatchObject({ status: 409, code: 'VENDOR_SUSPENDED' });
    expect(mockRepo.updateOperation).not.toHaveBeenCalled();
  });

  it('vẫn cho đặt OFFLINE khi còn lượt khoá', async () => {
    (mockRepo.findById as ReturnType<typeof vi.fn>).mockResolvedValue({
      vendor: {
        id: mockVendorId,
        operationalStatus: 'READY_FOR_SALE',
        isActive: true,
        createdAt: new Date(),
        updatedAt: new Date(),
      },
      logoAsset: null,
      coverAsset: null,
      province: null,
      region: null,
    });
    (mockRepo.findOpenSuspension as ReturnType<typeof vi.fn>).mockResolvedValue({
      minLiftedAt: new Date(),
    });

    await service.updateOperation(mockVendorId, mockUserId, { operationalStatus: 'OFFLINE' });

    expect(mockRepo.updateOperation).toHaveBeenCalled();
  });
});
