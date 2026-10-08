import { Inject, Injectable } from '@nestjs/common';

import { TransactionManager } from '@/core/database/transaction.manager.js';
import {
  STORAGE_PROVIDER,
  type StorageProvider,
} from '@/integrations/storage/storage.interface.js';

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
  data: T[];
  meta: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
}

@Injectable()
export class VendorsService {
  constructor(
    @Inject(VendorsRepository) private readonly repo: VendorsRepository,
    @Inject(TransactionManager) private readonly txManager: TransactionManager,
    @Inject(STORAGE_PROVIDER) private readonly storage: StorageProvider,
  ) {}

  private resolveUrls(row: VendorQueryResult): {
    logoUrl?: string | undefined;
    coverUrl?: string | undefined;
  } {
    const logoUrl = row.logoAsset ? this.storage.getPublicUrl(row.logoAsset.storageKey) : undefined;
    const coverUrl = row.coverAsset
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
        data,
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
        data,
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
      const current = await this.repo.findById(id, tx);
      if (!current) {
        throw new VendorNotFoundError(id);
      }
      await this.repo.updateProfile(id, dto, tx);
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
      const current = await this.repo.findById(id, tx);
      if (!current) {
        throw new VendorNotFoundError(id);
      }
      await this.repo.updateOperation(id, dto, tx);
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
      const current = await this.repo.findById(id, tx);
      if (!current) {
        throw new VendorNotFoundError(id);
      }
      await this.repo.updateFeatured(id, dto, tx);
      const updatedRow = await this.repo.findById(id, tx);
      if (!updatedRow) throw new VendorNotFoundError(id);
      const { logoUrl, coverUrl } = this.resolveUrls(updatedRow);
      return toAdminVendorDetail(updatedRow, logoUrl, coverUrl);
    });
  }
}
