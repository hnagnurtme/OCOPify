import { Injectable } from '@nestjs/common';
import { and, asc, count, desc, eq, ilike, isNull, ne, or, sql } from 'drizzle-orm';

import { type Tx } from '@/core/database/drizzle.module.js';
import { auditLogs } from '@/core/database/schema/audit-logs.js';
import { flashSaleProducts } from '@/core/database/schema/flash-sale-products.js';
import { flashSales } from '@/core/database/schema/flash-sales.js';
import { productVariants } from '@/core/database/schema/product-variants.js';
import { products, type ProductStatus } from '@/core/database/schema/products.js';

import {
  type AddFlashSaleProductDto,
  type CreateFlashSaleDto,
  type QueryAdminFlashSalesDto,
  type UpdateFlashSaleDto,
  type UpdateFlashSaleProductDto,
} from './dto/index.js';
import { type FlashSaleEntity, type FlashSaleProductEntity } from './promotion.mapper.js';

export interface CampaignWithEntryCount {
  campaign: FlashSaleEntity;
  entryCount: number;
}

export interface DetailedFlashSaleEntry {
  entry: FlashSaleProductEntity;
  variant: {
    id: string;
    name: string;
    sku: string;
    priceMinor: bigint;
    currencyCode: string;
    isActive: boolean;
    deletedAt: Date | null;
  };
  product: {
    id: string;
    name: string;
    slug: string;
    status: ProductStatus;
    deletedAt: Date | null;
  };
}

@Injectable()
export class PromotionsRepository {
  /* ==========================================================================
     Public Flash Sale Queries
     ========================================================================== */

  /**
   * Lấy chiến dịch Flash Sale đang diễn ra trong thời điểm hiện tại.
   * Ưu tiên chiến dịch có endsAt gần nhất.
   */
  async findCurrentPublicCampaign(
    tx: Tx,
  ): Promise<{ campaign: FlashSaleEntity; serverTime: Date } | null> {
    const [campaign] = await tx
      .select({
        campaign: flashSales,
        serverTime: sql`statement_timestamp()`.mapWith(flashSales.startsAt),
      })
      .from(flashSales)
      .where(
        and(
          eq(flashSales.status, 'PUBLISHED'),
          isNull(flashSales.deletedAt),
          sql`${flashSales.startsAt} <= statement_timestamp()`,
          sql`${flashSales.endsAt} > statement_timestamp()`,
        ),
      )
      .orderBy(asc(flashSales.endsAt))
      .limit(1);

    return campaign ?? null;
  }

  /**
   * Lấy chi tiết chiến dịch công khai theo ID (đảm bảo đang PUBLISHED và còn hiệu lực)
   */
  async findPublicCampaignById(id: string, tx: Tx): Promise<FlashSaleEntity | null> {
    const [campaign] = await tx
      .select()
      .from(flashSales)
      .where(
        and(
          eq(flashSales.id, id),
          eq(flashSales.status, 'PUBLISHED'),
          isNull(flashSales.deletedAt),
          sql`${flashSales.startsAt} <= statement_timestamp()`,
          sql`${flashSales.endsAt} > statement_timestamp()`,
        ),
      )
      .limit(1);

    return campaign ?? null;
  }

  /**
   * Lấy danh sách ID các biến thể thuộc về chiến dịch kèm phân trang và lọc giá > 0
   */
  async getPublicProducts(
    flashSaleId: string,
    limit: number,
    offset: number,
    tx: Tx,
  ): Promise<{ items: FlashSaleProductEntity[]; total: number }> {
    const whereCondition = and(
      eq(flashSaleProducts.flashSaleId, flashSaleId),
      isNull(flashSaleProducts.deletedAt),
      sql`${flashSaleProducts.priceMinor} > 0`,
    );

    const [totalRow] = await tx
      .select({ count: count() })
      .from(flashSaleProducts)
      .where(whereCondition);

    const total = totalRow?.count ?? 0;

    const items = await tx
      .select()
      .from(flashSaleProducts)
      .where(whereCondition)
      .orderBy(asc(flashSaleProducts.sortOrder), asc(flashSaleProducts.id))
      .limit(limit)
      .offset(offset);

    return { items, total };
  }

  /* ==========================================================================
     Admin Flash Sale Campaigns Management
     ========================================================================== */

  /** Lấy danh sách chiến dịch cho Admin */
  async findAdminCampaigns(
    query: QueryAdminFlashSalesDto,
    tx: Tx,
  ): Promise<{ items: CampaignWithEntryCount[]; total: number }> {
    const conditions = [isNull(flashSales.deletedAt)];

    if (query.search) {
      const searchPattern = `%${query.search}%`;
      const searchCondition = or(
        ilike(flashSales.name, searchPattern),
        ilike(flashSales.slug, searchPattern),
      );
      if (searchCondition) {
        conditions.push(searchCondition);
      }
    }

    if (query.status) {
      conditions.push(eq(flashSales.status, query.status));
    }

    const whereClause = and(...conditions);

    const [totalRow] = await tx.select({ count: count() }).from(flashSales).where(whereClause);
    const total = totalRow?.count ?? 0;

    const offset = (query.page - 1) * query.limit;

    // Subquery đếm số lượng entry còn hiệu lực của mỗi chiến dịch
    const entryCountsSubquery = tx
      .select({
        flashSaleId: flashSaleProducts.flashSaleId,
        entryCount: count(flashSaleProducts.id).as('entry_count'),
      })
      .from(flashSaleProducts)
      .where(isNull(flashSaleProducts.deletedAt))
      .groupBy(flashSaleProducts.flashSaleId)
      .as('entry_counts');

    const rows = await tx
      .select({
        campaign: flashSales,
        entryCount: entryCountsSubquery.entryCount,
      })
      .from(flashSales)
      .leftJoin(entryCountsSubquery, eq(flashSales.id, entryCountsSubquery.flashSaleId))
      .where(whereClause)
      .orderBy(desc(flashSales.createdAt), desc(flashSales.id))
      .limit(query.limit)
      .offset(offset);

    const items: CampaignWithEntryCount[] = rows.map((r) => ({
      campaign: r.campaign,
      entryCount: (r.entryCount as number | null) ?? 0,
    }));

    return { items, total };
  }

  /** Tìm chiến dịch theo ID (chưa xóa) */
  async findCampaignById(id: string, tx: Tx): Promise<FlashSaleEntity | null> {
    const [row] = await tx
      .select()
      .from(flashSales)
      .where(and(eq(flashSales.id, id), isNull(flashSales.deletedAt)))
      .limit(1);

    return row ?? null;
  }

  /** Khóa hàng chiến dịch bằng SELECT ... FOR UPDATE */
  async lockCampaign(id: string, tx: Tx): Promise<FlashSaleEntity | null> {
    const [row] = await tx
      .select()
      .from(flashSales)
      .where(and(eq(flashSales.id, id), isNull(flashSales.deletedAt)))
      .for('update')
      .limit(1);

    return row ?? null;
  }

  /** Tìm chiến dịch theo slug (chưa xóa) */
  async findCampaignBySlug(slug: string, tx: Tx): Promise<FlashSaleEntity | null> {
    const [row] = await tx
      .select()
      .from(flashSales)
      .where(and(eq(flashSales.slug, slug), isNull(flashSales.deletedAt)))
      .limit(1);

    return row ?? null;
  }

  /** Kiểm tra trùng lặp khung giờ với các chiến dịch PUBLISHED khác */
  async checkCampaignOverlap(
    startsAt: Date,
    endsAt: Date,
    excludeCampaignId: string | null,
    tx: Tx,
  ): Promise<boolean> {
    const conditions = [
      eq(flashSales.status, 'PUBLISHED'),
      isNull(flashSales.deletedAt),
      sql`tstzrange(${flashSales.startsAt}, ${flashSales.endsAt}, '[)') && tstzrange(${startsAt}, ${endsAt}, '[)')`,
    ];

    if (excludeCampaignId) {
      conditions.push(ne(flashSales.id, excludeCampaignId));
    }

    const [row] = await tx
      .select({ id: flashSales.id })
      .from(flashSales)
      .where(and(...conditions))
      .limit(1);

    return Boolean(row);
  }

  /** Tạo mới chiến dịch (DRAFT) */
  async createCampaign(dto: CreateFlashSaleDto, tx: Tx): Promise<FlashSaleEntity> {
    const [created] = await tx
      .insert(flashSales)
      .values({
        name: dto.name,
        slug: dto.slug,
        startsAt: new Date(dto.startsAt),
        endsAt: new Date(dto.endsAt),
        status: 'DRAFT',
      })
      .returning();

    if (!created) {
      throw new Error('Failed to create flash sale campaign');
    }

    return created;
  }

  /** Cập nhật thông tin chiến dịch */
  async updateCampaign(
    id: string,
    dto: UpdateFlashSaleDto,
    tx: Tx,
  ): Promise<FlashSaleEntity | null> {
    const updateValues: Partial<typeof flashSales.$inferInsert> = {};

    if (dto.name !== undefined) updateValues.name = dto.name;
    if (dto.slug !== undefined) updateValues.slug = dto.slug;
    if (dto.startsAt !== undefined) updateValues.startsAt = new Date(dto.startsAt);
    if (dto.endsAt !== undefined) updateValues.endsAt = new Date(dto.endsAt);

    const [updated] = await tx
      .update(flashSales)
      .set(updateValues)
      .where(and(eq(flashSales.id, id), isNull(flashSales.deletedAt)))
      .returning();

    return updated ?? null;
  }

  /** Cập nhật trạng thái xuất bản (PUBLISHED hoặc DRAFT) */
  async setCampaignPublication(
    id: string,
    status: 'PUBLISHED' | 'DRAFT',
    publishedAt: Date | null,
    tx: Tx,
  ): Promise<FlashSaleEntity | null> {
    const [updated] = await tx
      .update(flashSales)
      .set({
        status,
        publishedAt,
      })
      .where(and(eq(flashSales.id, id), isNull(flashSales.deletedAt)))
      .returning();

    return updated ?? null;
  }

  /** Lưu kho / Xóa mềm chiến dịch */
  async archiveCampaign(id: string, tx: Tx): Promise<void> {
    await tx
      .update(flashSales)
      .set({
        status: 'ARCHIVED',
        deletedAt: new Date(),
      })
      .where(and(eq(flashSales.id, id), isNull(flashSales.deletedAt)));
  }

  /* ==========================================================================
     Admin Flash Sale Products (Entries) Management
     ========================================================================== */

  /** Tìm entry theo ID */
  async findEntryById(id: string, tx: Tx): Promise<FlashSaleProductEntity | null> {
    const [row] = await tx
      .select()
      .from(flashSaleProducts)
      .where(and(eq(flashSaleProducts.id, id), isNull(flashSaleProducts.deletedAt)))
      .limit(1);

    return row ?? null;
  }

  /** Tìm entry theo campaignId và variantId */
  async findEntryByVariant(
    flashSaleId: string,
    variantId: string,
    tx: Tx,
  ): Promise<FlashSaleProductEntity | null> {
    const [row] = await tx
      .select()
      .from(flashSaleProducts)
      .where(
        and(
          eq(flashSaleProducts.flashSaleId, flashSaleId),
          eq(flashSaleProducts.variantId, variantId),
          isNull(flashSaleProducts.deletedAt),
        ),
      )
      .limit(1);

    return row ?? null;
  }

  /** Thêm mới entry vào chiến dịch */
  async addEntry(
    flashSaleId: string,
    dto: AddFlashSaleProductDto,
    tx: Tx,
  ): Promise<FlashSaleProductEntity> {
    const [created] = await tx
      .insert(flashSaleProducts)
      .values({
        flashSaleId,
        variantId: dto.variantId,
        priceMinor: BigInt(dto.priceMinor),
        currencyCode: dto.currencyCode,
        sortOrder: dto.sortOrder,
      })
      .returning();

    if (!created) {
      throw new Error('Failed to create flash sale entry');
    }

    return created;
  }

  /** Cập nhật thông tin entry */
  async updateEntry(
    id: string,
    dto: UpdateFlashSaleProductDto,
    tx: Tx,
  ): Promise<FlashSaleProductEntity | null> {
    const updateValues: Partial<typeof flashSaleProducts.$inferInsert> = {};

    if (dto.priceMinor !== undefined) {
      updateValues.priceMinor = BigInt(dto.priceMinor);
    }
    if (dto.sortOrder !== undefined) {
      updateValues.sortOrder = dto.sortOrder;
    }

    const [updated] = await tx
      .update(flashSaleProducts)
      .set(updateValues)
      .where(and(eq(flashSaleProducts.id, id), isNull(flashSaleProducts.deletedAt)))
      .returning();

    return updated ?? null;
  }

  /** Xóa mềm một entry */
  async archiveEntry(id: string, tx: Tx): Promise<void> {
    await tx
      .update(flashSaleProducts)
      .set({ deletedAt: new Date() })
      .where(and(eq(flashSaleProducts.id, id), isNull(flashSaleProducts.deletedAt)));
  }

  /** Đếm số lượng entry còn hiệu lực của chiến dịch */
  async countLiveEntries(flashSaleId: string, tx: Tx): Promise<number> {
    const [row] = await tx
      .select({ count: count() })
      .from(flashSaleProducts)
      .where(
        and(eq(flashSaleProducts.flashSaleId, flashSaleId), isNull(flashSaleProducts.deletedAt)),
      );

    return row?.count ?? 0;
  }

  /** Lấy danh sách toàn bộ entries kèm biến thể và sản phẩm cho Quản trị viên */
  async findLiveEntriesByCampaignId(
    flashSaleId: string,
    tx: Tx,
  ): Promise<DetailedFlashSaleEntry[]> {
    const rows = await tx
      .select({
        entry: flashSaleProducts,
        variant: {
          id: productVariants.id,
          name: productVariants.name,
          sku: productVariants.sku,
          priceMinor: productVariants.priceMinor,
          currencyCode: productVariants.currencyCode,
          isActive: productVariants.isActive,
          deletedAt: productVariants.deletedAt,
        },
        product: {
          id: products.id,
          name: products.name,
          slug: products.slug,
          status: products.status,
          deletedAt: products.deletedAt,
        },
      })
      .from(flashSaleProducts)
      .innerJoin(productVariants, eq(flashSaleProducts.variantId, productVariants.id))
      .innerJoin(products, eq(productVariants.productId, products.id))
      .where(
        and(eq(flashSaleProducts.flashSaleId, flashSaleId), isNull(flashSaleProducts.deletedAt)),
      )
      .orderBy(asc(flashSaleProducts.sortOrder), asc(flashSaleProducts.id));

    return rows;
  }

  /** Tra cứu thông tin một biến thể kèm sản phẩm */
  async findVariantWithProduct(
    variantId: string,
    tx: Tx,
  ): Promise<{
    variant: {
      id: string;
      name: string;
      sku: string;
      priceMinor: bigint;
      currencyCode: string;
      isActive: boolean;
      deletedAt: Date | null;
      productId: string;
    };
    product: {
      id: string;
      name: string;
      slug: string;
      status: ProductStatus;
      deletedAt: Date | null;
    };
  } | null> {
    const [row] = await tx
      .select({
        variant: {
          id: productVariants.id,
          name: productVariants.name,
          sku: productVariants.sku,
          priceMinor: productVariants.priceMinor,
          currencyCode: productVariants.currencyCode,
          isActive: productVariants.isActive,
          deletedAt: productVariants.deletedAt,
          productId: productVariants.productId,
        },
        product: {
          id: products.id,
          name: products.name,
          slug: products.slug,
          status: products.status,
          deletedAt: products.deletedAt,
        },
      })
      .from(productVariants)
      .innerJoin(products, eq(productVariants.productId, products.id))
      .where(and(eq(productVariants.id, variantId), isNull(productVariants.deletedAt)))
      .limit(1);

    return row ?? null;
  }

  /** Ghi vết Audit Log cho các tác vụ thay đổi khuyến mãi */
  async auditMutation(
    actorId: string,
    targetId: string,
    action: string,
    entityType: string,
    payload: Record<string, unknown> | null,
    tx: Tx,
  ): Promise<void> {
    await tx.insert(auditLogs).values({
      actorId,
      action,
      resourceType: entityType,
      resourceId: targetId,
      afterState: payload ?? undefined,
    });
  }
}
