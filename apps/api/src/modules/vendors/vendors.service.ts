import { Inject, Injectable } from '@nestjs/common';

import type { PaginationMeta } from '@repo/shared-types';

import { CACHE_NAMESPACE, CacheService, type Cacheable } from '@/core/cache/index.js';
import type { Tx } from '@/core/database/drizzle.module.js';
import { TransactionManager } from '@/core/database/transaction.manager.js';
import { ResourceConflictError } from '@/core/errors/app.error.js';
import {
  STORAGE_PROVIDER,
  type StorageProvider,
} from '@/integrations/storage/storage.interface.js';
import { MediaService } from '@/modules/media/index.js';

import {
  type QueryAdminVendorsDto,
  type QueryPublicVendorsDto,
  type QueryVendorCollectionDetailDto,
  type QueryVendorCollectionsDto,
  type UpdateVendorFeaturedDto,
  type UpdateVendorOperationDto,
  type UpdateVendorProfileDto,
} from './dto/index.js';
import {
  VendorCollectionNotFoundError,
  VendorNotFoundError,
  VendorSuspendedError,
} from './errors/vendor.errors.js';
import {
  toAdminVendorDetail,
  toVendorCard,
  toVendorCollectionItem,
  toVendorStory,
  toVendorVoucher,
  type AdminVendorDetail,
  type VendorCard,
  type VendorCollectionDetail,
  type VendorCollectionItem,
  type VendorQueryResult,
  type VendorStory,
  type VendorVoucher,
} from './vendor.mapper.js';
import { VendorsRepository } from './vendors.repository.js';

export interface PaginatedResult<T> {
  items: T[];
  meta: PaginationMeta;
}

/**
 * Every field of `QueryPublicVendorsDto`, in a fixed order, as a cache key.
 *
 * Destructured rather than hashed as an object, for the same reason as
 * `publicProductsCacheKey`: a filter added to the schema but not to this list
 * would make two different result sets share one key, and destructuring turns
 * that omission into a compile error.
 */
function publicVendorsCacheKey(dto: QueryPublicVendorsDto): Cacheable[] {
  const { page, limit, isFeatured, provinceCode, search } = dto;

  return [page, limit, isFeatured ?? null, provinceCode ?? null, search ?? null];
}

@Injectable()
export class VendorsService {
  constructor(
    @Inject(VendorsRepository) private readonly repo: VendorsRepository,
    @Inject(TransactionManager) private readonly txManager: TransactionManager,
    @Inject(STORAGE_PROVIDER) private readonly storage: StorageProvider,
    @Inject(MediaService) private readonly media: MediaService,
    @Inject(CacheService) private readonly cache: CacheService,
  ) {}

  /**
   * An admin write on a shop, followed by retiring the cached catalog.
   *
   * A shop's operational status is one of the conditions inside
   * `catalog_product_is_public`, and its name and logo are printed on every
   * product card, so a write here can change what any cached listing should
   * say — not only the shop's own entry. Same contract as
   * `ProductsService.runAsAdminThenInvalidate`: after the commit, never inside.
   */
  private async runAsAdminThenInvalidate<T>(
    userId: string,
    fn: (tx: Tx) => Promise<T>,
  ): Promise<T> {
    const result = await this.txManager.runAsAdmin(userId, fn);
    await this.cache.invalidateCatalog();
    return result;
  }

  private resolveUrls(row: VendorQueryResult): {
    logoUrl?: string | undefined;
    coverUrl?: string | undefined;
  } {
    const logoUrl =
      row.logoAsset?.visibility === 'PUBLIC' && row.logoAsset.status === 'PUBLISHED'
        ? this.storage.getPublicUrl(row.logoAsset.storageKey)
        : undefined;
    const coverUrl =
      row.coverAsset?.visibility === 'PUBLIC' && row.coverAsset.status === 'PUBLISHED'
        ? this.storage.getPublicUrl(row.coverAsset.storageKey)
        : undefined;
    return { logoUrl, coverUrl };
  }

  /** Lấy danh sách Vendor công khai trên trang chủ (StoreFront) */
  async getPublicVendors(dto: QueryPublicVendorsDto): Promise<PaginatedResult<VendorCard>> {
    return this.cache.getOrSet(CACHE_NAMESPACE.publicVendors, publicVendorsCacheKey(dto), () =>
      this.loadPublicVendors(dto),
    );
  }

  private async loadPublicVendors(
    dto: QueryPublicVendorsDto,
  ): Promise<PaginatedResult<VendorCard>> {
    return this.txManager.runAsPublic(async (tx) => {
      const { items, total } = await this.repo.findPublicVendors(dto, tx);
      const data = items.map((row) => {
        const { logoUrl, coverUrl } = this.resolveUrls(row);
        return toVendorCard(row, logoUrl, coverUrl);
      });
      return {
        items: data,
        meta: {
          page: dto.page,
          limit: dto.limit,
          total,
          totalPages: total === 0 ? 0 : Math.ceil(total / dto.limit),
        },
      };
    });
  }

  /** Xem chi tiết gian hàng HTX theo Slug (Storefront) */
  async getPublicVendorBySlug(slug: string): Promise<VendorCard> {
    return this.cache.getOrSet(CACHE_NAMESPACE.publicVendorDetail, [slug], () =>
      this.loadPublicVendorBySlug(slug),
    );
  }

  private async loadPublicVendorBySlug(slug: string): Promise<VendorCard> {
    return this.txManager.runAsPublic(async (tx) => {
      const row = await this.repo.findPublicBySlug(slug, tx);
      if (!row) {
        throw new VendorNotFoundError(slug);
      }
      const { logoUrl, coverUrl } = this.resolveUrls(row);
      return toVendorCard(row, logoUrl, coverUrl);
    });
  }

  /** Admin tìm kiếm và quản lý danh sách HTX */
  async getVendorsForAdmin(
    dto: QueryAdminVendorsDto,
    userId: string,
  ): Promise<PaginatedResult<AdminVendorDetail>> {
    return this.txManager.runAsAdmin(userId, async (tx) => {
      const { items, total } = await this.repo.findAllForAdmin(dto, tx);
      const data = items.map((row) => {
        const { logoUrl, coverUrl } = this.resolveUrls(row);
        return toAdminVendorDetail(row, logoUrl, coverUrl);
      });
      return {
        items: data,
        meta: {
          page: dto.page,
          limit: dto.limit,
          total,
          totalPages: total === 0 ? 0 : Math.ceil(total / dto.limit),
        },
      };
    });
  }

  /** Admin lấy chi tiết một HTX */
  async getVendorByIdForAdmin(id: string, userId: string): Promise<AdminVendorDetail> {
    return this.txManager.runAsAdmin(userId, async (tx) => {
      const row = await this.repo.findById(id, tx);
      if (!row) {
        throw new VendorNotFoundError(id);
      }
      const { logoUrl, coverUrl } = this.resolveUrls(row);
      return toAdminVendorDetail(row, logoUrl, coverUrl);
    });
  }

  /** Admin cập nhật hồ sơ hiển thị HTX */
  async updateProfile(
    id: string,
    userId: string,
    dto: UpdateVendorProfileDto,
  ): Promise<AdminVendorDetail> {
    return this.runAsAdminThenInvalidate(userId, async (tx) => {
      await this.repo.lock(id, tx);
      const current = await this.repo.findById(id, tx);
      if (!current) {
        throw new VendorNotFoundError(id);
      }
      if (current.vendor.operationalStatus === 'READY_FOR_SALE') {
        const provinceId =
          dto.provinceId === undefined ? current.vendor.provinceId : dto.provinceId;
        const logoAssetId =
          dto.logoAssetId === undefined ? current.vendor.logoAssetId : dto.logoAssetId;
        const coverAssetId =
          dto.coverAssetId === undefined ? current.vendor.coverAssetId : dto.coverAssetId;
        const description =
          dto.description === undefined ? current.vendor.description : dto.description;
        if (!provinceId || !logoAssetId || !coverAssetId || !description?.trim()) {
          throw new ResourceConflictError(
            'Chuyển vendor OFFLINE trước khi bỏ thông tin hồ sơ bắt buộc',
          );
        }
      }
      const assets = [dto.logoAssetId, dto.coverAssetId].filter(
        (id): id is string => typeof id === 'string',
      );
      await this.media.requirePublicImages(assets, tx);
      if (dto.provinceId && !(await this.repo.isProvinceActive(dto.provinceId, tx)))
        throw new ResourceConflictError('Địa phương không hoạt động');
      await this.repo.updateProfile(id, dto, tx);
      await this.repo.audit(userId, id, 'VENDOR_PROFILE_UPDATED', tx);
      const updatedRow = await this.repo.findById(id, tx);
      if (!updatedRow) throw new VendorNotFoundError(id);
      const { logoUrl, coverUrl } = this.resolveUrls(updatedRow);
      return toAdminVendorDetail(updatedRow, logoUrl, coverUrl);
    });
  }

  /** Admin cập nhật trạng thái vận hành */
  async updateOperation(
    id: string,
    userId: string,
    dto: UpdateVendorOperationDto,
  ): Promise<AdminVendorDetail> {
    return this.runAsAdminThenInvalidate(userId, async (tx) => {
      await this.repo.lock(id, tx);
      const current = await this.repo.findById(id, tx);
      if (!current) {
        throw new VendorNotFoundError(id);
      }
      if (dto.operationalStatus === 'READY_FOR_SALE') {
        // A suspension (Q32) outlives the OFFLINE status it set: only lifting it,
        // not this endpoint, may put the vendor back on sale.
        const suspension = await this.repo.findOpenSuspension(id, tx);
        if (suspension) {
          throw new VendorSuspendedError(id, suspension.minLiftedAt);
        }
        const vendor = current.vendor;
        if (
          !(dto.isActive ?? vendor.isActive) ||
          !(await this.repo.hasAcceptedApplication(id, tx)) ||
          !vendor.displayName?.trim() ||
          !vendor.description?.trim() ||
          !vendor.provinceId ||
          !vendor.logoAssetId ||
          !vendor.coverAssetId ||
          !(await this.repo.isProvinceActive(vendor.provinceId, tx))
        ) {
          throw new ResourceConflictError(
            'Vendor cần hồ sơ onboarding ACCEPTED, active, tên hiển thị, mô tả, logo, cover và địa phương hoạt động trước khi READY_FOR_SALE',
          );
        }
        await this.media.requirePublicImages([vendor.logoAssetId, vendor.coverAssetId], tx);
      }
      await this.repo.updateOperation(id, dto, tx);
      await this.repo.audit(userId, id, 'VENDOR_OPERATION_UPDATED', tx);
      const updatedRow = await this.repo.findById(id, tx);
      if (!updatedRow) throw new VendorNotFoundError(id);
      const { logoUrl, coverUrl } = this.resolveUrls(updatedRow);
      return toAdminVendorDetail(updatedRow, logoUrl, coverUrl);
    });
  }

  /** Admin bật/tắt HTX tiêu biểu trên trang chủ */
  async updateFeatured(
    id: string,
    userId: string,
    dto: UpdateVendorFeaturedDto,
  ): Promise<AdminVendorDetail> {
    return this.runAsAdminThenInvalidate(userId, async (tx) => {
      await this.repo.lock(id, tx);
      const current = await this.repo.findById(id, tx);
      if (!current) {
        throw new VendorNotFoundError(id);
      }
      await this.repo.updateFeatured(id, dto, tx);
      await this.repo.audit(userId, id, 'VENDOR_FEATURED_UPDATED', tx);
      const updatedRow = await this.repo.findById(id, tx);
      if (!updatedRow) throw new VendorNotFoundError(id);
      const { logoUrl, coverUrl } = this.resolveUrls(updatedRow);
      return toAdminVendorDetail(updatedRow, logoUrl, coverUrl);
    });
  }

  /** Lấy danh sách Voucher độc quyền của Shop */
  async getVendorVouchers(slug: string): Promise<VendorVoucher[]> {
    return this.txManager.runAsPublic(async (tx) => {
      const rows = await this.repo.findActiveVouchersByVendorSlug(slug, tx);
      return rows.map(toVendorVoucher);
    });
  }

  /** Lấy danh sách bộ sưu tập của Shop */
  async getVendorCollections(
    slug: string,
    query: QueryVendorCollectionsDto,
  ): Promise<PaginatedResult<VendorCollectionItem>> {
    return this.txManager.runAsPublic(async (tx) => {
      const { items, total } = await this.repo.findCollectionsByVendorSlug(
        slug,
        query.page,
        query.limit,
        tx,
      );
      const data = items.map((row) => {
        const coverUrl =
          row.coverAsset?.visibility === 'PUBLIC' && row.coverAsset.status === 'PUBLISHED'
            ? this.storage.getPublicUrl(row.coverAsset.storageKey)
            : undefined;
        const previewThumbnails = row.previewThumbnailKeys.map((key) =>
          this.storage.getPublicUrl(key),
        );
        return toVendorCollectionItem(
          row.collection,
          row.productCount,
          previewThumbnails,
          row.coverAsset,
          coverUrl,
        );
      });
      return {
        items: data,
        meta: {
          page: query.page,
          limit: query.limit,
          total,
          totalPages: total === 0 ? 0 : Math.ceil(total / query.limit),
        },
      };
    });
  }

  /** Lấy chi tiết bộ sưu tập, danh sách sản phẩm và các bộ sưu tập khác */
  async getVendorCollectionDetail(
    slug: string,
    collectionSlug: string,
    query: QueryVendorCollectionDetailDto,
  ): Promise<VendorCollectionDetail> {
    return this.txManager.runAsPublic(async (tx) => {
      const result = await this.repo.findCollectionDetail(
        slug,
        collectionSlug,
        query.page,
        query.limit,
        tx,
      );
      if (!result) {
        throw new VendorCollectionNotFoundError(collectionSlug);
      }
      const coverUrl =
        result.coverAsset?.visibility === 'PUBLIC' && result.coverAsset.status === 'PUBLISHED'
          ? this.storage.getPublicUrl(result.coverAsset.storageKey)
          : undefined;

      const products = result.productRows.map((row) => {
        const thumbUrl =
          row.thumbnailAsset?.visibility === 'PUBLIC' && row.thumbnailAsset.status === 'PUBLISHED'
            ? this.storage.getPublicUrl(row.thumbnailAsset.storageKey)
            : undefined;
        return {
          id: row.product.id,
          slug: row.product.slug,
          name: row.product.name,
          thumbnail:
            row.thumbnailAsset && thumbUrl
              ? {
                  url: thumbUrl,
                  altText: row.product.name,
                  width: row.thumbnailAsset.width,
                  height: row.thumbnailAsset.height,
                }
              : null,
          priceMinor: Number(row.defaultVariant.priceMinor),
          ratingAverage: row.ratingAverage,
          ratingCount: row.ratingCount,
          soldCount: row.soldCount,
          ocopStarRating: row.currentCertification.starRating as 3 | 4 | 5,
          provinceName: row.province?.name ?? null,
        };
      });

      const otherCollections = result.otherCollections.map((c) => {
        const otherCoverUrl =
          c.coverAsset?.visibility === 'PUBLIC' && c.coverAsset.status === 'PUBLISHED'
            ? this.storage.getPublicUrl(c.coverAsset.storageKey)
            : undefined;
        return {
          id: c.collection.id,
          slug: c.collection.slug,
          title: c.collection.title,
          productCount: c.productCount,
          cover:
            c.coverAsset && otherCoverUrl
              ? {
                  url: otherCoverUrl,
                  altText: c.collection.title,
                  width: c.coverAsset.width,
                  height: c.coverAsset.height,
                }
              : null,
        };
      });

      return {
        id: result.collection.id,
        slug: result.collection.slug,
        title: result.collection.title,
        description: result.collection.description,
        cover:
          result.coverAsset && coverUrl
            ? {
                url: coverUrl,
                altText: result.collection.title,
                width: result.coverAsset.width,
                height: result.coverAsset.height,
              }
            : null,
        productCount: result.productCount,
        vendor: {
          id: result.vendor.id,
          slug: result.vendor.slug,
          displayName: result.vendor.displayName ?? result.vendor.name,
        },
        products,
        productsMeta: {
          page: query.page,
          limit: query.limit,
          total: result.productsTotal,
          totalPages:
            result.productsTotal === 0 ? 0 : Math.ceil(result.productsTotal / query.limit),
        },
        otherCollections,
      };
    });
  }

  /** Lấy câu chuyện nhà vườn của HTX */
  async getVendorStory(slug: string): Promise<VendorStory | null> {
    return this.txManager.runAsPublic(async (tx) => {
      const result = await this.repo.findVendorStory(slug, tx);
      if (!result) throw new VendorNotFoundError(slug);
      const coverUrl =
        result.coverAsset?.visibility === 'PUBLIC' && result.coverAsset.status === 'PUBLISHED'
          ? this.storage.getPublicUrl(result.coverAsset.storageKey)
          : undefined;
      return toVendorStory(result.story, result.vendor, result.coverAsset, coverUrl);
    });
  }

  /** Lấy danh mục có sản phẩm thuộc HTX / Vendor */
  async getVendorCategories(
    slug: string,
  ): Promise<{ id: string; name: string; slug: string; productCount: number }[]> {
    return this.txManager.runAsPublic(async (tx) => {
      const vendor = await this.repo.findPublicBySlug(slug, tx);
      if (!vendor) throw new VendorNotFoundError(slug);
      return this.repo.findCategoriesByVendorSlug(slug, tx);
    });
  }
}
