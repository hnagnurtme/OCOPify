import { Injectable } from '@nestjs/common';
import {
  and,
  asc,
  count,
  desc,
  eq,
  ilike,
  inArray,
  isNull,
  type SQL,
  type SQLWrapper,
  sql,
} from 'drizzle-orm';

import { type Tx } from '@/core/database/drizzle.module.js';
import { auditLogs } from '@/core/database/schema/audit-logs.js';
import { categories } from '@/core/database/schema/categories.js';
import { mediaAssets } from '@/core/database/schema/media-assets.js';
import { productCertifications } from '@/core/database/schema/product-certifications.js';
import { productImages } from '@/core/database/schema/product-images.js';
import { productVariants } from '@/core/database/schema/product-variants.js';
import { products, type ProductRejectionReasonCode } from '@/core/database/schema/products.js';
import { provinces } from '@/core/database/schema/provinces.js';
import {
  userNotifications,
  type NewUserNotification,
} from '@/core/database/schema/user-notifications.js';
import { vendorMemberships } from '@/core/database/schema/vendor-memberships.js';
import { vendors } from '@/core/database/schema/vendors.js';
import { ResourceNotFoundError } from '@/core/errors/app.error.js';

import {
  type CreateProductCertificationDto,
  type CreateProductDto,
  type CreateProductVariantDto,
  type QueryAdminProductsDto,
  type QueryVendorCertificationsDto,
  type QueryVendorProductsDto,
  type UpdateProductCertificationDto,
  type UpdateProductDto,
  type UpdateProductVariantDto,
  type UpdateVariantStockDto,
  type VendorProductSortField,
} from './dto/index.js';
import {
  type AdminProductRow,
  type MediaAssetEntity,
  type ProductCertificationEntity,
  type ProductEntity,
  type ProductImageEntity,
  type ProductVariantEntity,
  type VendorCatalogStats,
  type VendorCertificationRow,
  type VendorProductRow,
} from './product.mapper.js';
import {
  CERTIFICATION_EXPIRY_WARNING_DAYS,
  LOW_STOCK_THRESHOLD,
} from './vendor-catalog.constants.js';

/**
 * What a cooperative can actually sell right now: the sum over the variants it
 * has switched on. A deactivated variant holds stock that is not for sale, so
 * counting it would put a product in `IN_STOCK` while the storefront shows
 * `Tạm hết hàng`.
 *
 * Correlated sub-selects rather than a lateral join because the same
 * expression has to appear in `SELECT`, in `WHERE` and in `ORDER BY`, and
 * `product_variants` is indexed on `product_id`.
 *
 * The outer column is written out as `public.products.<col>` instead of being
 * interpolated as a Drizzle column: with a single table in the query Drizzle
 * drops the qualifier and emits a bare `"id"`, which inside the sub-query
 * resolves against `product_variants` — so the correlation silently compared
 * `v.product_id` with `v.id` and every row came back with no stock, no price
 * and no star rating. `public.` and not `products.` because an alias on the
 * outer table would shadow the short form.
 */
const AVAILABLE_STOCK_SQL = sql<string>`COALESCE((
    SELECT SUM(v.stock_quantity)
    FROM public.product_variants v
    WHERE v.product_id = public.products.id
      AND v.is_active
      AND v.deleted_at IS NULL
  ), 0)`;

/** Cheapest variant, which is the figure the catalogue row shows. */
const MIN_PRICE_SQL = sql<string | null>`(
    SELECT MIN(v.price_minor)
    FROM public.product_variants v
    WHERE v.product_id = public.products.id
      AND v.deleted_at IS NULL
  )`;

const VARIANT_COUNT_SQL = sql<string>`(
    SELECT count(*)
    FROM public.product_variants v
    WHERE v.product_id = public.products.id
      AND v.deleted_at IS NULL
  )`;

const CURRENT_STAR_RATING_SQL = sql<number | null>`(
    SELECT c.star_rating
    FROM public.product_certifications c
    WHERE c.product_id = public.products.id
      AND c.is_current
      AND c.status = 'VERIFIED'
      AND c.deleted_at IS NULL
    LIMIT 1
  )`;

/*
 * `.mapWith(...)` because a raw sub-select comes back as the driver's text form
 * — `pg` only parses a column into a Date when it knows the column's type, and
 * a scalar sub-query carries none. Without this the mapper received a string
 * and `row.currentCertificationExpiresAt?.toISOString()` threw a 500, which
 * stayed invisible while the correlation bug made this value always null.
 */
const CURRENT_CERT_EXPIRES_AT_SQL = sql<Date | null>`(
    SELECT c.expires_at
    FROM public.product_certifications c
    WHERE c.product_id = public.products.id
      AND c.is_current
      AND c.status = 'VERIFIED'
      AND c.deleted_at IS NULL
    LIMIT 1
  )`.mapWith((value: unknown) => (value === null ? null : new Date(value as string)));

function hasCurrentCertification(extra: SQL): SQL {
  return sql`EXISTS (
    SELECT 1
    FROM public.product_certifications c
    WHERE c.product_id = public.products.id
      AND c.is_current
      AND c.status = 'VERIFIED'
      AND c.deleted_at IS NULL
      AND ${extra}
  )`;
}

/**
 * Owning shop and category, as the review queue has to print them.
 *
 * Correlated sub-selects rather than joins so that the row count of the list
 * stays the row count of `products`: a join would silently drop a product
 * whose shop row was soft-deleted, and the separate `count()` above would then
 * disagree with the page. `display_name` first because that is the name the
 * storefront shows (`VendorSummary`).
 */
const VENDOR_NAME_SQL = sql<string | null>`(
    SELECT COALESCE(v.display_name, v.name)
    FROM public.vendors v
    WHERE v.id = public.products.vendor_id
    LIMIT 1
  )`;

const CATEGORY_NAME_SQL = sql<string | null>`(
    SELECT c.name
    FROM public.categories c
    WHERE c.id = public.products.category_id
    LIMIT 1
  )`;

/*
 * The default variant's packaging, for the four columns of the admin queue
 * (Figma `396:17922`: "Quy cách", "Kích thước"). One sub-select per value,
 * like the other derived columns here, so the page stays one statement. The
 * partial unique index `uq_product_variants_one_default` guarantees at most
 * one row; `LIMIT 1` only states it.
 *
 * `.mapWith(...)` for the same reason as `CURRENT_CERT_EXPIRES_AT_SQL`: a
 * scalar sub-query carries no column type, so the driver may hand back text.
 */
function defaultVariantSelect(
  column: 'packaging_spec' | 'length_cm' | 'width_cm' | 'height_cm',
): SQL {
  return sql`(
    SELECT v.${sql.raw(column)}
    FROM public.product_variants v
    WHERE v.product_id = public.products.id
      AND v.is_default
      AND v.deleted_at IS NULL
    LIMIT 1
  )`;
}

const DEFAULT_PACKAGING_SPEC_SQL = defaultVariantSelect('packaging_spec').mapWith(
  (value: unknown): string | null => (typeof value === 'string' ? value : null),
);

function defaultVariantDimension(column: 'length_cm' | 'width_cm' | 'height_cm') {
  return defaultVariantSelect(column).mapWith((value: unknown): number | null =>
    value === null ? null : Number(value),
  );
}

const SORT_TARGETS: Record<VendorProductSortField, SQLWrapper> = {
  createdAt: products.createdAt,
  updatedAt: products.updatedAt,
  name: products.name,
  stockQuantity: AVAILABLE_STOCK_SQL,
  priceMinor: MIN_PRICE_SQL,
};

/** The four rejection columns, all back to `NULL` (Q37, migration 0033). */
const CLEARED_REJECTION = {
  rejectionReasonCodes: null,
  rejectionNote: null,
  rejectedAt: null,
  rejectedByUserId: null,
} as const;

export interface CreateRenewalValues {
  starRating?: 3 | 4 | 5 | undefined;
  certificateNumber: string;
  issuingAuthority: string;
  issuedAt: Date;
  expiresAt: Date;
  documentAssetId: string;
}

@Injectable()
export class ProductsRepository {
  async auditMutation(actorId: string, resourceId: string, action: string, tx: Tx): Promise<void> {
    await tx.insert(auditLogs).values({ actorId, resourceId, resourceType: 'Product', action });
  }
  /**
   * `categoryId` is `null` when the caller is not changing it. A product that
   * came from an application sits in the placeholder category, which RLS hides
   * from its own shop (it is inactive on purpose, DR-0055 §1); asking to
   * re-validate that unchanged id would make every edit of the product a 404.
   */
  async validateReferences(
    vendorId: string,
    categoryId: string | null,
    provinceId: string,
    tx: Tx,
  ): Promise<void> {
    const [vendor] = await tx
      .select({ id: vendors.id })
      .from(vendors)
      .where(and(eq(vendors.id, vendorId), isNull(vendors.deletedAt)))
      .for('share');
    if (!vendor) throw new ResourceNotFoundError('Vendor', vendorId);
    if (categoryId !== null) {
      const [category] = await tx
        .select({ id: categories.id })
        .from(categories)
        .where(and(eq(categories.id, categoryId), isNull(categories.deletedAt)))
        .for('share');
      if (!category) throw new ResourceNotFoundError('Category', categoryId);
    }
    const [province] = await tx
      .select({ id: provinces.id })
      .from(provinces)
      .where(eq(provinces.id, provinceId));
    if (!province) throw new ResourceNotFoundError('Province', provinceId);
  }

  async auditCertification(
    actorId: string,
    certification: ProductCertificationEntity,
    action: string,
    tx: Tx,
  ): Promise<void> {
    await tx.insert(auditLogs).values({
      actorId,
      vendorId: certification.vendorId,
      action,
      resourceType: 'ProductCertification',
      resourceId: certification.id,
      afterState: { status: certification.status, isCurrent: certification.isCurrent },
    });
  }

  async isPubliclyEligible(id: string, tx: Tx): Promise<boolean> {
    const result = await tx.execute<{ eligible: boolean }>(
      sql`SELECT public.catalog_product_is_public(${id}::uuid) AS eligible`,
    );
    return result.rows[0]?.eligible === true;
  }

  async lockProduct(id: string, tx: Tx): Promise<void> {
    await tx.select({ id: products.id }).from(products).where(eq(products.id, id)).for('update');
  }

  /** Lấy toàn bộ album ảnh hợp lệ của một sản phẩm */
  async findImagesByProductId(
    productId: string,
    tx: Tx,
  ): Promise<{ entity: ProductImageEntity; asset: MediaAssetEntity | null }[]> {
    return tx
      .select({
        entity: productImages,
        asset: mediaAssets,
      })
      .from(productImages)
      .leftJoin(mediaAssets, eq(productImages.assetId, mediaAssets.id))
      .where(and(eq(productImages.productId, productId), isNull(productImages.deletedAt)))
      .orderBy(asc(productImages.sortOrder), asc(productImages.id));
  }

  /**
   * Publishing a product approves its waiting photos (Q66): the reviewer has
   * just seen them on the review screen. Only normalized, public, still-pending
   * assets move; returns the ids it approved so the caller can audit them.
   */
  async approvePendingImages(productId: string, tx: Tx): Promise<string[]> {
    const attached = tx
      .select({ assetId: productImages.assetId })
      .from(productImages)
      .where(and(eq(productImages.productId, productId), isNull(productImages.deletedAt)));

    const approved = await tx
      .update(mediaAssets)
      .set({ status: 'PUBLISHED', updatedAt: new Date() })
      .where(
        and(
          inArray(mediaAssets.id, attached),
          eq(mediaAssets.status, 'PENDING'),
          eq(mediaAssets.visibility, 'PUBLIC'),
          sql`${mediaAssets.width} IS NOT NULL`,
          isNull(mediaAssets.deletedAt),
        ),
      )
      .returning({ id: mediaAssets.id });
    return approved.map((row) => row.id);
  }

  /** Lấy danh sách biến thể của sản phẩm */
  async findVariantsByProductId(
    productId: string,
    tx: Tx,
    onlyActive = false,
  ): Promise<ProductVariantEntity[]> {
    const conditions = [
      eq(productVariants.productId, productId),
      isNull(productVariants.deletedAt),
    ];
    if (onlyActive) {
      conditions.push(eq(productVariants.isActive, true));
    }

    return tx
      .select()
      .from(productVariants)
      .where(and(...conditions))
      .orderBy(desc(productVariants.isDefault), asc(productVariants.name));
  }

  /** Lấy danh sách chứng nhận của sản phẩm */
  async findCertificationsByProductId(
    productId: string,
    tx: Tx,
  ): Promise<ProductCertificationEntity[]> {
    return tx
      .select()
      .from(productCertifications)
      .where(
        and(
          eq(productCertifications.productId, productId),
          isNull(productCertifications.deletedAt),
        ),
      )
      .orderBy(desc(productCertifications.isCurrent), desc(productCertifications.createdAt));
  }

  /** Tra cứu Product Entity theo ID */
  async findById(id: string, tx: Tx): Promise<ProductEntity | null> {
    const [row] = await tx
      .select()
      .from(products)
      .where(and(eq(products.id, id), isNull(products.deletedAt)))
      .limit(1);
    return row ?? null;
  }

  /** Tra cứu Product Entity theo Slug */
  async findBySlug(slug: string, tx: Tx): Promise<ProductEntity | null> {
    const [row] = await tx
      .select()
      .from(products)
      .where(and(eq(products.slug, slug), isNull(products.deletedAt)))
      .limit(1);
    return row ?? null;
  }

  /** Admin tra cứu danh sách sản phẩm */
  async findAllForAdmin(
    dto: QueryAdminProductsDto,
    tx: Tx,
  ): Promise<{ items: AdminProductRow[]; total: number }> {
    const conditions: (SQL | undefined)[] = [isNull(products.deletedAt)];

    if (dto.search) {
      conditions.push(ilike(products.name, `%${dto.search}%`));
    }
    if (dto.vendorSlug) {
      conditions.push(
        sql`EXISTS(SELECT 1 FROM public.vendors v WHERE v.id = public.products.vendor_id AND v.slug = ${dto.vendorSlug})`,
      );
    }
    if (dto.categoryId) {
      conditions.push(eq(products.categoryId, dto.categoryId));
    }
    if (dto.status) {
      conditions.push(eq(products.status, dto.status));
    }
    if (dto.isFeatured !== undefined) {
      conditions.push(eq(products.isFeatured, dto.isFeatured));
    }

    const whereClause = and(...conditions);

    const [totalResult] = await tx.select({ val: count() }).from(products).where(whereClause);
    const total = totalResult?.val ?? 0;

    const offset = (dto.page - 1) * dto.limit;
    const direction = dto.sortOrder === 'asc' ? asc : desc;
    // When the shop last sent this product to review: the newest
    // `VENDOR_PRODUCT_SUBMITTED` entry the vendor surface writes on
    // `DRAFT -> PENDING_REVIEW` (`VendorProductsService.submitForReview`).
    // DR-0042 §2 reads the queue's "Ngày đăng" as this moment, not
    // `created_at`, so a product refused and resubmitted moves to the date of
    // the new submission. NULL for a product that reached the queue without
    // that entry (seeded or inserted outside the API). A LATERAL join keeps it
    // one statement for the whole page, served by
    // `idx_audit_logs_resource_action_created`.
    const submitted = tx
      .select({ createdAt: auditLogs.createdAt })
      .from(auditLogs)
      .where(
        and(
          eq(auditLogs.resourceType, 'Product'),
          eq(auditLogs.resourceId, sql`${products.id}::text`),
          eq(auditLogs.action, 'VENDOR_PRODUCT_SUBMITTED'),
        ),
      )
      .orderBy(desc(auditLogs.createdAt))
      .limit(1)
      .as('submitted');

    const items = await tx
      .select({
        product: products,
        vendorName: VENDOR_NAME_SQL,
        categoryName: CATEGORY_NAME_SQL,
        availableStock: AVAILABLE_STOCK_SQL,
        minPriceMinor: MIN_PRICE_SQL,
        currentStarRating: CURRENT_STAR_RATING_SQL,
        packagingSpec: DEFAULT_PACKAGING_SPEC_SQL,
        lengthCm: defaultVariantDimension('length_cm'),
        widthCm: defaultVariantDimension('width_cm'),
        heightCm: defaultVariantDimension('height_cm'),
        submittedAt: submitted.createdAt,
      })
      .from(products)
      .leftJoinLateral(submitted, sql`true`)
      .where(whereClause)
      // Same tiebreaker as the vendor surface: without it two products sharing
      // a sort value drift between pages.
      .orderBy(direction(SORT_TARGETS[dto.sortBy]), desc(products.id))
      .limit(dto.limit)
      .offset(offset);

    return { items, total };
  }

  /** Tạo sản phẩm mới (DRAFT) */
  async createProduct(vendorId: string, dto: CreateProductDto, tx: Tx): Promise<ProductEntity> {
    const [created] = await tx
      .insert(products)
      .values({
        vendorId,
        categoryId: dto.categoryId,
        originProvinceId: dto.originProvinceId,
        name: dto.name,
        slug: dto.slug,
        summary: dto.summary,
        description: dto.description,
        status: 'DRAFT',
      })
      .returning();
    if (!created) {
      throw new Error('Không thể tạo sản phẩm');
    }
    return created;
  }

  /** Cập nhật thông tin cơ bản sản phẩm */
  async updateProduct(id: string, dto: UpdateProductDto, tx: Tx): Promise<ProductEntity | null> {
    const [updated] = await tx
      .update(products)
      .set({
        ...(dto.name !== undefined && { name: dto.name }),
        ...(dto.slug !== undefined && { slug: dto.slug }),
        ...(dto.summary !== undefined && { summary: dto.summary }),
        ...(dto.description !== undefined && { description: dto.description }),
        ...(dto.categoryId !== undefined && { categoryId: dto.categoryId }),
        ...(dto.originProvinceId !== undefined && { originProvinceId: dto.originProvinceId }),
        ...(dto.isFeatured !== undefined && { isFeatured: dto.isFeatured }),
        ...(dto.featuredSortOrder !== undefined && { featuredSortOrder: dto.featuredSortOrder }),
        updatedAt: new Date(),
      })
      .where(and(eq(products.id, id), isNull(products.deletedAt)))
      .returning();
    return updated ?? null;
  }

  /** Lưu kho / Xóa mềm sản phẩm (ARCHIVED) */
  async archiveProduct(id: string, tx: Tx): Promise<void> {
    await tx
      .update(products)
      .set({
        status: 'ARCHIVED',
        deletedAt: new Date(),
        updatedAt: new Date(),
      })
      .where(eq(products.id, id));
  }

  /** Cập nhật trạng thái xuất bản sản phẩm */
  async setPublicationStatus(
    id: string,
    status: 'PUBLISHED' | 'DRAFT',
    publishedAt: Date | null,
    tx: Tx,
  ): Promise<void> {
    await tx
      .update(products)
      .set({
        status,
        publishedAt,
        // Publishing settles any earlier refusal (Q37): a product on sale
        // must not keep telling its shop why it was turned down.
        ...(status === 'PUBLISHED' && CLEARED_REJECTION),
        updatedAt: new Date(),
      })
      .where(eq(products.id, id));
  }

  /**
   * Từ chối: `PENDING_REVIEW` → `DRAFT`, keeping the reasons (Q37).
   *
   * The status predicate is in the `WHERE`, not only in the service, so two
   * reviewers racing on the same row cannot both reject it: the loser updates
   * nothing and gets `null`. The four columns move together, which is what
   * `ck_products_rejection_consistency` requires.
   */
  async rejectProduct(
    id: string,
    input: {
      reasonCodes: ProductRejectionReasonCode[];
      note: string | null;
      rejectedAt: Date;
      rejectedByUserId: string;
    },
    tx: Tx,
  ): Promise<ProductEntity | null> {
    const [updated] = await tx
      .update(products)
      .set({
        status: 'DRAFT',
        publishedAt: null,
        rejectionReasonCodes: input.reasonCodes,
        rejectionNote: input.note,
        rejectedAt: input.rejectedAt,
        rejectedByUserId: input.rejectedByUserId,
        updatedAt: input.rejectedAt,
      })
      .where(
        and(eq(products.id, id), eq(products.status, 'PENDING_REVIEW'), isNull(products.deletedAt)),
      )
      .returning();
    return updated ?? null;
  }

  /** Nhật ký kiểm toán của một lần từ chối, kèm lý do để tra lại sau */
  async auditRejection(actorId: string, product: ProductEntity, tx: Tx): Promise<void> {
    await tx.insert(auditLogs).values({
      actorId,
      vendorId: product.vendorId,
      action: 'PRODUCT_REJECTED',
      resourceType: 'Product',
      resourceId: product.id,
      beforeState: { status: 'PENDING_REVIEW' },
      afterState: {
        status: product.status,
        reasonCodes: product.rejectionReasonCodes,
        note: product.rejectionNote,
      },
    });
  }

  /**
   * The people a shop-level notice goes to: active `OWNER` and `ADMIN`
   * members. `STAFF` is left out on purpose — a refusal is a decision about
   * the catalogue, which staff do not own.
   */
  async findVendorManagerUserIds(vendorId: string, tx: Tx): Promise<string[]> {
    const rows = await tx
      .select({ userId: vendorMemberships.userId })
      .from(vendorMemberships)
      .where(
        and(
          eq(vendorMemberships.vendorId, vendorId),
          inArray(vendorMemberships.role, ['OWNER', 'ADMIN']),
          eq(vendorMemberships.status, 'ACTIVE'),
        ),
      );
    return rows.map((row) => row.userId);
  }

  async insertNotifications(rows: NewUserNotification[], tx: Tx): Promise<void> {
    if (rows.length === 0) return;
    await tx.insert(userNotifications).values(rows);
  }

  /** Tạo biến thể mới cho sản phẩm */
  async createVariant(
    productId: string,
    vendorId: string,
    dto: CreateProductVariantDto,
    tx: Tx,
  ): Promise<ProductVariantEntity> {
    await this.lockProduct(productId, tx);
    if (dto.isDefault) {
      await this.unsetDefaultVariants(productId, tx);
    }
    const [created] = await tx
      .insert(productVariants)
      .values({
        productId,
        vendorId,
        sku: dto.sku,
        name: dto.name,
        priceMinor: BigInt(dto.priceMinor),
        stockQuantity: dto.stockQuantity,
        currencyCode: 'VND',
        isDefault: dto.isDefault,
        isActive: dto.isActive,
        netWeightGrams: dto.netWeightGrams,
        grossWeightGrams: dto.grossWeightGrams,
        lengthCm: dto.lengthCm,
        widthCm: dto.widthCm,
        heightCm: dto.heightCm,
        shelfLifeDays: dto.shelfLifeDays,
        packagingSpec: dto.packagingSpec,
      })
      .returning();
    if (!created) {
      throw new Error('Không thể tạo biến thể');
    }
    return created;
  }

  /** Gỡ cờ mặc định của các biến thể khác */
  async unsetDefaultVariants(productId: string, tx: Tx): Promise<void> {
    await tx
      .update(productVariants)
      .set({ isDefault: false, updatedAt: new Date() })
      .where(and(eq(productVariants.productId, productId), eq(productVariants.isDefault, true)));
  }

  /** Cập nhật biến thể sản phẩm */
  async updateVariant(
    id: string,
    dto: UpdateProductVariantDto,
    tx: Tx,
  ): Promise<ProductVariantEntity | null> {
    const initial = await this.findVariantById(id, tx);
    if (!initial) return null;
    await this.lockProduct(initial.productId, tx);
    const current = await this.findVariantById(id, tx);
    if (!current) return null;
    if (dto.isDefault) {
      await this.unsetDefaultVariants(current.productId, tx);
    }

    const [updated] = await tx
      .update(productVariants)
      .set({
        ...(dto.sku !== undefined && { sku: dto.sku }),
        ...(dto.name !== undefined && { name: dto.name }),
        ...(dto.priceMinor !== undefined && { priceMinor: BigInt(dto.priceMinor) }),
        ...(dto.stockQuantity !== undefined && { stockQuantity: dto.stockQuantity }),
        ...(dto.isDefault !== undefined && { isDefault: dto.isDefault }),
        ...(dto.isActive !== undefined && { isActive: dto.isActive }),
        ...(dto.netWeightGrams !== undefined && { netWeightGrams: dto.netWeightGrams }),
        ...(dto.grossWeightGrams !== undefined && { grossWeightGrams: dto.grossWeightGrams }),
        ...(dto.lengthCm !== undefined && { lengthCm: dto.lengthCm }),
        ...(dto.widthCm !== undefined && { widthCm: dto.widthCm }),
        ...(dto.heightCm !== undefined && { heightCm: dto.heightCm }),
        ...(dto.shelfLifeDays !== undefined && { shelfLifeDays: dto.shelfLifeDays }),
        ...(dto.packagingSpec !== undefined && { packagingSpec: dto.packagingSpec }),
        updatedAt: new Date(),
      })
      .where(and(eq(productVariants.id, id), isNull(productVariants.deletedAt)))
      .returning();
    return updated ?? null;
  }

  /** Tra cứu biến thể theo ID */
  async findVariantById(id: string, tx: Tx): Promise<ProductVariantEntity | null> {
    const [row] = await tx
      .select()
      .from(productVariants)
      .where(and(eq(productVariants.id, id), isNull(productVariants.deletedAt)))
      .limit(1);
    return row ?? null;
  }

  /** Xóa mềm biến thể */
  async archiveVariant(id: string, tx: Tx): Promise<void> {
    await tx
      .update(productVariants)
      .set({
        isActive: false,
        isDefault: false,
        deletedAt: new Date(),
        updatedAt: new Date(),
      })
      .where(eq(productVariants.id, id));
  }

  /** Thay thế toàn bộ album ảnh của sản phẩm */
  async replaceImages(
    productId: string,
    images: { assetId: string; altText?: string | undefined; sortOrder: number }[],
    tx: Tx,
  ): Promise<void> {
    await tx
      .update(productImages)
      .set({ deletedAt: new Date() })
      .where(and(eq(productImages.productId, productId), isNull(productImages.deletedAt)));

    if (images.length > 0) {
      await tx.insert(productImages).values(
        images.map((img) => ({
          productId,
          assetId: img.assetId,
          altText: img.altText,
          sortOrder: img.sortOrder,
        })),
      );
    }
  }

  /** Khai báo chứng nhận OCOP */
  async createCertification(
    productId: string,
    vendorId: string,
    dto: CreateProductCertificationDto,
    tx: Tx,
  ): Promise<ProductCertificationEntity> {
    const [created] = await tx
      .insert(productCertifications)
      .values({
        productId,
        vendorId,
        starRating: dto.starRating,
        certificateNumber: dto.certificateNumber,
        issuingAuthority: dto.issuingAuthority,
        issuedAt: dto.issuedAt,
        expiresAt: dto.expiresAt,
        documentAssetId: dto.documentAssetId,
        isCurrent: false,
        status: 'PENDING',
      })
      .returning();
    if (!created) {
      throw new Error('Không thể tạo chứng nhận');
    }
    return created;
  }

  /** Gỡ cờ chứng nhận hiện hành của các chứng nhận khác */
  async unsetCurrentCertifications(productId: string, tx: Tx): Promise<void> {
    await tx
      .update(productCertifications)
      .set({ isCurrent: false, updatedAt: new Date() })
      .where(
        and(
          eq(productCertifications.productId, productId),
          eq(productCertifications.isCurrent, true),
        ),
      );
  }

  /** Tra cứu chứng nhận theo ID */
  async findCertificationById(id: string, tx: Tx): Promise<ProductCertificationEntity | null> {
    const [row] = await tx
      .select()
      .from(productCertifications)
      .where(and(eq(productCertifications.id, id), isNull(productCertifications.deletedAt)))
      .limit(1);
    return row ?? null;
  }

  /** Cập nhật chứng nhận (khi ở trạng thái PENDING) */
  async updateCertification(
    id: string,
    dto: UpdateProductCertificationDto,
    tx: Tx,
  ): Promise<ProductCertificationEntity | null> {
    const current = await this.findCertificationById(id, tx);
    if (!current) return null;

    const [updated] = await tx
      .update(productCertifications)
      .set({
        ...(dto.certificateNumber !== undefined && {
          certificateNumber: dto.certificateNumber,
        }),
        ...(dto.issuingAuthority !== undefined && {
          issuingAuthority: dto.issuingAuthority,
        }),
        updatedAt: new Date(),
      })
      .where(and(eq(productCertifications.id, id), isNull(productCertifications.deletedAt)))
      .returning();
    return updated ?? null;
  }

  /** Duyệt thẩm định chứng nhận */
  async setCertificationVerification(
    id: string,
    status: 'VERIFIED' | 'REVOKED',
    userId: string,
    tx: Tx,
  ): Promise<ProductCertificationEntity | null> {
    const [updated] = await tx
      .update(productCertifications)
      .set({
        status,
        ...(status === 'VERIFIED' && { verifiedByUserId: userId, verifiedAt: new Date() }),
        isCurrent: status === 'VERIFIED',
        updatedAt: new Date(),
      })
      .where(and(eq(productCertifications.id, id), isNull(productCertifications.deletedAt)))
      .returning();
    return updated ?? null;
  }

  // ===========================================================================
  // Vendor surface (plan/02-vendor-catalog.md §6). Everything below runs in a
  // `vendor`-mode transaction, so RLS already restricts the rows; the explicit
  // `vendor_id` predicate is kept anyway because a platform admin reaching
  // these paths would be in `admin` mode, where RLS restricts nothing.
  // ===========================================================================

  /** Nhật ký kiểm toán cho hành động của gian hàng, có ghi `vendorId` */
  async auditVendorMutation(
    actorId: string,
    vendorId: string,
    resourceId: string,
    action: string,
    tx: Tx,
  ): Promise<void> {
    await tx
      .insert(auditLogs)
      .values({ actorId, vendorId, resourceId, resourceType: 'Product', action });
  }

  /** Gian hàng tra cứu danh sách sản phẩm của chính mình */
  async findAllForVendor(
    vendorId: string,
    dto: QueryVendorProductsDto,
    tx: Tx,
  ): Promise<{ items: VendorProductRow[]; total: number }> {
    const whereClause = and(...this.vendorProductConditions(vendorId, dto));

    const [totalResult] = await tx.select({ val: count() }).from(products).where(whereClause);
    const total = totalResult?.val ?? 0;

    const direction = dto.sortOrder === 'asc' ? asc : desc;
    const items = await tx
      .select({
        product: products,
        availableStock: AVAILABLE_STOCK_SQL,
        minPriceMinor: MIN_PRICE_SQL,
        variantCount: VARIANT_COUNT_SQL,
        currentStarRating: CURRENT_STAR_RATING_SQL,
        currentCertificationExpiresAt: CURRENT_CERT_EXPIRES_AT_SQL,
      })
      .from(products)
      .where(whereClause)
      // `id` as the tiebreaker: two products created in the same millisecond
      // would otherwise drift between pages.
      .orderBy(direction(SORT_TARGETS[dto.sortBy]), desc(products.id))
      .limit(dto.limit)
      .offset((dto.page - 1) * dto.limit);

    return { items, total };
  }

  private vendorProductConditions(
    vendorId: string,
    dto: QueryVendorProductsDto,
  ): (SQL | undefined)[] {
    const conditions: (SQL | undefined)[] = [
      eq(products.vendorId, vendorId),
      isNull(products.deletedAt),
    ];

    if (dto.search) {
      const pattern = `%${dto.search}%`;
      // Name or SKU: a storekeeper looking for one jar knows the SKU, a
      // manager knows the name.
      conditions.push(sql`(
        ${products.name} ILIKE ${pattern}
        OR EXISTS (
          SELECT 1 FROM public.product_variants v
          WHERE v.product_id = public.products.id
            AND v.deleted_at IS NULL
            AND v.sku ILIKE ${pattern}
        )
      )`);
    }
    if (dto.status) {
      conditions.push(eq(products.status, dto.status));
    }
    if (dto.categoryId) {
      conditions.push(eq(products.categoryId, dto.categoryId));
    }
    if (dto.stockState === 'OUT') {
      conditions.push(sql`${AVAILABLE_STOCK_SQL} = 0`);
    }
    if (dto.stockState === 'LOW') {
      conditions.push(
        sql`${AVAILABLE_STOCK_SQL} > 0 AND ${AVAILABLE_STOCK_SQL} <= ${LOW_STOCK_THRESHOLD}`,
      );
    }
    if (dto.stockState === 'IN_STOCK') {
      conditions.push(sql`${AVAILABLE_STOCK_SQL} > ${LOW_STOCK_THRESHOLD}`);
    }
    if (dto.certificationState === 'VALID') {
      conditions.push(
        hasCurrentCertification(
          sql`c.expires_at > statement_timestamp()
              + make_interval(days => ${CERTIFICATION_EXPIRY_WARNING_DAYS}::int)`,
        ),
      );
    }
    if (dto.certificationState === 'EXPIRING') {
      conditions.push(
        hasCurrentCertification(
          sql`c.expires_at > statement_timestamp()
              AND c.expires_at <= statement_timestamp()
              + make_interval(days => ${CERTIFICATION_EXPIRY_WARNING_DAYS}::int)`,
        ),
      );
    }
    if (dto.certificationState === 'EXPIRED') {
      // No current, verified, in-date certificate at all: the product has
      // dropped off the storefront even though its status is still PUBLISHED.
      conditions.push(
        sql`NOT ${hasCurrentCertification(sql`c.expires_at > statement_timestamp()`)}`,
      );
    }

    return conditions;
  }

  /** Lấy biến thể của nhiều sản phẩm trong một truy vấn (tránh N+1) */
  async findVariantsByProductIds(productIds: string[], tx: Tx): Promise<ProductVariantEntity[]> {
    if (productIds.length === 0) return [];
    return tx
      .select()
      .from(productVariants)
      .where(and(inArray(productVariants.productId, productIds), isNull(productVariants.deletedAt)))
      .orderBy(desc(productVariants.isDefault), asc(productVariants.name));
  }

  /**
   * Ảnh đại diện của nhiều sản phẩm trong một truy vấn (tránh N+1)
   *
   * One row per product — the album's first image by `sortOrder`, the same one
   * the detail screen shows first. `DISTINCT ON` keeps the pick in the
   * database: fetching every image of twenty products to use twenty of them is
   * twenty times the rows for the same column.
   */
  async findPrimaryImagesByProductIds(
    productIds: string[],
    tx: Tx,
  ): Promise<{ productId: string; altText: string | null; asset: MediaAssetEntity | null }[]> {
    if (productIds.length === 0) return [];
    return tx
      .selectDistinctOn([productImages.productId], {
        productId: productImages.productId,
        altText: productImages.altText,
        asset: mediaAssets,
      })
      .from(productImages)
      .leftJoin(mediaAssets, eq(productImages.assetId, mediaAssets.id))
      .where(
        and(
          inArray(productImages.productId, productIds),
          isNull(productImages.deletedAt),
          // A refused photo's file is deleted; it must not become the thumbnail.
          sql`${mediaAssets.status} <> 'REJECTED'`,
        ),
      )
      .orderBy(asc(productImages.productId), asc(productImages.sortOrder), asc(productImages.id));
  }

  /**
   * Ba thẻ số đầu trang, đếm trên toàn bộ gian hàng.
   *
   * Counted over every SKU the shop owns, not over the current page: a
   * cooperative with 48 products reading "5 low on stock" from the 20 rows it
   * can see would be reading a number that means nothing.
   */
  async countVendorCatalogStats(vendorId: string, tx: Tx): Promise<VendorCatalogStats> {
    const result = await tx.execute<{ selling: string; low: string; out_of_stock: string }>(sql`
      SELECT
        count(*) FILTER (
          WHERE v.is_active AND v.stock_quantity > 0 AND p.status = 'PUBLISHED'
        ) AS selling,
        count(*) FILTER (
          WHERE v.is_active
            AND v.stock_quantity > 0
            AND v.stock_quantity <= ${LOW_STOCK_THRESHOLD}
        ) AS low,
        count(*) FILTER (WHERE NOT v.is_active OR v.stock_quantity = 0) AS out_of_stock
      FROM public.product_variants v
      JOIN public.products p ON p.id = v.product_id
      WHERE v.vendor_id = ${vendorId}::uuid
        AND v.deleted_at IS NULL
        AND p.deleted_at IS NULL
    `);

    const row = result.rows[0];
    return {
      sellingSkuCount: Number(row?.selling ?? 0),
      lowStockCount: Number(row?.low ?? 0),
      outOfStockCount: Number(row?.out_of_stock ?? 0),
    };
  }

  /** Gian hàng tra cứu chứng nhận OCOP của chính mình */
  async findCertificationsForVendor(
    vendorId: string,
    dto: QueryVendorCertificationsDto,
    tx: Tx,
  ): Promise<{ items: VendorCertificationRow[]; total: number }> {
    const conditions: (SQL | undefined)[] = [
      eq(productCertifications.vendorId, vendorId),
      isNull(productCertifications.deletedAt),
      isNull(products.deletedAt),
    ];

    if (dto.productId) {
      conditions.push(eq(productCertifications.productId, dto.productId));
    }
    if (dto.status) {
      conditions.push(eq(productCertifications.status, dto.status));
    }
    if (dto.isCurrent !== undefined) {
      conditions.push(eq(productCertifications.isCurrent, dto.isCurrent));
    }
    if (dto.state === 'VALID') {
      conditions.push(
        sql`${productCertifications.expiresAt} > statement_timestamp()
            + make_interval(days => ${CERTIFICATION_EXPIRY_WARNING_DAYS}::int)`,
      );
    }
    if (dto.state === 'EXPIRING') {
      conditions.push(
        sql`${productCertifications.expiresAt} > statement_timestamp()
            AND ${productCertifications.expiresAt} <= statement_timestamp()
            + make_interval(days => ${CERTIFICATION_EXPIRY_WARNING_DAYS}::int)`,
      );
    }
    if (dto.state === 'EXPIRED') {
      conditions.push(sql`${productCertifications.expiresAt} <= statement_timestamp()`);
    }

    const whereClause = and(...conditions);
    const direction = dto.sortOrder === 'asc' ? asc : desc;
    const sortColumn =
      dto.sortBy === 'createdAt'
        ? productCertifications.createdAt
        : productCertifications.expiresAt;

    const [totalResult] = await tx
      .select({ val: count() })
      .from(productCertifications)
      .innerJoin(products, eq(products.id, productCertifications.productId))
      .where(whereClause);

    const items = await tx
      .select({
        certification: productCertifications,
        productName: products.name,
        productSlug: products.slug,
        variantCount: sql<number>`(
          SELECT count(*)::int FROM product_variants pv
          WHERE pv.product_id = ${productCertifications.productId} AND pv.deleted_at IS NULL
        )`,
      })
      .from(productCertifications)
      .innerJoin(products, eq(products.id, productCertifications.productId))
      .where(whereClause)
      .orderBy(direction(sortColumn), desc(productCertifications.id))
      .limit(dto.limit)
      .offset((dto.page - 1) * dto.limit);

    return { items, total: totalResult?.val ?? 0 };
  }

  /**
   * The four counters above the certificate table, over the whole shop and not
   * the page (DR-0054). Only the current certificate of each product counts:
   * an old paper that a renewal replaced is history, not a state of the shop.
   * `hiddenProductCount` is what the expiry worker leaves behind: a product
   * whose current certificate lapsed and that is no longer on sale.
   */
  async certificationStatsForVendor(
    vendorId: string,
    tx: Tx,
  ): Promise<{
    validCount: number;
    expiringSoonCount: number;
    expiredCount: number;
    hiddenProductCount: number;
  }> {
    const rows = await tx.execute<{
      valid: number;
      expiring: number;
      expired: number;
      hidden: number;
    }>(sql`
      SELECT
        count(*) FILTER (WHERE pc.expires_at > statement_timestamp())::int AS valid,
        count(*) FILTER (
          WHERE pc.expires_at > statement_timestamp()
            AND pc.expires_at <= statement_timestamp()
              + make_interval(days => ${CERTIFICATION_EXPIRY_WARNING_DAYS}::int)
        )::int AS expiring,
        count(*) FILTER (WHERE pc.expires_at <= statement_timestamp())::int AS expired,
        count(*) FILTER (
          WHERE pc.expires_at <= statement_timestamp() AND p.status <> 'PUBLISHED'
        )::int AS hidden
      FROM product_certifications pc
      JOIN products p ON p.id = pc.product_id AND p.deleted_at IS NULL
      WHERE pc.vendor_id = ${vendorId}
        AND pc.is_current = true
        AND pc.deleted_at IS NULL
    `);
    const row = rows.rows[0];
    return {
      validCount: row?.valid ?? 0,
      expiringSoonCount: row?.expiring ?? 0,
      expiredCount: row?.expired ?? 0,
      hiddenProductCount: row?.hidden ?? 0,
    };
  }

  /** The certificate a renewal would replace, only when it is this shop's. */
  async findCertificationForRenewal(
    id: string,
    vendorId: string,
    tx: Tx,
  ): Promise<ProductCertificationEntity | null> {
    const [row] = await tx
      .select()
      .from(productCertifications)
      .where(
        and(
          eq(productCertifications.id, id),
          eq(productCertifications.vendorId, vendorId),
          isNull(productCertifications.deletedAt),
        ),
      )
      .limit(1)
      .for('update');
    return row ?? null;
  }

  async createRenewal(
    renewed: ProductCertificationEntity,
    dto: CreateRenewalValues,
    tx: Tx,
  ): Promise<ProductCertificationEntity> {
    const [created] = await tx
      .insert(productCertifications)
      .values({
        productId: renewed.productId,
        vendorId: renewed.vendorId,
        starRating: dto.starRating ?? renewed.starRating,
        certificateNumber: dto.certificateNumber,
        issuingAuthority: dto.issuingAuthority,
        issuedAt: dto.issuedAt,
        expiresAt: dto.expiresAt,
        documentAssetId: dto.documentAssetId,
        renewsCertificationId: renewed.id,
        isCurrent: false,
        status: 'PENDING',
      })
      .returning();
    if (!created) throw new Error('Không thể tạo hồ sơ gia hạn');
    return created;
  }

  /**
   * `NEED_INFO → PENDING` with the corrected papers. The reviewer's note is
   * cleared in the same statement: `ck_product_certifications_need_info_note`
   * only demands it while the status is `NEED_INFO`.
   */
  async resubmitRenewal(
    id: string,
    vendorId: string,
    dto: CreateRenewalValues,
    tx: Tx,
  ): Promise<ProductCertificationEntity | null> {
    const [updated] = await tx
      .update(productCertifications)
      .set({
        ...(dto.starRating === undefined ? {} : { starRating: dto.starRating }),
        certificateNumber: dto.certificateNumber,
        issuingAuthority: dto.issuingAuthority,
        issuedAt: dto.issuedAt,
        expiresAt: dto.expiresAt,
        documentAssetId: dto.documentAssetId,
        status: 'PENDING',
        reviewNote: null,
        updatedAt: new Date(),
      })
      .where(
        and(
          eq(productCertifications.id, id),
          eq(productCertifications.vendorId, vendorId),
          eq(productCertifications.status, 'NEED_INFO'),
          isNull(productCertifications.deletedAt),
        ),
      )
      .returning();
    return updated ?? null;
  }

  /**
   * A private document that belongs to this shop. Not `VERIFIED`: a scan
   * stays `PENDING` until the platform reviews the certificate it is attached to.
   */
  async findOwnDocumentAsset(
    assetId: string,
    vendorId: string,
    tx: Tx,
  ): Promise<{ id: string } | null> {
    const [row] = await tx
      .select({ id: mediaAssets.id })
      .from(mediaAssets)
      .where(
        and(
          eq(mediaAssets.id, assetId),
          eq(mediaAssets.vendorId, vendorId),
          eq(mediaAssets.visibility, 'PRIVATE'),
          isNull(mediaAssets.deletedAt),
        ),
      )
      .limit(1);
    return row ?? null;
  }

  /**
   * Whether the category is one a shop could have picked. Run in `vendor`
   * mode, where `categories` shows only active rows: the placeholder category
   * and any later-deactivated one read as absent, which is exactly the set a
   * product must not be submitted under (Q68).
   */
  async isCategoryAssignable(categoryId: string, tx: Tx): Promise<boolean> {
    const [row] = await tx
      .select({ id: categories.id })
      .from(categories)
      .where(
        and(
          eq(categories.id, categoryId),
          eq(categories.isActive, true),
          isNull(categories.deletedAt),
        ),
      )
      .limit(1);
    return row !== undefined;
  }

  /**
   * The platform vouches for a shop's own certificate scan when it verifies the
   * certificate that points at it (DR-0055 §3). Only a still-`PENDING` asset
   * moves, so a second verification is a no-op.
   */
  async markDocumentVerified(assetId: string, tx: Tx): Promise<void> {
    await tx
      .update(mediaAssets)
      .set({ status: 'VERIFIED', updatedAt: new Date() })
      .where(and(eq(mediaAssets.id, assetId), eq(mediaAssets.status, 'PENDING')));
  }

  async findProductNameAndSlug(
    productId: string,
    tx: Tx,
  ): Promise<{ name: string; slug: string } | null> {
    const [row] = await tx
      .select({ name: products.name, slug: products.slug })
      .from(products)
      .where(eq(products.id, productId))
      .limit(1);
    return row ?? null;
  }

  /**
   * Gửi duyệt: `DRAFT` → `PENDING_REVIEW`.
   *
   * One of the two status changes a vendor-mode transaction survives; anything
   * else is refused by `trg_products_vendor_status_guard` with SQLSTATE 42501
   * (DR-0012 Q12, migration 0020). `published_at` is deliberately left
   * untouched — the same trigger refuses a vendor *setting* it.
   */
  async submitProductForReview(id: string, tx: Tx): Promise<ProductEntity | null> {
    const [updated] = await tx
      .update(products)
      // The refusal is wiped in the same statement: the trigger allows a
      // vendor to clear the four rejection columns only together with
      // `DRAFT -> PENDING_REVIEW` (migration 0033).
      .set({ status: 'PENDING_REVIEW', ...CLEARED_REJECTION, updatedAt: new Date() })
      .where(and(eq(products.id, id), eq(products.status, 'DRAFT'), isNull(products.deletedAt)))
      .returning();
    return updated ?? null;
  }

  /**
   * Tạm ẩn: `PUBLISHED` → `DRAFT`, xoá `published_at`.
   *
   * Both columns move in a single statement, because the trigger inspects one
   * row: clearing `published_at` in a second `UPDATE` would be a write to
   * `published_at` on a row that is no longer `PUBLISHED`, and leaving it set
   * would strand a publication date on a draft.
   *
   * `ck_products_published_at` only requires `status <> 'PUBLISHED' OR
   * published_at IS NOT NULL`, so a `DRAFT` with a null date is valid.
   */
  async withdrawProductFromSale(id: string, tx: Tx): Promise<ProductEntity | null> {
    const [updated] = await tx
      .update(products)
      .set({ status: 'DRAFT', publishedAt: null, updatedAt: new Date() })
      .where(and(eq(products.id, id), eq(products.status, 'PUBLISHED'), isNull(products.deletedAt)))
      .returning();
    return updated ?? null;
  }

  /** Cập nhật tồn kho của một biến thể (đường nóng của bảng sửa tại chỗ) */
  async updateVariantStock(
    id: string,
    dto: UpdateVariantStockDto,
    tx: Tx,
  ): Promise<ProductVariantEntity | null> {
    const [updated] = await tx
      .update(productVariants)
      .set({
        stockQuantity: dto.stockQuantity,
        ...(dto.isActive !== undefined && { isActive: dto.isActive }),
        updatedAt: new Date(),
      })
      .where(and(eq(productVariants.id, id), isNull(productVariants.deletedAt)))
      .returning();
    return updated ?? null;
  }
}
