import { Inject, Injectable } from '@nestjs/common';

import type { PaginationMeta } from '@repo/shared-types';

import { type Tx } from '@/core/database/drizzle.module.js';
import { TransactionManager } from '@/core/database/transaction.manager.js';
import {
  STORAGE_PROVIDER,
  type StorageProvider,
} from '@/integrations/storage/storage.interface.js';
import { MediaService } from '@/modules/media/index.js';

import {
  type CreateStoryDto,
  type QueryAdminStoriesDto,
  type QueryStoriesDto,
  type UpdateStoryDto,
} from './dto/index.js';
import {
  StoryBodyInvalidError,
  StoryInvalidStateError,
  StoryNotFoundError,
  StoryPublicationFailedError,
  StorySlugConflictError,
} from './errors/content.errors.js';
import { StoriesRepository } from './stories.repository.js';
import {
  toAdminStoryDetail,
  toAdminStorySummary,
  toPublicStoryCard,
  toPublicStoryDetail,
  type AdminStoryDetail,
  type AdminStorySummary,
  type PublicStoryCard,
  type PublicStoryDetail,
} from './story.mapper.js';

export interface PaginatedResult<T> {
  items: T[];
  meta: PaginationMeta;
}

@Injectable()
export class StoriesService {
  constructor(
    @Inject(StoriesRepository) private readonly repo: StoriesRepository,
    @Inject(MediaService) private readonly mediaService: MediaService,
    @Inject(TransactionManager) private readonly txManager: TransactionManager,
    @Inject(STORAGE_PROVIDER) private readonly storage: StorageProvider,
  ) {}

  /* ==========================================================================
     Public Storefront Methods
     ========================================================================== */

  /** Lấy danh sách câu chuyện OCOP công khai có phân trang */
  async getPublicStories(query: QueryStoriesDto): Promise<PaginatedResult<PublicStoryCard>> {
    return this.txManager.runAsPublic(async (tx) => {
      const { items: rows, total } = await this.repo.findPublicStories(query, tx);

      const items: PublicStoryCard[] = rows.map((row) => {
        const coverUrl = this.storage.getPublicUrl(row.coverAsset.storageKey);
        return toPublicStoryCard(row.story, row.coverAsset, coverUrl, row.vendor, row.province);
      });

      return {
        items,
        meta: {
          page: query.page,
          limit: query.limit,
          total,
          totalPages: total === 0 ? 0 : Math.ceil(total / query.limit),
        },
      };
    });
  }

  /** Chi tiết câu chuyện OCOP công khai theo slug */
  async getPublicStoryBySlug(slug: string): Promise<PublicStoryDetail> {
    return this.txManager.runAsPublic(async (tx) => {
      const row = await this.repo.findPublicStoryBySlug(slug, tx);
      if (!row) {
        throw new StoryNotFoundError(slug);
      }

      const coverUrl = this.storage.getPublicUrl(row.coverAsset.storageKey);
      return toPublicStoryDetail(row.story, row.coverAsset, coverUrl, row.vendor, row.province);
    });
  }

  /* ==========================================================================
     Admin Stories Management
     ========================================================================== */

  /** Lấy danh sách câu chuyện phân trang cho Admin */
  async getAdminStories(
    query: QueryAdminStoriesDto,
    userId: string,
  ): Promise<PaginatedResult<AdminStorySummary>> {
    return this.txManager.runAsAdmin(userId, async (tx) => {
      const { items: rows, total } = await this.repo.findAdminStories(query, tx);

      const items = rows.map((row) =>
        toAdminStorySummary(
          row.story,
          row.vendor ? row.vendor.name : null,
          row.province ? row.province.name : null,
        ),
      );

      return {
        items,
        meta: {
          page: query.page,
          limit: query.limit,
          total,
          totalPages: total === 0 ? 0 : Math.ceil(total / query.limit),
        },
      };
    });
  }

  /** Chi tiết câu chuyện cho Admin theo ID */
  async getAdminStoryById(id: string, userId: string): Promise<AdminStoryDetail> {
    return this.txManager.runAsAdmin(userId, async (tx) => {
      return this.getAdminStoryDetailInTx(id, tx);
    });
  }

  private async getAdminStoryDetailInTx(id: string, tx: Tx): Promise<AdminStoryDetail> {
    const row = await this.repo.findStoryById(id, tx);
    if (!row) {
      throw new StoryNotFoundError(id);
    }

    const coverUrl = this.storage.getPublicUrl(row.coverAsset.storageKey);
    return toAdminStoryDetail(row.story, row.coverAsset, coverUrl, row.vendor, row.province);
  }

  /** Tạo mới câu chuyện OCOP (DRAFT) */
  async createStory(dto: CreateStoryDto, userId: string): Promise<AdminStoryDetail> {
    return this.txManager.runAsAdmin(userId, async (tx) => {
      // 1. Kiểm tra slug trùng lặp
      const existingSlug = await this.repo.findStoryBySlug(dto.slug, tx);
      if (existingSlug) {
        throw new StorySlugConflictError(dto.slug);
      }

      // 2. Xác thực ảnh bìa phải là PUBLIC/PUBLISHED
      await this.mediaService.requirePublicImages([dto.coverAssetId], tx);

      // 3. Phân giải vendor nếu có
      let resolvedVendorId: string | null = null;
      if (dto.vendorSlug) {
        const v = await this.repo.findVendorBySlug(dto.vendorSlug, tx);
        if (!v) {
          throw new StoryBodyInvalidError(
            `Nhà cung cấp "${dto.vendorSlug}" không tồn tại hoặc đã bị xóa`,
          );
        }
        resolvedVendorId = v.id;
      }

      // 4. Phân giải province nếu có
      let resolvedProvinceId: string | null = null;
      if (dto.provinceCode) {
        const p = await this.repo.findProvinceByCode(dto.provinceCode, tx);
        if (!p) {
          throw new StoryBodyInvalidError(
            `Tỉnh/thành phố với mã "${dto.provinceCode}" không tồn tại`,
          );
        }
        resolvedProvinceId = p.id;
      }

      const created = await this.repo.createStory(dto, resolvedVendorId, resolvedProvinceId, tx);

      await this.repo.auditMutation(
        userId,
        created.id,
        'CREATE_STORY',
        { title: created.title, slug: created.slug },
        tx,
      );

      return this.getAdminStoryDetailInTx(created.id, tx);
    });
  }

  /** Cập nhật câu chuyện (khi ở DRAFT) */
  async updateStory(id: string, dto: UpdateStoryDto, userId: string): Promise<AdminStoryDetail> {
    return this.txManager.runAsAdmin(userId, async (tx) => {
      const existing = await this.repo.lockStory(id, tx);
      if (!existing) {
        throw new StoryNotFoundError(id);
      }

      if (existing.status !== 'DRAFT') {
        throw new StoryInvalidStateError('Cập nhật câu chuyện', existing.status);
      }

      // Kiểm tra slug nếu có thay đổi
      if (dto.slug && dto.slug !== existing.slug) {
        const slugConflict = await this.repo.findStoryBySlug(dto.slug, tx);
        if (slugConflict && slugConflict.id !== id) {
          throw new StorySlugConflictError(dto.slug);
        }
      }

      // Kiểm tra ảnh bìa nếu có thay đổi
      if (dto.coverAssetId) {
        await this.mediaService.requirePublicImages([dto.coverAssetId], tx);
      }

      // Phân giải vendor nếu có truyền
      let resolvedVendorId: string | null | undefined = undefined;
      if (dto.vendorSlug !== undefined) {
        if (dto.vendorSlug === null) {
          resolvedVendorId = null;
        } else {
          const v = await this.repo.findVendorBySlug(dto.vendorSlug, tx);
          if (!v) {
            throw new StoryBodyInvalidError(
              `Nhà cung cấp "${dto.vendorSlug}" không tồn tại hoặc đã bị xóa`,
            );
          }
          resolvedVendorId = v.id;
        }
      }

      // Phân giải province nếu có truyền
      let resolvedProvinceId: string | null | undefined = undefined;
      if (dto.provinceCode !== undefined) {
        if (dto.provinceCode === null) {
          resolvedProvinceId = null;
        } else {
          const p = await this.repo.findProvinceByCode(dto.provinceCode, tx);
          if (!p) {
            throw new StoryBodyInvalidError(
              `Tỉnh/thành phố với mã "${dto.provinceCode}" không tồn tại`,
            );
          }
          resolvedProvinceId = p.id;
        }
      }

      await this.repo.updateStory(id, dto, resolvedVendorId, resolvedProvinceId, tx);

      await this.repo.auditMutation(
        userId,
        id,
        'UPDATE_STORY',
        {
          title: dto.title,
          slug: dto.slug,
          excerpt: dto.excerpt,
        },
        tx,
      );

      return this.getAdminStoryDetailInTx(id, tx);
    });
  }

  /** Lưu kho câu chuyện (ARCHIVED) */
  async archiveStory(id: string, userId: string): Promise<void> {
    return this.txManager.runAsAdmin(userId, async (tx) => {
      const existing = await this.repo.lockStory(id, tx);
      if (!existing) {
        throw new StoryNotFoundError(id);
      }

      await this.repo.archiveStory(id, tx);

      await this.repo.auditMutation(userId, id, 'ARCHIVE_STORY', null, tx);
    });
  }

  /** Xuất bản câu chuyện (PUBLISHED) */
  async publishStory(id: string, userId: string): Promise<AdminStoryDetail> {
    return this.txManager.runAsAdmin(userId, async (tx) => {
      const existing = await this.repo.lockStory(id, tx);
      if (!existing) {
        throw new StoryNotFoundError(id);
      }

      if (existing.status !== 'DRAFT') {
        throw new StoryInvalidStateError('Xuất bản câu chuyện', existing.status);
      }

      // Kiểm tra nội dung không trắng
      if (!existing.body || existing.body.trim().length === 0) {
        throw new StoryPublicationFailedError('Nội dung câu chuyện không được để trống');
      }

      // Kiểm tra ảnh bìa hợp lệ
      await this.mediaService.requirePublicImages([existing.coverAssetId], tx);

      // Kiểm tra vendor gắn kèm nếu có
      if (existing.vendorId) {
        const v = await this.repo.findVendorById(existing.vendorId, tx);
        if (!v?.isActive || v.operationalStatus !== 'READY_FOR_SALE') {
          throw new StoryPublicationFailedError(
            'Nhà cung cấp gắn kèm hiện không hoạt động hoặc chưa sẵn sàng bán hàng',
          );
        }
      }

      // Kiểm tra tỉnh/thành phố gắn kèm nếu có
      if (existing.provinceId) {
        const p = await this.repo.findProvinceById(existing.provinceId, tx);
        if (!p?.isActive) {
          throw new StoryPublicationFailedError('Tỉnh/thành phố gắn kèm hiện không hoạt động');
        }
      }

      await this.repo.setStoryPublication(id, 'PUBLISHED', new Date(), tx);

      await this.repo.auditMutation(userId, id, 'PUBLISH_STORY', null, tx);

      return this.getAdminStoryDetailInTx(id, tx);
    });
  }

  /** Hủy xuất bản đưa về DRAFT */
  async unpublishStory(id: string, userId: string): Promise<AdminStoryDetail> {
    return this.txManager.runAsAdmin(userId, async (tx) => {
      const existing = await this.repo.lockStory(id, tx);
      if (!existing) {
        throw new StoryNotFoundError(id);
      }

      if (existing.status !== 'PUBLISHED') {
        throw new StoryInvalidStateError('Rút về bản nháp', existing.status);
      }

      await this.repo.setStoryPublication(id, 'DRAFT', null, tx);

      await this.repo.auditMutation(userId, id, 'UNPUBLISH_STORY', null, tx);

      return this.getAdminStoryDetailInTx(id, tx);
    });
  }
}
