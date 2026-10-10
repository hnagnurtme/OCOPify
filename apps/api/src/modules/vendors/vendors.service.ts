import { Inject, Injectable } from '@nestjs/common';

import type { PaginationMeta } from '@repo/shared-types';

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
  type UpdateVendorFeaturedDto,
  type UpdateVendorOperationDto,
  type UpdateVendorProfileDto,
} from './dto/index.js';
import { VendorNotFoundError } from './errors/vendor.errors.js';
import {
  toAdminVendorDetail,
  toVendorCard,
  type AdminVendorDetail,
  type VendorCard,
  type VendorQueryResult,
} from './vendor.mapper.js';
import { VendorsRepository } from './vendors.repository.js';

export interface PaginatedResult<T> {
  items: T[];
  meta: PaginationMeta;
}

@Injectable()
export class VendorsService {
  constructor(
    @Inject(VendorsRepository) private readonly repo: VendorsRepository,
    @Inject(TransactionManager) private readonly txManager: TransactionManager,
    @Inject(STORAGE_PROVIDER) private readonly storage: StorageProvider,
    @Inject(MediaService) private readonly media: MediaService,
  ) {}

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
    return this.txManager.runAsAdmin(userId, async (tx) => {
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
    return this.txManager.runAsAdmin(userId, async (tx) => {
      await this.repo.lock(id, tx);
      const current = await this.repo.findById(id, tx);
      if (!current) {
        throw new VendorNotFoundError(id);
      }
      if (dto.operationalStatus === 'READY_FOR_SALE') {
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
    return this.txManager.runAsAdmin(userId, async (tx) => {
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
}
