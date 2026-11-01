import { beforeEach, describe, expect, it, vi } from 'vitest';

import { type Tx } from '@/core/database/drizzle.module.js';
import { type Banner, type MediaAsset, type Story } from '@/core/database/schema/index.js';
import { type TransactionManager } from '@/core/database/transaction.manager.js';
import { type StorageProvider } from '@/integrations/storage/storage.interface.js';
import {
  type BannersRepository,
  type BannerWithAssets,
} from '@/modules/contents/banners.repository.js';
import { BannersService } from '@/modules/contents/banners.service.js';
import {
  BannerInvalidStateError,
  BannerNotFoundError,
  BannerScheduleInvalidError,
  StoryInvalidStateError,
  StoryNotFoundError,
  StoryPublicationFailedError,
  StorySlugConflictError,
} from '@/modules/contents/errors/content.errors.js';
import {
  type StoriesRepository,
  type StoryDetailedRow,
} from '@/modules/contents/stories.repository.js';
import { StoriesService } from '@/modules/contents/stories.service.js';
import { type MediaService } from '@/modules/media/index.js';

describe('Contents Module - Service Unit Tests', () => {
  const dummyTx = {} as unknown as Tx;
  const mockUserId = 'admin-user-uuid-1';

  let mockTxManager: Partial<TransactionManager>;
  let mockStorage: Partial<StorageProvider>;
  let mockMediaService: Partial<MediaService>;

  beforeEach(() => {
    mockTxManager = {
      runAsPublic: vi.fn().mockImplementation((fn: (tx: Tx) => Promise<unknown>) => fn(dummyTx)),
      runAsAdmin: vi
        .fn()
        .mockImplementation((_userId: string, fn: (tx: Tx) => Promise<unknown>) => fn(dummyTx)),
    };
    mockStorage = {
      getPublicUrl: vi.fn().mockImplementation((key: string) => `https://cdn.ocop.vn/${key}`),
    };
    mockMediaService = {
      requirePublicImages: vi.fn().mockResolvedValue(undefined),
    };
  });

  describe('BannersService', () => {
    let service: BannersService;
    let mockBannersRepo: Partial<BannersRepository>;

    const sampleMedia: MediaAsset = {
      id: 'media-1',
      storageKey: 'public/banners/hero.jpg',
      originalFileName: 'hero.jpg',
      mimeType: 'image/jpeg',
      sizeBytes: 1024,
      width: 1920,
      height: 600,
      visibility: 'PUBLIC',
      status: 'PUBLISHED',
      vendorId: null,
      createdByUserId: mockUserId,
      createdAt: new Date(),
      updatedAt: new Date(),
      deletedAt: null,
    };

    const sampleBanner: Banner = {
      id: 'banner-1',
      title: 'Khám phá OCOP',
      description: 'Đặc sản bốn phương',
      desktopAssetId: 'media-1',
      mobileAssetId: null,
      ctaLabel: 'Xem ngay',
      targetType: 'CATALOG',
      targetValue: { isFeatured: true },
      placement: 'HOME_HERO',
      startsAt: new Date(Date.now() - 3600000),
      endsAt: new Date(Date.now() + 3600000),
      sortOrder: 1,
      status: 'PUBLISHED',
      publishedAt: new Date(),
      createdAt: new Date(),
      updatedAt: new Date(),
      deletedAt: null,
    };

    const sampleBannerWithAssets: BannerWithAssets = {
      banner: sampleBanner,
      desktopAsset: sampleMedia,
      mobileAsset: null,
    };

    beforeEach(() => {
      mockBannersRepo = {
        findActivePublicBanners: vi.fn().mockResolvedValue([sampleBannerWithAssets]),
        findBannerById: vi.fn().mockResolvedValue(sampleBannerWithAssets),
        findAdminBanners: vi.fn().mockResolvedValue({
          items: [{ banner: sampleBanner, desktopAsset: sampleMedia }],
          total: 1,
        }),
        lockBanner: vi.fn().mockResolvedValue(sampleBanner),
        createBanner: vi.fn().mockResolvedValue(sampleBanner),
        updateBanner: vi.fn().mockResolvedValue(sampleBanner),
        archiveBanner: vi.fn().mockResolvedValue(undefined),
        setBannerPublication: vi.fn().mockResolvedValue(sampleBanner),
        auditMutation: vi.fn().mockResolvedValue(undefined),
      };

      service = new BannersService(
        mockBannersRepo as BannersRepository,
        mockMediaService as MediaService,
        mockTxManager as TransactionManager,
        mockStorage as StorageProvider,
      );
    });

    it('getPublicBanners: trả về danh sách banner công khai với URL ảnh CDN', async () => {
      const result = await service.getPublicBanners({ placement: 'HOME_HERO' });
      expect(result).toHaveLength(1);
      expect(result[0]?.id).toBe('banner-1');
      expect(result[0]?.desktopImage.url).toBe('https://cdn.ocop.vn/public/banners/hero.jpg');
    });

    it('getAdminBanners: mỗi dòng mang ảnh desktop để lưới quản trị in được ảnh thật', async () => {
      const result = await service.getAdminBanners(
        { placement: 'HOME_HERO', page: 1, limit: 20 },
        mockUserId,
      );
      expect(result.items).toHaveLength(1);
      expect(result.items[0]?.desktopImage.url).toBe('https://cdn.ocop.vn/public/banners/hero.jpg');
      expect(result.meta).toEqual({ page: 1, limit: 20, total: 1, totalPages: 1 });
    });

    it('getAdminBannerById: ném BannerNotFoundError khi không tìm thấy id', async () => {
      mockBannersRepo.findBannerById = vi.fn().mockResolvedValue(null);
      await expect(service.getAdminBannerById('non-existent-id', mockUserId)).rejects.toThrow(
        BannerNotFoundError,
      );
    });

    it('updateBanner: từ chối cập nhật khi banner không ở DRAFT', async () => {
      // sampleBanner status đang là PUBLISHED
      await expect(
        service.updateBanner('banner-1', { title: 'Tiêu đề mới' }, mockUserId),
      ).rejects.toThrow(BannerInvalidStateError);
    });

    it('updateBanner: từ chối khi endsAt trước startsAt', async () => {
      const draftBanner: Banner = { ...sampleBanner, status: 'DRAFT' };
      mockBannersRepo.lockBanner = vi.fn().mockResolvedValue(draftBanner);

      await expect(
        service.updateBanner(
          'banner-1',
          {
            startsAt: new Date('2026-10-15T00:00:00Z'),
            endsAt: new Date('2026-10-10T00:00:00Z'),
          },
          mockUserId,
        ),
      ).rejects.toThrow(BannerScheduleInvalidError);
    });

    it('publishBanner: từ chối khi banner không ở DRAFT', async () => {
      mockBannersRepo.lockBanner = vi
        .fn()
        .mockResolvedValue({ ...sampleBanner, status: 'PUBLISHED' });
      await expect(service.publishBanner('banner-1', mockUserId)).rejects.toThrow(
        BannerInvalidStateError,
      );
    });

    it('unpublishBanner: từ chối khi banner chưa xuất bản (đang ở DRAFT)', async () => {
      mockBannersRepo.lockBanner = vi.fn().mockResolvedValue({ ...sampleBanner, status: 'DRAFT' });
      await expect(service.unpublishBanner('banner-1', mockUserId)).rejects.toThrow(
        BannerInvalidStateError,
      );
    });
  });

  describe('StoriesService', () => {
    let service: StoriesService;
    let mockStoriesRepo: Partial<StoriesRepository>;

    const sampleMedia: MediaAsset = {
      id: 'media-cover-1',
      storageKey: 'public/stories/cover.jpg',
      originalFileName: 'cover.jpg',
      mimeType: 'image/jpeg',
      sizeBytes: 2048,
      width: 1200,
      height: 800,
      visibility: 'PUBLIC',
      status: 'PUBLISHED',
      vendorId: null,
      createdByUserId: mockUserId,
      createdAt: new Date(),
      updatedAt: new Date(),
      deletedAt: null,
    };

    const sampleStory: Story = {
      id: 'story-1',
      title: 'Hương tràm U Minh',
      slug: 'huong-tram-u-minh',
      excerpt: 'Đặc sản mật ong rừng tràm Cà Mau',
      body: 'Nội dung câu chuyện Markdown an toàn',
      coverAssetId: 'media-cover-1',
      vendorId: null,
      provinceId: null,
      isFeatured: true,
      featuredSortOrder: 1,
      status: 'PUBLISHED',
      publishedAt: new Date(),
      createdAt: new Date(),
      updatedAt: new Date(),
      deletedAt: null,
    };

    const sampleDetailedRow: StoryDetailedRow = {
      story: sampleStory,
      coverAsset: sampleMedia,
      vendor: null,
      province: null,
    };

    beforeEach(() => {
      mockStoriesRepo = {
        findPublicStories: vi.fn().mockResolvedValue({ items: [sampleDetailedRow], total: 1 }),
        findPublicStoryBySlug: vi.fn().mockResolvedValue(sampleDetailedRow),
        findStoryById: vi.fn().mockResolvedValue(sampleDetailedRow),
        findStoryBySlug: vi.fn().mockResolvedValue(null),
        findAdminStories: vi.fn().mockResolvedValue({ items: [sampleDetailedRow], total: 1 }),
        lockStory: vi.fn().mockResolvedValue(sampleStory),
        createStory: vi.fn().mockResolvedValue(sampleStory),
        updateStory: vi.fn().mockResolvedValue(sampleStory),
        archiveStory: vi.fn().mockResolvedValue(undefined),
        setStoryPublication: vi.fn().mockResolvedValue(sampleStory),
        auditMutation: vi.fn().mockResolvedValue(undefined),
      };

      service = new StoriesService(
        mockStoriesRepo as StoriesRepository,
        mockMediaService as MediaService,
        mockTxManager as TransactionManager,
        mockStorage as StorageProvider,
      );
    });

    it('getPublicStories: trả về danh sách phân trang và thời gian đọc tính toán', async () => {
      const res = await service.getPublicStories({ page: 1, limit: 10 });
      expect(res.items).toHaveLength(1);
      expect(res.items[0]?.readingTimeMinutes).toBeGreaterThanOrEqual(1);
      expect(res.items[0]?.cover.url).toBe('https://cdn.ocop.vn/public/stories/cover.jpg');
    });

    it('getPublicStoryBySlug: ném StoryNotFoundError khi không tìm thấy slug', async () => {
      mockStoriesRepo.findPublicStoryBySlug = vi.fn().mockResolvedValue(null);
      await expect(service.getPublicStoryBySlug('slug-khong-ton-tai')).rejects.toThrow(
        StoryNotFoundError,
      );
    });

    it('createStory: ném StorySlugConflictError khi slug đã tồn tại', async () => {
      mockStoriesRepo.findStoryBySlug = vi.fn().mockResolvedValue(sampleStory);
      await expect(
        service.createStory(
          {
            title: 'Tiêu đề',
            slug: 'huong-tram-u-minh',
            excerpt: 'Tóm tắt',
            body: 'Nội dung',
            coverAssetId: 'media-cover-1',
            isFeatured: false,
            featuredSortOrder: 0,
          },
          mockUserId,
        ),
      ).rejects.toThrow(StorySlugConflictError);
    });

    it('publishStory: ném StoryPublicationFailedError khi nội dung trống', async () => {
      const emptyBodyStory: Story = { ...sampleStory, status: 'DRAFT', body: '   ' };
      mockStoriesRepo.lockStory = vi.fn().mockResolvedValue(emptyBodyStory);

      await expect(service.publishStory('story-1', mockUserId)).rejects.toThrow(
        StoryPublicationFailedError,
      );
    });

    it('unpublishStory: ném StoryInvalidStateError khi story chưa xuất bản', async () => {
      mockStoriesRepo.lockStory = vi.fn().mockResolvedValue({ ...sampleStory, status: 'DRAFT' });
      await expect(service.unpublishStory('story-1', mockUserId)).rejects.toThrow(
        StoryInvalidStateError,
      );
    });
  });
});
