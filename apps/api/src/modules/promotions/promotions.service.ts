import { Inject, Injectable } from '@nestjs/common';

import type { PaginationMeta } from '@repo/shared-types';

import { type Tx } from '@/core/database/drizzle.module.js';
import { TransactionManager } from '@/core/database/transaction.manager.js';
import { ProductsService } from '@/modules/products/index.js';

import {
  type AddFlashSaleProductDto,
  type CreateFlashSaleDto,
  type QueryAdminFlashSalesDto,
  type QueryFlashSaleProductsDto,
  type UpdateFlashSaleDto,
  type UpdateFlashSaleProductDto,
} from './dto/index.js';
import {
  FlashSaleEntryLimitExceededError,
  FlashSaleInvalidDateRangeError,
  FlashSaleInvalidStateError,
  FlashSaleNotFoundError,
  FlashSaleOverlapError,
  FlashSalePriceInvalidError,
  FlashSaleProductDuplicateError,
  FlashSaleProductNotFoundError,
  FlashSalePublicationEligibilityError,
  FlashSaleSlugConflictError,
} from './errors/promotion.errors.js';
import {
  type AdminFlashSaleDetail,
  type AdminFlashSaleEntry,
  type AdminFlashSaleSummary,
  type FlashSaleProductCard,
  type PublicFlashSaleCampaign,
  toAdminFlashSaleDetail,
  toAdminFlashSaleEntry,
  toAdminFlashSaleSummary,
  toFlashSaleProductCard,
  toPublicCampaign,
} from './promotion.mapper.js';
import { PromotionsRepository } from './promotions.repository.js';

export interface PaginatedResult<T> {
  items: T[];
  meta: PaginationMeta;
}

function extractPgErrorCode(err: unknown): string | undefined {
  if (typeof err !== 'object' || err === null) {
    return undefined;
  }
  if ('code' in err && typeof err.code === 'string') {
    return err.code;
  }
  if (
    'cause' in err &&
    typeof err.cause === 'object' &&
    err.cause !== null &&
    'code' in err.cause &&
    typeof err.cause.code === 'string'
  ) {
    return err.cause.code;
  }
  return undefined;
}

@Injectable()
export class PromotionsService {
  constructor(
    @Inject(PromotionsRepository) private readonly repo: PromotionsRepository,
    @Inject(ProductsService) private readonly productsService: ProductsService,
    @Inject(TransactionManager) private readonly txManager: TransactionManager,
  ) {}

  /* ==========================================================================
     Public Storefront Methods
     ========================================================================== */

  /**
   * Lấy chiến dịch Flash Sale hiện tại đang diễn ra cho Storefront.
   */
  async getCurrentPublicCampaign(): Promise<PublicFlashSaleCampaign | null> {
    return this.txManager.runAsPublic(async (tx) => {
      const result = await this.repo.findCurrentPublicCampaign(tx);
      if (!result) {
        return null;
      }
      return toPublicCampaign(result.campaign, result.serverTime);
    });
  }

  /**
   * Lấy danh sách sản phẩm tham gia Flash Sale công khai theo ID chiến dịch.
   * Áp dụng Projection Pattern: Lấy card sản phẩm đạt chuẩn từ ProductsService.
   */
  async getPublicFlashSaleProducts(
    campaignId: string,
    query: QueryFlashSaleProductsDto,
  ): Promise<PaginatedResult<FlashSaleProductCard>> {
    return this.txManager.runAsPublic(async (tx) => {
      const campaign = await this.repo.findPublicCampaignById(campaignId, tx);
      if (!campaign) {
        throw new FlashSaleNotFoundError(campaignId);
      }

      const offset = (query.page - 1) * query.limit;
      const { items: entries, total } = await this.repo.getPublicProducts(
        campaignId,
        query.limit,
        offset,
        tx,
      );

      if (entries.length === 0) {
        return {
          items: [],
          meta: {
            page: query.page,
            limit: query.limit,
            total,
            totalPages: total === 0 ? 0 : Math.ceil(total / query.limit),
          },
        };
      }

      // Trích xuất danh sách variantId để tra cứu thông tin sản phẩm và biến thể
      const variantIds = entries.map((e) => e.variantId);
      const publicVariants = await this.productsService.getPublicVariantsByIds(variantIds, tx);
      const publicVariantsMap = new Map(publicVariants.map((item) => [item.variantId, item]));

      const items: FlashSaleProductCard[] = [];

      for (const entry of entries) {
        const found = publicVariantsMap.get(entry.variantId);
        // Nếu biến thể hoặc sản phẩm cha không còn đủ điều kiện công khai thì tự động ẩn khỏi danh sách
        if (!found) {
          continue;
        }

        const salePrice = Number(entry.priceMinor);
        const regularPrice = found.priceMinor;

        // Bỏ qua nếu giá flash sale không còn rẻ hơn giá niêm yết hiện tại
        if (salePrice >= regularPrice) {
          continue;
        }

        items.push(
          toFlashSaleProductCard(
            entry,
            {
              variantName: found.variantName,
              regularPriceMinor: found.priceMinor,
              currencyCode: found.currencyCode,
            },
            found.product,
          ),
        );
      }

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

  /* ==========================================================================
     Admin Flash Sale Campaigns Management
     ========================================================================== */

  /** Lấy danh sách chiến dịch phân trang cho Quản trị viên */
  async getAdminCampaigns(
    query: QueryAdminFlashSalesDto,
    userId: string,
  ): Promise<PaginatedResult<AdminFlashSaleSummary>> {
    return this.txManager.runAsAdmin(userId, async (tx) => {
      const { items: rows, total } = await this.repo.findAdminCampaigns(query, tx);

      const items = rows.map((r) => toAdminFlashSaleSummary(r.campaign, r.entryCount));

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

  /** Chi tiết chiến dịch kèm danh sách toàn bộ sản phẩm tham gia cho Admin */
  async getAdminCampaignById(id: string, userId: string): Promise<AdminFlashSaleDetail> {
    return this.txManager.runAsAdmin(userId, async (tx) => {
      return this.getAdminCampaignDetailInTx(id, tx);
    });
  }

  /** Tạo mới chiến dịch Flash Sale (DRAFT) */
  async createCampaign(dto: CreateFlashSaleDto, userId: string): Promise<AdminFlashSaleDetail> {
    return this.txManager.runAsAdmin(userId, async (tx) => {
      const existing = await this.repo.findCampaignBySlug(dto.slug, tx);
      if (existing) {
        throw new FlashSaleSlugConflictError(dto.slug);
      }

      const created = await this.repo.createCampaign(dto, tx);

      await this.repo.auditMutation(
        userId,
        created.id,
        'CREATE_FLASH_SALE_CAMPAIGN',
        'FlashSale',
        { name: created.name, slug: created.slug },
        tx,
      );

      return this.getAdminCampaignDetailInTx(created.id, tx);
    });
  }

  /** Cập nhật thông tin chiến dịch Flash Sale (Khi ở DRAFT) */
  async updateCampaign(
    id: string,
    dto: UpdateFlashSaleDto,
    userId: string,
  ): Promise<AdminFlashSaleDetail> {
    return this.txManager.runAsAdmin(userId, async (tx) => {
      await this.repo.lockCampaign(id, tx);
      const campaign = await this.repo.findCampaignById(id, tx);
      if (!campaign) {
        throw new FlashSaleNotFoundError(id);
      }

      if (campaign.status !== 'DRAFT') {
        throw new FlashSaleInvalidStateError('Cập nhật chiến dịch', campaign.status);
      }

      if (dto.slug !== undefined && dto.slug !== campaign.slug) {
        const existing = await this.repo.findCampaignBySlug(dto.slug, tx);
        if (existing) {
          throw new FlashSaleSlugConflictError(dto.slug);
        }
      }

      // Kiểm tra chéo thời gian hiệu lực sau khi kết hợp dữ liệu gửi lên và dữ liệu đang lưu trong DB
      const effectiveStartsAt =
        dto.startsAt !== undefined ? new Date(dto.startsAt) : campaign.startsAt;
      const effectiveEndsAt = dto.endsAt !== undefined ? new Date(dto.endsAt) : campaign.endsAt;
      if (effectiveEndsAt <= effectiveStartsAt) {
        throw new FlashSaleInvalidDateRangeError();
      }

      const updated = await this.repo.updateCampaign(id, dto, tx);
      if (!updated) {
        throw new FlashSaleNotFoundError(id);
      }

      await this.repo.auditMutation(
        userId,
        id,
        'UPDATE_FLASH_SALE_CAMPAIGN',
        'FlashSale',
        { dto },
        tx,
      );

      return this.getAdminCampaignDetailInTx(id, tx);
    });
  }

  /** Lưu kho / Xóa mềm chiến dịch Flash Sale (ARCHIVED) */
  async archiveCampaign(id: string, userId: string): Promise<void> {
    return this.txManager.runAsAdmin(userId, async (tx) => {
      await this.repo.lockCampaign(id, tx);
      const campaign = await this.repo.findCampaignById(id, tx);
      if (!campaign) {
        throw new FlashSaleNotFoundError(id);
      }

      await this.repo.archiveCampaign(id, tx);

      await this.repo.auditMutation(
        userId,
        id,
        'ARCHIVE_FLASH_SALE_CAMPAIGN',
        'FlashSale',
        null,
        tx,
      );
    });
  }

  /* ==========================================================================
     Admin Flash Sale Products (Entries) Management
     ========================================================================== */

  /** Thêm biến thể sản phẩm vào chiến dịch Flash Sale */
  async addEntry(
    flashSaleId: string,
    dto: AddFlashSaleProductDto,
    userId: string,
  ): Promise<AdminFlashSaleEntry> {
    return this.txManager.runAsAdmin(userId, async (tx) => {
      await this.repo.lockCampaign(flashSaleId, tx);
      const campaign = await this.repo.findCampaignById(flashSaleId, tx);
      if (!campaign) {
        throw new FlashSaleNotFoundError(flashSaleId);
      }

      if (campaign.status !== 'DRAFT') {
        throw new FlashSaleInvalidStateError('Thêm sản phẩm khuyến mãi', campaign.status);
      }

      // Giới hạn tối đa 100 sản phẩm / chiến dịch
      const currentEntryCount = await this.repo.countLiveEntries(flashSaleId, tx);
      if (currentEntryCount >= 100) {
        throw new FlashSaleEntryLimitExceededError(100);
      }

      // Kiểm tra biến thể đã tồn tại trong chiến dịch chưa
      const existing = await this.repo.findEntryByVariant(flashSaleId, dto.variantId, tx);
      if (existing) {
        throw new FlashSaleProductDuplicateError(dto.variantId);
      }

      // Xác minh biến thể và giá gốc hợp lệ
      const variantInfo = await this.repo.findVariantWithProduct(dto.variantId, tx);
      if (!variantInfo?.variant.isActive) {
        throw new FlashSalePublicationEligibilityError(
          `Biến thể "${dto.variantId}" không tồn tại hoặc chưa được kích hoạt`,
        );
      }

      const regularPrice = Number(variantInfo.variant.priceMinor);
      const salePrice = dto.priceMinor;
      if (salePrice >= regularPrice) {
        throw new FlashSalePriceInvalidError(salePrice, regularPrice);
      }

      const created = await this.repo.addEntry(flashSaleId, dto, tx);

      await this.repo.auditMutation(
        userId,
        created.id,
        'ADD_FLASH_SALE_PRODUCT',
        'FlashSale',
        {
          variantId: dto.variantId,
          priceMinor: dto.priceMinor,
          currencyCode: dto.currencyCode,
          sortOrder: dto.sortOrder,
        },
        tx,
      );

      const detailed = await this.repo.findEntryById(created.id, tx);
      if (!detailed) {
        throw new FlashSaleProductNotFoundError(created.id);
      }

      return toAdminFlashSaleEntry(detailed, variantInfo.variant, variantInfo.product);
    });
  }

  /** Lấy chi tiết một entry Flash Sale cho Quản trị viên */
  async getEntryById(entryId: string, userId: string): Promise<AdminFlashSaleEntry> {
    return this.txManager.runAsAdmin(userId, async (tx) => {
      const entry = await this.repo.findEntryById(entryId, tx);
      if (!entry) {
        throw new FlashSaleProductNotFoundError(entryId);
      }

      const variantInfo = await this.repo.findVariantWithProduct(entry.variantId, tx);
      if (!variantInfo) {
        throw new FlashSalePublicationEligibilityError('Biến thể sản phẩm không tồn tại');
      }

      return toAdminFlashSaleEntry(entry, variantInfo.variant, variantInfo.product);
    });
  }

  /** Cập nhật giá khuyến mãi hoặc thứ tự hiển thị của entry */
  async updateEntry(
    entryId: string,
    dto: UpdateFlashSaleProductDto,
    userId: string,
  ): Promise<AdminFlashSaleEntry> {
    return this.txManager.runAsAdmin(userId, async (tx) => {
      const existing = await this.repo.findEntryById(entryId, tx);
      if (!existing) {
        throw new FlashSaleProductNotFoundError(entryId);
      }

      await this.repo.lockCampaign(existing.flashSaleId, tx);
      const campaign = await this.repo.findCampaignById(existing.flashSaleId, tx);
      if (!campaign) {
        throw new FlashSaleNotFoundError(existing.flashSaleId);
      }

      if (campaign.status !== 'DRAFT') {
        throw new FlashSaleInvalidStateError('Cập nhật sản phẩm khuyến mãi', campaign.status);
      }

      const variantInfo = await this.repo.findVariantWithProduct(existing.variantId, tx);
      if (!variantInfo) {
        throw new FlashSalePublicationEligibilityError('Biến thể sản phẩm không tồn tại');
      }

      if (dto.priceMinor !== undefined) {
        const regularPrice = Number(variantInfo.variant.priceMinor);
        if (dto.priceMinor >= regularPrice) {
          throw new FlashSalePriceInvalidError(dto.priceMinor, regularPrice);
        }
      }

      const updated = await this.repo.updateEntry(entryId, dto, tx);
      if (!updated) {
        throw new FlashSaleProductNotFoundError(entryId);
      }

      await this.repo.auditMutation(
        userId,
        entryId,
        'UPDATE_FLASH_SALE_PRODUCT',
        'FlashSale',
        {
          priceMinor: dto.priceMinor,
          sortOrder: dto.sortOrder,
        },
        tx,
      );

      return toAdminFlashSaleEntry(updated, variantInfo.variant, variantInfo.product);
    });
  }

  /** Xóa mềm một entry khỏi chiến dịch Flash Sale */
  async archiveEntry(entryId: string, userId: string): Promise<void> {
    return this.txManager.runAsAdmin(userId, async (tx) => {
      const existing = await this.repo.findEntryById(entryId, tx);
      if (!existing) {
        throw new FlashSaleProductNotFoundError(entryId);
      }

      await this.repo.lockCampaign(existing.flashSaleId, tx);
      const campaign = await this.repo.findCampaignById(existing.flashSaleId, tx);
      if (!campaign) {
        throw new FlashSaleNotFoundError(existing.flashSaleId);
      }

      if (campaign.status !== 'DRAFT') {
        throw new FlashSaleInvalidStateError('Xóa sản phẩm khuyến mãi', campaign.status);
      }

      await this.repo.archiveEntry(entryId, tx);

      await this.repo.auditMutation(
        userId,
        entryId,
        'ARCHIVE_FLASH_SALE_PRODUCT',
        'FlashSale',
        null,
        tx,
      );
    });
  }

  /* ==========================================================================
     Publication Workflow & Guarding
     ========================================================================== */

  /** Xuất bản chiến dịch Flash Sale (DRAFT -> PUBLISHED) */
  async publishCampaign(id: string, userId: string): Promise<AdminFlashSaleDetail> {
    return this.txManager.runAsAdmin(userId, async (tx) => {
      await this.repo.lockCampaign(id, tx);
      const campaign = await this.repo.findCampaignById(id, tx);
      if (!campaign) {
        throw new FlashSaleNotFoundError(id);
      }

      if (campaign.status !== 'DRAFT') {
        throw new FlashSaleInvalidStateError('Xuất bản chiến dịch', campaign.status);
      }

      // 1. Phải có ít nhất 1 sản phẩm tham gia
      const count = await this.repo.countLiveEntries(id, tx);
      if (count === 0) {
        throw new FlashSalePublicationEligibilityError(
          'Chiến dịch phải có ít nhất 1 sản phẩm tham gia',
        );
      }

      // 2. Kiểm tra khung giờ trùng lặp trước qua Repository
      const isOverlap = await this.repo.checkCampaignOverlap(
        campaign.startsAt,
        campaign.endsAt,
        id,
        tx,
      );
      if (isOverlap) {
        throw new FlashSaleOverlapError();
      }

      // 3. Nghiệp vụ Eligibility Check: Toàn bộ sản phẩm và biến thể phải đạt chuẩn công khai
      const entries = await this.repo.findLiveEntriesByCampaignId(id, tx);
      const variantIds = entries.map((e) => e.entry.variantId);
      const publicVariants = await this.productsService.getPublicVariantsByIds(variantIds, tx);
      const validVariantIds = new Set(publicVariants.map((v) => v.variantId));

      for (const item of entries) {
        if (!validVariantIds.has(item.entry.variantId)) {
          throw new FlashSalePublicationEligibilityError(
            `Sản phẩm "${item.product.name}" (biến thể: "${item.variant.name}") chưa đủ điều kiện xuất bản hoặc đã bị gỡ`,
          );
        }

        const regularPrice = Number(item.variant.priceMinor);
        const salePrice = Number(item.entry.priceMinor);
        if (salePrice >= regularPrice) {
          throw new FlashSalePublicationEligibilityError(
            `Giá khuyến mãi (${salePrice.toString()}đ) của "${item.variant.name}" phải nhỏ hơn giá gốc (${regularPrice.toString()}đ)`,
          );
        }
      }

      // 4. Cập nhật xuất bản và bọc bảo vệ PostgreSQL Exclusion Constraint (23P01)
      try {
        await this.repo.setCampaignPublication(id, 'PUBLISHED', new Date(), tx);
      } catch (err: unknown) {
        if (extractPgErrorCode(err) === '23P01') {
          throw new FlashSaleOverlapError();
        }
        throw err;
      }

      await this.repo.auditMutation(
        userId,
        id,
        'PUBLISH_FLASH_SALE_CAMPAIGN',
        'FlashSale',
        null,
        tx,
      );

      return this.getAdminCampaignDetailInTx(id, tx);
    });
  }

  /** Rút xuất bản chiến dịch Flash Sale (PUBLISHED -> DRAFT) */
  async unpublishCampaign(id: string, userId: string): Promise<AdminFlashSaleDetail> {
    return this.txManager.runAsAdmin(userId, async (tx) => {
      await this.repo.lockCampaign(id, tx);
      const campaign = await this.repo.findCampaignById(id, tx);
      if (!campaign) {
        throw new FlashSaleNotFoundError(id);
      }

      if (campaign.status !== 'PUBLISHED') {
        throw new FlashSaleInvalidStateError('Rút xuất bản chiến dịch', campaign.status);
      }

      await this.repo.setCampaignPublication(id, 'DRAFT', null, tx);

      await this.repo.auditMutation(
        userId,
        id,
        'UNPUBLISH_FLASH_SALE_CAMPAIGN',
        'FlashSale',
        null,
        tx,
      );

      return this.getAdminCampaignDetailInTx(id, tx);
    });
  }

  /* ==========================================================================
     Internal Helpers
     ========================================================================== */

  private async getAdminCampaignDetailInTx(id: string, tx: Tx): Promise<AdminFlashSaleDetail> {
    const campaign = await this.repo.findCampaignById(id, tx);
    if (!campaign) {
      throw new FlashSaleNotFoundError(id);
    }

    const rows = await this.repo.findLiveEntriesByCampaignId(id, tx);
    const entries = rows.map((r) => toAdminFlashSaleEntry(r.entry, r.variant, r.product));

    return toAdminFlashSaleDetail(campaign, entries);
  }
}
