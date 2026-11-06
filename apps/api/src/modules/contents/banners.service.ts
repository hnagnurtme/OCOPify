import { Inject, Injectable } from '@nestjs/common';

import type { PaginationMeta } from '@repo/shared-types';

import { type Tx } from '@/core/database/drizzle.module.js';
import { type BannerTargetValue } from '@/core/database/schema/index.js';
import { TransactionManager } from '@/core/database/transaction.manager.js';
import {
  STORAGE_PROVIDER,
  type StorageProvider,
} from '@/integrations/storage/storage.interface.js';
import { MediaService } from '@/modules/media/index.js';

import {
  toAdminBannerDetail,
  toAdminBannerSummary,
  toPublicBannerCard,
  toPublicImage,
  type AdminBannerDetail,
  type AdminBannerSummary,
  type PublicBannerCard,
} from './banner.mapper.js';
import { BannersRepository } from './banners.repository.js';
import {
  type BannerTarget,
  type CreateBannerDto,
  type QueryAdminBannersDto,
  type QueryBannerDto,
  type UpdateBannerDto,
} from './dto/index.js';
import {
  BannerInvalidStateError,
  BannerNotFoundError,
  BannerPublicationFailedError,
  BannerScheduleInvalidError,
  BannerTargetInvalidError,
} from './errors/content.errors.js';

export interface PaginatedResult<T> {
  items: T[];
  meta: PaginationMeta;
}

@Injectable()
export class BannersService {
  constructor(
    @Inject(BannersRepository) private readonly repo: BannersRepository,
    @Inject(MediaService) private readonly mediaService: MediaService,
    @Inject(TransactionManager) private readonly txManager: TransactionManager,
    @Inject(STORAGE_PROVIDER) private readonly storage: StorageProvider,
  ) {}

  /* ==========================================================================
     Public Storefront Methods
     ========================================================================== */

  /** Lấy danh sách banner trang chủ công khai (HOME_HERO) */
  async getPublicBanners(query: QueryBannerDto): Promise<PublicBannerCard[]> {
    return this.txManager.runAsPublic(async (tx) => {
      // PostgreSQL RLS (public.banner_is_public) tự động lọc chính xác banner hợp lệ và target còn hiệu lực
      const rows = await this.repo.findActivePublicBanners(query.placement, tx);

      return rows.map((row) => {
        const desktopUrl = this.storage.getPublicUrl(row.desktopAsset.storageKey);
        const desktopImage = toPublicImage(row.desktopAsset, desktopUrl);

        let mobileImage = null;
        if (row.mobileAsset) {
          const mobileUrl = this.storage.getPublicUrl(row.mobileAsset.storageKey);
          mobileImage = toPublicImage(row.mobileAsset, mobileUrl);
        }

        return toPublicBannerCard(row.banner, desktopImage, mobileImage);
      });
    });
  }

  /* ==========================================================================
     Admin Banners Management
     ========================================================================== */

  /** Lấy danh sách banner phân trang cho Admin */
  async getAdminBanners(
    query: QueryAdminBannersDto,
    userId: string,
  ): Promise<PaginatedResult<AdminBannerSummary>> {
    return this.txManager.runAsAdmin(userId, async (tx) => {
      const { items: rows, total } = await this.repo.findAdminBanners(query, tx);
      const items = rows.map((row) =>
        toAdminBannerSummary(
          row.banner,
          toPublicImage(row.desktopAsset, this.storage.getPublicUrl(row.desktopAsset.storageKey)),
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

  /** Chi tiết banner cho Admin */
  async getAdminBannerById(id: string, userId: string): Promise<AdminBannerDetail> {
    return this.txManager.runAsAdmin(userId, async (tx) => {
      return this.getAdminBannerDetailInTx(id, tx);
    });
  }

  /** Tạo mới banner (DRAFT) */
  async createBanner(dto: CreateBannerDto, userId: string): Promise<AdminBannerDetail> {
    return this.txManager.runAsAdmin(userId, async (tx) => {
      // Xác thực ảnh desktop và mobile phải là ảnh PUBLIC/PUBLISHED
      const imageIds = [dto.desktopAssetId];
      if (dto.mobileAssetId) imageIds.push(dto.mobileAssetId);
      await this.mediaService.requirePublicImages(imageIds, tx);

      // Xác thực CTA đích đến nếu có
      if (dto.cta) {
        await this.validateBannerTarget(dto.cta, tx);
      }

      const created = await this.repo.createBanner(dto, tx);

      await this.repo.auditMutation(
        userId,
        created.id,
        'CREATE_BANNER',
        { title: created.title },
        tx,
      );

      return this.getAdminBannerDetailInTx(created.id, tx);
    });
  }

  /** Cập nhật banner (Khi ở DRAFT) */
  async updateBanner(id: string, dto: UpdateBannerDto, userId: string): Promise<AdminBannerDetail> {
    return this.txManager.runAsAdmin(userId, async (tx) => {
      const existing = await this.repo.lockBanner(id, tx);
      if (!existing) {
        throw new BannerNotFoundError(id);
      }

      if (existing.status !== 'DRAFT') {
        throw new BannerInvalidStateError('Cập nhật banner', existing.status);
      }

      // Kiểm tra chéo lịch
      const effectiveStartsAt =
        dto.startsAt !== undefined ? new Date(dto.startsAt) : existing.startsAt;
      const effectiveEndsAt =
        dto.endsAt !== undefined ? (dto.endsAt ? new Date(dto.endsAt) : null) : existing.endsAt;
      if (effectiveEndsAt && effectiveEndsAt <= effectiveStartsAt) {
        throw new BannerScheduleInvalidError();
      }

      // Xác thực ảnh mới nếu có đổi
      const newImageIds: string[] = [];
      if (dto.desktopAssetId) newImageIds.push(dto.desktopAssetId);
      if (dto.mobileAssetId) newImageIds.push(dto.mobileAssetId);
      if (newImageIds.length > 0) {
        await this.mediaService.requirePublicImages(newImageIds, tx);
      }

      // Xác thực CTA nếu có
      if (dto.cta) {
        await this.validateBannerTarget(dto.cta, tx);
      }

      await this.repo.updateBanner(id, dto, tx);

      await this.repo.auditMutation(
        userId,
        id,
        'UPDATE_BANNER',
        {
          title: dto.title,
          description: dto.description,
          sortOrder: dto.sortOrder,
        },
        tx,
      );

      return this.getAdminBannerDetailInTx(id, tx);
    });
  }

  /** Lưu kho banner (ARCHIVED) */
  async archiveBanner(id: string, userId: string): Promise<void> {
    return this.txManager.runAsAdmin(userId, async (tx) => {
      const existing = await this.repo.lockBanner(id, tx);
      if (!existing) {
        throw new BannerNotFoundError(id);
      }

      await this.repo.archiveBanner(id, tx);

      await this.repo.auditMutation(userId, id, 'ARCHIVE_BANNER', null, tx);
    });
  }

  /** Xuất bản banner (PUBLISHED) */
  async publishBanner(id: string, userId: string): Promise<AdminBannerDetail> {
    return this.txManager.runAsAdmin(userId, async (tx) => {
      const existing = await this.repo.lockBanner(id, tx);
      if (!existing) {
        throw new BannerNotFoundError(id);
      }

      if (existing.status !== 'DRAFT') {
        throw new BannerInvalidStateError('Xuất bản banner', existing.status);
      }

      // Xác minh ảnh hợp lệ
      const imageIds = [existing.desktopAssetId];
      if (existing.mobileAssetId) imageIds.push(existing.mobileAssetId);
      await this.mediaService.requirePublicImages(imageIds, tx);

      // Xác minh target đích đến
      if (existing.targetType && existing.targetValue) {
        const isTargetValid = await this.verifyTargetEligibility(
          existing.targetType,
          existing.targetValue,
          tx,
        );
        if (!isTargetValid) {
          throw new BannerPublicationFailedError(
            'Đích đến CTA của banner chưa sẵn sàng hoặc không còn công khai',
          );
        }
      }

      await this.repo.setBannerPublication(id, 'PUBLISHED', new Date(), tx);

      await this.repo.auditMutation(userId, id, 'PUBLISH_BANNER', null, tx);

      return this.getAdminBannerDetailInTx(id, tx);
    });
  }

  /** Rút xuất bản banner về DRAFT */
  async unpublishBanner(id: string, userId: string): Promise<AdminBannerDetail> {
    return this.txManager.runAsAdmin(userId, async (tx) => {
      const existing = await this.repo.lockBanner(id, tx);
      if (!existing) {
        throw new BannerNotFoundError(id);
      }

      if (existing.status !== 'PUBLISHED') {
        throw new BannerInvalidStateError('Rút xuất bản banner', existing.status);
      }

      await this.repo.setBannerPublication(id, 'DRAFT', null, tx);

      await this.repo.auditMutation(userId, id, 'UNPUBLISH_BANNER', null, tx);

      return this.getAdminBannerDetailInTx(id, tx);
    });
  }

  /* ==========================================================================
     Internal Target Verification Helpers
     ========================================================================== */

  private async getAdminBannerDetailInTx(id: string, tx: Tx): Promise<AdminBannerDetail> {
    const row = await this.repo.findBannerById(id, tx);
    if (!row) {
      throw new BannerNotFoundError(id);
    }

    const desktopUrl = this.storage.getPublicUrl(row.desktopAsset.storageKey);
    const desktopImage = toPublicImage(row.desktopAsset, desktopUrl);

    let mobileImage = null;
    if (row.mobileAsset) {
      const mobileUrl = this.storage.getPublicUrl(row.mobileAsset.storageKey);
      mobileImage = toPublicImage(row.mobileAsset, mobileUrl);
    }

    return toAdminBannerDetail(row.banner, desktopImage, mobileImage);
  }

  private async validateBannerTarget(cta: BannerTarget, tx: Tx): Promise<void> {
    switch (cta.type) {
      case 'PRODUCT': {
        const isPublic = await this.repo.checkProductIsPublic(cta.productSlug, tx);
        if (!isPublic) {
          throw new BannerTargetInvalidError(
            `Sản phẩm "${cta.productSlug}" không tồn tại hoặc chưa xuất bản`,
          );
        }
        break;
      }
      case 'VENDOR': {
        const ven = await this.repo.findVendorBySlug(cta.vendorSlug, tx);
        if (!ven?.isActive || ven.operationalStatus !== 'READY_FOR_SALE') {
          throw new BannerTargetInvalidError(
            `Nhà cung cấp "${cta.vendorSlug}" không tồn tại hoặc chưa sẵn sàng kinh doanh`,
          );
        }
        break;
      }
      case 'STORY': {
        const isPublic = await this.repo.checkStoryIsPublic(cta.storySlug, tx);
        if (!isPublic) {
          throw new BannerTargetInvalidError(
            `Câu chuyện "${cta.storySlug}" không tồn tại hoặc chưa xuất bản`,
          );
        }
        break;
      }
      case 'CATEGORY': {
        const isPublic = await this.repo.checkCategoryIsPublic(cta.categorySlug, tx);
        if (!isPublic) {
          throw new BannerTargetInvalidError(
            `Danh mục "${cta.categorySlug}" không tồn tại hoặc chưa kích hoạt`,
          );
        }
        break;
      }
      case 'CATALOG': {
        if (cta.categorySlug) {
          const isCatPublic = await this.repo.checkCategoryIsPublic(cta.categorySlug, tx);
          if (!isCatPublic) {
            throw new BannerTargetInvalidError(
              `Danh mục "${cta.categorySlug}" không tồn tại hoặc chưa kích hoạt`,
            );
          }
        }
        let resolvedRegionId: string | null = null;
        if (cta.regionCode) {
          const reg = await this.repo.findRegionByCode(cta.regionCode, tx);
          if (!reg?.isActive) {
            throw new BannerTargetInvalidError(
              `Vùng miền "${cta.regionCode}" không tồn tại hoặc chưa kích hoạt`,
            );
          }
          resolvedRegionId = reg.id;
        }
        if (cta.provinceCode) {
          const prov = await this.repo.findProvinceByCode(cta.provinceCode, tx);
          if (!prov?.isActive) {
            throw new BannerTargetInvalidError(
              `Tỉnh/thành phố "${cta.provinceCode}" không tồn tại hoặc chưa kích hoạt`,
            );
          }
          if (resolvedRegionId && prov.regionId !== resolvedRegionId) {
            throw new BannerTargetInvalidError(
              `Tỉnh "${cta.provinceCode}" không thuộc vùng "${cta.regionCode ?? ''}"`,
            );
          }
        }
        break;
      }
    }
  }

  private async verifyTargetEligibility(
    targetType: string,
    targetValue: BannerTargetValue,
    tx: Tx,
  ): Promise<boolean> {
    switch (targetType) {
      case 'PRODUCT': {
        if (!targetValue.productSlug) return false;
        return await this.repo.checkProductIsPublic(targetValue.productSlug, tx);
      }
      case 'VENDOR': {
        if (!targetValue.vendorSlug) return false;
        const row = await this.repo.findVendorBySlug(targetValue.vendorSlug, tx);
        return Boolean(row?.isActive && row.operationalStatus === 'READY_FOR_SALE');
      }
      case 'STORY': {
        if (!targetValue.storySlug) return false;
        return await this.repo.checkStoryIsPublic(targetValue.storySlug, tx);
      }
      case 'CATEGORY': {
        if (!targetValue.categorySlug) return false;
        return await this.repo.checkCategoryIsPublic(targetValue.categorySlug, tx);
      }
      case 'CATALOG': {
        if (targetValue.categorySlug) {
          const isCatPublic = await this.repo.checkCategoryIsPublic(targetValue.categorySlug, tx);
          if (!isCatPublic) return false;
        }
        let resolvedRegionId: string | null = null;
        if (targetValue.regionCode) {
          const reg = await this.repo.findRegionByCode(targetValue.regionCode, tx);
          if (!reg?.isActive) return false;
          resolvedRegionId = reg.id;
        }
        if (targetValue.provinceCode) {
          const prov = await this.repo.findProvinceByCode(targetValue.provinceCode, tx);
          if (!prov?.isActive) return false;
          if (resolvedRegionId && prov.regionId !== resolvedRegionId) return false;
        }
        return true;
      }
      default:
        return false;
    }
  }
}
