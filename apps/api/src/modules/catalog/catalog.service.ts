import { Inject, Injectable } from '@nestjs/common';

import { TransactionManager } from '@/core/database/transaction.manager.js';
import {
  STORAGE_PROVIDER,
  type StorageProvider,
} from '@/integrations/storage/storage.interface.js';

import {
  toAdminCategoryResponse,
  toCategorySummary,
  toProvinceSummary,
  toRegionSummary,
  type AdminCategoryResponse,
  type CategorySummary,
  type ProvinceSummary,
  type RegionSummary,
} from './catalog.mapper.js';
import { CatalogRepository } from './catalog.repository.js';
import { type CreateCategoryDto } from './dto/create-category.dto.js';
import { type UpdateCategoryDto } from './dto/update-category.dto.js';
import {
  CategoryCyclicDependencyError,
  CategoryHasChildrenError,
  CategoryNotFoundError,
  CategorySlugConflictError,
} from './errors/catalog.errors.js';

@Injectable()
export class CatalogService {
  constructor(
    @Inject(CatalogRepository) private readonly repo: CatalogRepository,
    @Inject(TransactionManager) private readonly txManager: TransactionManager,
    @Inject(STORAGE_PROVIDER) private readonly storage: StorageProvider,
  ) {}

  /** Lấy danh mục hiển thị public trên trang chủ */
  async getPublicCategories(): Promise<CategorySummary[]> {
    return this.txManager.runAsPublic(async (tx) => {
      const rows = await this.repo.findPublicCategories(tx);
      return rows.map((r) => {
        const publicUrl = r.mediaAsset
          ? this.storage.getPublicUrl(r.mediaAsset.storageKey)
          : undefined;
        return toCategorySummary(r.category, r.mediaAsset, publicUrl);
      });
    });
  }

  /** Lấy danh sách vùng miền public */
  async getPublicRegions(): Promise<RegionSummary[]> {
    return this.txManager.runAsPublic(async (tx) => {
      const rows = await this.repo.findPublicRegions(tx);
      return rows.map(toRegionSummary);
    });
  }

  /** Lấy danh sách 63 tỉnh/thành public */
  async getPublicProvinces(regionCode?: string): Promise<ProvinceSummary[]> {
    return this.txManager.runAsPublic(async (tx) => {
      const rows = await this.repo.findPublicProvinces(regionCode, tx);
      return rows.map((r) => toProvinceSummary(r.province, r.regionCode));
    });
  }

  /** Admin lấy toàn bộ danh mục */
  async getCategoriesForAdmin(userId: string): Promise<AdminCategoryResponse[]> {
    return this.txManager.runAsAdmin(userId, async (tx) => {
      const rows = await this.repo.findAllCategoriesForAdmin(tx);
      return rows.map((r) => {
        const publicUrl = r.mediaAsset
          ? this.storage.getPublicUrl(r.mediaAsset.storageKey)
          : undefined;
        return toAdminCategoryResponse(r.category, r.mediaAsset, publicUrl);
      });
    });
  }

  /** Admin lấy chi tiết danh mục */
  async getCategoryByIdForAdmin(id: string, userId: string): Promise<AdminCategoryResponse> {
    return this.txManager.runAsAdmin(userId, async (tx) => {
      const row = await this.repo.findById(id, tx);
      if (!row) {
        throw new CategoryNotFoundError(id);
      }
      const publicUrl = row.mediaAsset
        ? this.storage.getPublicUrl(row.mediaAsset.storageKey)
        : undefined;
      return toAdminCategoryResponse(row.category, row.mediaAsset, publicUrl);
    });
  }

  /** Admin tạo mới danh mục */
  async createCategory(userId: string, dto: CreateCategoryDto): Promise<AdminCategoryResponse> {
    return this.txManager.runAsAdmin(userId, async (tx) => {
      // 1. Kiểm tra trùng slug
      const existing = await this.repo.findBySlug(dto.slug, tx);
      if (existing) {
        throw new CategorySlugConflictError(dto.slug);
      }
      // 2. Kiểm tra parentId tồn tại nếu có truyền
      if (dto.parentId) {
        const parent = await this.repo.findById(dto.parentId, tx);
        if (!parent) {
          throw new CategoryNotFoundError(dto.parentId);
        }
      }
      const inserted = await this.repo.insertCategory(dto, tx);
      const row = await this.repo.findById(inserted.id, tx);
      const publicUrl = row?.mediaAsset
        ? this.storage.getPublicUrl(row.mediaAsset.storageKey)
        : undefined;
      return toAdminCategoryResponse(inserted, row?.mediaAsset, publicUrl);
    });
  }

  /** Admin cập nhật danh mục */
  async updateCategory(
    id: string,
    userId: string,
    dto: UpdateCategoryDto,
  ): Promise<AdminCategoryResponse> {
    return this.txManager.runAsAdmin(userId, async (tx) => {
      const current = await this.repo.findById(id, tx);
      if (!current) {
        throw new CategoryNotFoundError(id);
      }
      // 1. Kiểm tra trùng slug nếu có đổi slug
      if (dto.slug && dto.slug !== current.category.slug) {
        const existing = await this.repo.findBySlug(dto.slug, tx);
        if (existing) {
          throw new CategorySlugConflictError(dto.slug);
        }
      }
      // 2. Chặn tự chọn chính mình làm cha hoặc tạo vòng lặp
      if (dto.parentId) {
        if (dto.parentId === id) {
          throw new CategoryCyclicDependencyError();
        }
        const parent = await this.repo.findById(dto.parentId, tx);
        if (!parent) {
          throw new CategoryNotFoundError(dto.parentId);
        }
      }
      const updated = await this.repo.updateCategory(id, dto, tx);
      if (!updated) {
        throw new CategoryNotFoundError(id);
      }
      const row = await this.repo.findById(id, tx);
      const publicUrl = row?.mediaAsset
        ? this.storage.getPublicUrl(row.mediaAsset.storageKey)
        : undefined;
      return toAdminCategoryResponse(updated, row?.mediaAsset, publicUrl);
    });
  }

  /** Admin xóa mềm danh mục */
  async deleteCategory(id: string, userId: string): Promise<void> {
    await this.txManager.runAsAdmin(userId, async (tx) => {
      const current = await this.repo.findById(id, tx);
      if (!current) {
        throw new CategoryNotFoundError(id);
      }
      // Không cho xóa nếu danh mục này đang có danh mục con
      const childrenCount = await this.repo.countActiveChildren(id, tx);
      if (childrenCount > 0) {
        throw new CategoryHasChildrenError();
      }
      await this.repo.softDeleteCategory(id, tx);
    });
  }
}
