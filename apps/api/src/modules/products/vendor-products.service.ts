import { Inject, Injectable } from '@nestjs/common';

import { type PaginationMeta } from '@repo/shared-types';

import type { AuthContext } from '@/common/index.js';
import { CacheService } from '@/core/cache/index.js';
import type { Tx } from '@/core/database/drizzle.module.js';
import { TransactionManager } from '@/core/database/transaction.manager.js';
import {
  STORAGE_PROVIDER,
  type StorageProvider,
} from '@/integrations/storage/storage.interface.js';

import {
  type CreateProductCertificationDto,
  type CreateProductDto,
  type CreateProductVariantDto,
  type QueryVendorCertificationsDto,
  type QueryVendorProductsDto,
  type RenewProductCertificationDto,
  type UpdateProductVariantDto,
  type UpdateVariantStockDto,
  type UpdateVendorProductDto,
} from './dto/index.js';
import {
  ProductCategoryRequiredError,
  ProductCertificationNotFoundError,
  ProductCertificationStateError,
  ProductNotFoundError,
  ProductPublishedFieldsLockedError,
  ProductSlugConflictError,
  ProductStatusTransitionError,
  ProductVariantDefaultLockedError,
  ProductVariantNotFoundError,
} from './errors/product.errors.js';
import { readProductDetail } from './product-detail.reader.js';
import {
  buildPublicImage,
  toAdminProductVariant,
  toVendorProductCertification,
  toVendorProductSummary,
  type AdminProductDetail,
  type AdminProductVariant,
  type ProductEntity,
  type ProductVariantEntity,
  type PublicImage,
  type VendorCatalogStats,
  type VendorProductCertification,
  type VendorProductCertificationStats,
  type VendorProductSummary,
} from './product.mapper.js';
import { ProductsRepository } from './products.repository.js';
import { readOwnProduct, requireVendorId } from './vendor-product-ownership.js';

export interface VendorProductListMeta extends PaginationMeta {
  stats: VendorCatalogStats;
}

export interface VendorProductListResult {
  items: VendorProductSummary[];
  meta: VendorProductListMeta;
}

export interface VendorCertificationListResult {
  items: VendorProductCertification[];
  meta: PaginationMeta & { stats: VendorProductCertificationStats };
}

/**
 * Fields a published product keeps until the platform reviews it again
 * (DR-0012 Q9). `summary` and `description` are deliberately absent: a
 * cooperative must be able to fix a typo in its own blurb without taking the
 * product off sale.
 */
const PUBLISHED_LOCKED_PRODUCT_FIELDS = ['name', 'slug', 'categoryId', 'originProvinceId'] as const;

/**
 * Same rule for a variant. `priceMinor`, `stockQuantity` and `isActive` stay
 * editable while published — those are the daily operations of a shop — while
 * the packaging spec is what the platform reviewed and what a courier quotes
 * freight from, so it is frozen with the rest.
 */
const PUBLISHED_LOCKED_VARIANT_FIELDS = [
  'sku',
  'name',
  'isDefault',
  'netWeightGrams',
  'grossWeightGrams',
  'lengthCm',
  'widthCm',
  'heightCm',
  'shelfLifeDays',
  'packagingSpec',
] as const;

function lockedFieldsPresent(dto: object, locked: readonly string[]): string[] {
  return locked.filter((field) => Object.hasOwn(dto, field));
}

/**
 * The vendor-facing half of the product module.
 *
 * Separate from `ProductsService` on purpose: that one runs every statement in
 * `admin` mode, where RLS restricts nothing. Everything here goes through
 * `runInRequestContext`, i.e. the `vendor` mode `accessContextFor` bound to the
 * request, so the three layers of plan/02-vendor-catalog.md §6 all apply — the
 * route guard, the `can('manage', Product)` check on the row that was read, and
 * RLS.
 */
@Injectable()
export class VendorProductsService {
  constructor(
    @Inject(ProductsRepository) private readonly repo: ProductsRepository,
    @Inject(TransactionManager) private readonly txManager: TransactionManager,
    @Inject(STORAGE_PROVIDER) private readonly storage: StorageProvider,
    @Inject(CacheService) private readonly cache: CacheService,
  ) {}

  /**
   * A vendor write, followed by retiring the cached catalog.
   *
   * Same contract as `ProductsService.runAsAdminThenInvalidate`: every mutating
   * method goes through here so none can forget, and the bump lands after the
   * commit so a concurrent reader cannot repopulate the new generation from
   * rows that are not visible yet. `withdrawFromSale` is why this matters most
   * — a shop pulling a product has to see it leave the storefront, not wait out
   * a TTL.
   */
  private async runInRequestContextThenInvalidate<T>(fn: (tx: Tx) => Promise<T>): Promise<T> {
    const result = await this.txManager.runInRequestContext(fn);
    await this.cache.invalidateCatalog();
    return result;
  }

  /** Gian hàng tra cứu danh sách sản phẩm của chính mình */
  async listProducts(
    dto: QueryVendorProductsDto,
    user: AuthContext,
  ): Promise<VendorProductListResult> {
    const vendorId = this.requireVendorId(user);

    return this.txManager.runInRequestContext(async (tx) => {
      const { items, total } = await this.repo.findAllForVendor(vendorId, dto, tx);
      const productIds = items.map((row) => row.product.id);
      const variants = await this.repo.findVariantsByProductIds(productIds, tx);
      const images = await this.repo.findPrimaryImagesByProductIds(productIds, tx);
      const stats = await this.repo.countVendorCatalogStats(vendorId, tx);

      const byProduct = new Map<string, ProductVariantEntity[]>();
      for (const variant of variants) {
        const bucket = byProduct.get(variant.productId) ?? [];
        bucket.push(variant);
        byProduct.set(variant.productId, bucket);
      }

      /* One signed URL per product, built here and not in the mapper: the
         mapper has no storage provider, and a row without an asset keeps
         `null` rather than an empty string. */
      const imageByProduct = new Map<string, PublicImage | null>();
      for (const image of images) {
        imageByProduct.set(
          image.productId,
          buildPublicImage(
            image.asset,
            image.asset ? this.storage.getPublicUrl(image.asset.storageKey) : undefined,
            image.altText ?? '',
          ),
        );
      }

      return {
        items: items.map((row) =>
          toVendorProductSummary(
            row,
            byProduct.get(row.product.id) ?? [],
            imageByProduct.get(row.product.id) ?? null,
          ),
        ),
        meta: {
          page: dto.page,
          limit: dto.limit,
          total,
          totalPages: total === 0 ? 0 : Math.ceil(total / dto.limit),
          stats,
        },
      };
    });
  }

  /** Gian hàng xem chi tiết một sản phẩm của chính mình */
  async getProduct(id: string, user: AuthContext): Promise<AdminProductDetail> {
    const vendorId = this.requireVendorId(user);

    return this.txManager.runInRequestContext(async (tx) => {
      await this.readOwnProduct(id, vendorId, user, tx);
      return readProductDetail(this.repo, this.storage, id, tx);
    });
  }

  /** Gian hàng tạo bản thảo sản phẩm mới (DRAFT) */
  async createProduct(dto: CreateProductDto, user: AuthContext): Promise<AdminProductDetail> {
    const vendorId = this.requireVendorId(user);

    return this.runInRequestContextThenInvalidate(async (tx) => {
      /*
       * In vendor mode this only sees the shop's own products, so a slug taken
       * by another cooperative is caught by `uq_products_slug` instead and
       * surfaces as a 409 from the SQLSTATE map. Checking here anyway turns the
       * common case — the vendor reusing its own slug — into a message that
       * names the slug.
       */
      if (await this.repo.findBySlug(dto.slug, tx)) {
        throw new ProductSlugConflictError(dto.slug);
      }

      /*
       * Readable in vendor mode since migration 0020 gave `categories`,
       * `provinces` and `regions` a read branch, so an unknown or deactivated
       * category is a 404 naming the reference rather than a foreign-key
       * violation reported as a generic 409.
       */
      await this.repo.validateReferences(vendorId, dto.categoryId, dto.originProvinceId, tx);
      const created = await this.repo.createProduct(vendorId, dto, tx);
      await this.repo.auditVendorMutation(
        user.id,
        vendorId,
        created.id,
        'VENDOR_PRODUCT_CREATED',
        tx,
      );
      return readProductDetail(this.repo, this.storage, created.id, tx);
    });
  }

  /** Gian hàng cập nhật thông tin sản phẩm của chính mình */
  async updateProduct(
    id: string,
    dto: UpdateVendorProductDto,
    user: AuthContext,
  ): Promise<AdminProductDetail> {
    const vendorId = this.requireVendorId(user);

    return this.runInRequestContextThenInvalidate(async (tx) => {
      await this.repo.lockProduct(id, tx);
      const current = await this.readOwnProduct(id, vendorId, user, tx);

      if (current.status === 'PUBLISHED') {
        const locked = lockedFieldsPresent(dto, PUBLISHED_LOCKED_PRODUCT_FIELDS);
        if (locked.length > 0) throw new ProductPublishedFieldsLockedError(locked);
      }

      if (dto.slug !== undefined && dto.slug !== current.slug) {
        const existing = await this.repo.findBySlug(dto.slug, tx);
        if (existing) throw new ProductSlugConflictError(dto.slug);
      }

      /*
       * The category is only re-validated when it changes: an unchanged id may
       * be the placeholder category, which RLS hides from the shop (DR-0055 §1).
       */
      await this.repo.validateReferences(
        vendorId,
        dto.categoryId !== undefined && dto.categoryId !== current.categoryId
          ? dto.categoryId
          : null,
        dto.originProvinceId ?? current.originProvinceId,
        tx,
      );
      await this.repo.updateProduct(id, dto, tx);
      await this.repo.auditVendorMutation(user.id, vendorId, id, 'VENDOR_PRODUCT_UPDATED', tx);
      return readProductDetail(this.repo, this.storage, id, tx);
    });
  }

  /** Gian hàng thêm biến thể cho sản phẩm của chính mình */
  async createVariant(
    productId: string,
    dto: CreateProductVariantDto,
    user: AuthContext,
  ): Promise<AdminProductDetail> {
    const vendorId = this.requireVendorId(user);

    return this.runInRequestContextThenInvalidate(async (tx) => {
      await this.repo.lockProduct(productId, tx);
      await this.readOwnProduct(productId, vendorId, user, tx);

      await this.repo.createVariant(productId, vendorId, dto, tx);
      await this.repo.auditVendorMutation(
        user.id,
        vendorId,
        productId,
        'VENDOR_VARIANT_CREATED',
        tx,
      );
      return readProductDetail(this.repo, this.storage, productId, tx);
    });
  }

  /** Gian hàng cập nhật biến thể của chính mình */
  async updateVariant(
    variantId: string,
    dto: UpdateProductVariantDto,
    user: AuthContext,
  ): Promise<AdminProductDetail> {
    const vendorId = this.requireVendorId(user);

    return this.runInRequestContextThenInvalidate(async (tx) => {
      const variant = await this.readOwnVariant(variantId, vendorId, tx);
      const product = await this.readOwnProduct(variant.productId, vendorId, user, tx);

      if (product.status === 'PUBLISHED') {
        const locked = lockedFieldsPresent(dto, PUBLISHED_LOCKED_VARIANT_FIELDS);
        if (locked.length > 0) throw new ProductPublishedFieldsLockedError(locked);
      }
      if (variant.isDefault && dto.isActive === false) {
        throw new ProductVariantDefaultLockedError('chuyển sang tạm hết hàng');
      }

      await this.repo.updateVariant(variantId, dto, tx);
      await this.repo.auditVendorMutation(
        user.id,
        vendorId,
        variant.productId,
        'VENDOR_VARIANT_UPDATED',
        tx,
      );
      return readProductDetail(this.repo, this.storage, variant.productId, tx);
    });
  }

  /**
   * Gian hàng cập nhật tồn kho của một biến thể.
   *
   * Allowed in every status, including `PUBLISHED`: stock is the daily
   * operation this whole screen exists for (DR-0012 Q9). Returns the variant
   * alone rather than the whole product, because the stock table saves one
   * cell at a time and reloading the full detail for each would be a dozen
   * round-trips for one edit.
   */
  async updateVariantStock(
    variantId: string,
    dto: UpdateVariantStockDto,
    user: AuthContext,
  ): Promise<AdminProductVariant> {
    const vendorId = this.requireVendorId(user);

    return this.runInRequestContextThenInvalidate(async (tx) => {
      const variant = await this.readOwnVariant(variantId, vendorId, tx);
      await this.readOwnProduct(variant.productId, vendorId, user, tx);

      if (variant.isDefault && dto.isActive === false) {
        throw new ProductVariantDefaultLockedError('chuyển sang tạm hết hàng');
      }

      const updated = await this.repo.updateVariantStock(variantId, dto, tx);
      if (!updated) throw new ProductVariantNotFoundError(variantId);

      await this.repo.auditVendorMutation(
        user.id,
        vendorId,
        variant.productId,
        'VENDOR_VARIANT_STOCK_UPDATED',
        tx,
      );
      return toAdminProductVariant(updated);
    });
  }

  /** Gian hàng xóa mềm một biến thể của chính mình */
  async archiveVariant(variantId: string, user: AuthContext): Promise<void> {
    const vendorId = this.requireVendorId(user);

    return this.runInRequestContextThenInvalidate(async (tx) => {
      const variant = await this.readOwnVariant(variantId, vendorId, tx);
      await this.repo.lockProduct(variant.productId, tx);
      const product = await this.readOwnProduct(variant.productId, vendorId, user, tx);

      // Removing the default variant of a published product drops it from the
      // storefront while `products.status` still says PUBLISHED — the exact
      // "hidden, not withdrawn" trap plan §5.1 warns about.
      if (variant.isDefault && product.status === 'PUBLISHED') {
        throw new ProductVariantDefaultLockedError('xóa khi sản phẩm đang bán');
      }

      await this.repo.archiveVariant(variantId, tx);
      await this.repo.auditVendorMutation(
        user.id,
        vendorId,
        variant.productId,
        'VENDOR_VARIANT_ARCHIVED',
        tx,
      );
    });
  }

  /**
   * Gửi duyệt: `DRAFT` → `PENDING_REVIEW`.
   *
   * The status check happens here, before any SQL, so a vendor that submits an
   * already published product reads "không thể chuyển ... sang PENDING_REVIEW"
   * instead of the bare 403 `trg_products_vendor_status_guard` would raise.
   */
  async submitForReview(id: string, user: AuthContext): Promise<AdminProductDetail> {
    const vendorId = this.requireVendorId(user);

    return this.runInRequestContextThenInvalidate(async (tx) => {
      await this.repo.lockProduct(id, tx);
      const current = await this.readOwnProduct(id, vendorId, user, tx);

      if (current.status !== 'DRAFT') {
        throw new ProductStatusTransitionError(
          current.status,
          'PENDING_REVIEW',
          'Chỉ sản phẩm ở trạng thái bản thảo mới gửi duyệt được.',
        );
      }

      // Q68, recommended default (block): TODO(submit-blocks-placeholder), docs/ai/LANES.md §3.
      if (!(await this.repo.isCategoryAssignable(current.categoryId, tx))) {
        throw new ProductCategoryRequiredError();
      }

      const submitted = await this.repo.submitProductForReview(id, tx);
      if (!submitted) throw new ProductNotFoundError(id);

      await this.repo.auditVendorMutation(user.id, vendorId, id, 'VENDOR_PRODUCT_SUBMITTED', tx);
      return readProductDetail(this.repo, this.storage, id, tx);
    });
  }

  /**
   * Tạm ẩn: `PUBLISHED` → `DRAFT`, và `published_at` về `NULL`.
   *
   * The second transition a vendor owns since migration 0020. It is what
   * DR-0012 Q9 means by "gỡ bán": the product leaves the storefront, keeps its
   * variants and its stock, and goes back through review once the locked
   * fields have been edited. Publishing it again is the platform's call, so
   * `ProductPublicationService` is never reached from here.
   */
  async withdrawFromSale(id: string, user: AuthContext): Promise<AdminProductDetail> {
    const vendorId = this.requireVendorId(user);

    return this.runInRequestContextThenInvalidate(async (tx) => {
      await this.repo.lockProduct(id, tx);
      const current = await this.readOwnProduct(id, vendorId, user, tx);

      if (current.status !== 'PUBLISHED') {
        throw new ProductStatusTransitionError(
          current.status,
          'DRAFT',
          'Chỉ sản phẩm đang bán mới tạm ẩn được.',
        );
      }

      const withdrawn = await this.repo.withdrawProductFromSale(id, tx);
      if (!withdrawn) throw new ProductNotFoundError(id);

      await this.repo.auditVendorMutation(user.id, vendorId, id, 'VENDOR_PRODUCT_UNPUBLISHED', tx);
      return readProductDetail(this.repo, this.storage, id, tx);
    });
  }

  /** Gian hàng tra cứu chứng nhận OCOP của chính mình */
  async listCertifications(
    dto: QueryVendorCertificationsDto,
    user: AuthContext,
  ): Promise<VendorCertificationListResult> {
    const vendorId = this.requireVendorId(user);

    return this.txManager.runInRequestContext(async (tx) => {
      const { items, total } = await this.repo.findCertificationsForVendor(vendorId, dto, tx);
      const stats = await this.repo.certificationStatsForVendor(vendorId, tx);

      return {
        items: items.map(toVendorProductCertification),
        meta: {
          page: dto.page,
          limit: dto.limit,
          total,
          totalPages: total === 0 ? 0 : Math.ceil(total / dto.limit),
          stats,
        },
      };
    });
  }

  /**
   * "Khai chứng nhận mới": a first certificate for a product that has none, left
   * `PENDING` for the platform to verify (DR-0055 §3). The product has to be
   * the shop's own and the paper one of its own uploads.
   *
   * Two 409s (Q69, recommended default; TODO(Q69), docs/ai/LANES.md §3), both
   * under `lockProduct` so two concurrent requests cannot both pass: the product already has a current certificate (the answer is
   * the renewal endpoint), or it already has an open declaration waiting for
   * the platform. `uq_product_certifications_open_renewal` only covers
   * renewals, so the second rule lives here.
   */
  async createCertification(
    productId: string,
    dto: CreateProductCertificationDto,
    user: AuthContext,
  ): Promise<VendorProductCertification> {
    const vendorId = this.requireVendorId(user);

    return this.txManager.runInRequestContext(async (tx) => {
      await this.repo.lockProduct(productId, tx);
      const product = await this.readOwnProduct(productId, vendorId, user, tx);

      const existing = await this.repo.findCertificationsByProductId(productId, tx);
      if (existing.some((cert) => cert.isCurrent && cert.status === 'VERIFIED')) {
        throw new ProductCertificationStateError(
          'Sản phẩm đã có chứng nhận hiện hành; hãy nộp hồ sơ gia hạn thay vì khai mới',
        );
      }
      if (
        existing.some(
          (cert) =>
            cert.renewsCertificationId === null &&
            (cert.status === 'PENDING' || cert.status === 'NEED_INFO'),
        )
      ) {
        throw new ProductCertificationStateError(
          'Sản phẩm đã có một chứng nhận khai mới đang chờ sàn xử lý',
        );
      }

      const asset = await this.repo.findOwnDocumentAsset(dto.documentAssetId, vendorId, tx);
      if (asset === null) {
        throw new ProductCertificationStateError(
          'Tài liệu chứng nhận không tồn tại hoặc không thuộc gian hàng',
        );
      }

      const created = await this.repo.createCertification(productId, vendorId, dto, tx);
      await this.repo.auditVendorMutation(
        user.id,
        vendorId,
        productId,
        'VENDOR_PRODUCT_CERTIFICATION_DECLARED',
        tx,
      );

      return toVendorProductCertification({
        certification: created,
        productName: product.name,
        productSlug: product.slug,
        variantCount: 0,
      });
    });
  }

  /**
   * "Nộp hồ sơ gia hạn": a new `PENDING` certificate that points at the one it
   * replaces. One open renewal per certificate is the database's rule
   * (`uq_product_certifications_open_renewal`); a second attempt surfaces as a
   * conflict, never as a duplicate row. The old certificate keeps `is_current`
   * until the platform verifies the new one (DR-0054 Q5).
   */
  async renewCertification(
    id: string,
    dto: RenewProductCertificationDto,
    user: AuthContext,
  ): Promise<VendorProductCertification> {
    const vendorId = this.requireVendorId(user);

    return this.txManager.runInRequestContext(async (tx) => {
      const renewed = await this.repo.findCertificationForRenewal(id, vendorId, tx);
      if (renewed === null) throw new ProductCertificationNotFoundError(id);
      if (renewed.status !== 'VERIFIED' || !renewed.isCurrent) {
        throw new ProductCertificationStateError(
          'Chỉ gia hạn được chứng nhận đang là bản hiện hành đã được duyệt',
        );
      }

      const asset = await this.repo.findOwnDocumentAsset(dto.documentAssetId, vendorId, tx);
      if (asset === null) {
        throw new ProductCertificationStateError(
          'Tài liệu gia hạn không tồn tại hoặc không thuộc gian hàng',
        );
      }

      const created = await this.repo.createRenewal(renewed, dto, tx);
      await this.repo.auditVendorMutation(
        user.id,
        vendorId,
        renewed.productId,
        'VENDOR_PRODUCT_CERTIFICATION_RENEWAL_SUBMITTED',
        tx,
      );

      const product = await this.repo.findProductNameAndSlug(created.productId, tx);
      return toVendorProductCertification({
        certification: created,
        productName: product?.name ?? '',
        productSlug: product?.slug ?? '',
        variantCount: 0,
      });
    });
  }

  /**
   * "Bổ sung hồ sơ": the one way a renewal the platform sent back as
   * `NEED_INFO` returns to the desk. The shop corrects the papers and the
   * status goes back to `PENDING`; nothing else about the renewal changes.
   */
  async resubmitRenewal(
    id: string,
    dto: RenewProductCertificationDto,
    user: AuthContext,
  ): Promise<VendorProductCertification> {
    const vendorId = this.requireVendorId(user);

    return this.txManager.runInRequestContext(async (tx) => {
      const current = await this.repo.findCertificationForRenewal(id, vendorId, tx);
      if (current === null) throw new ProductCertificationNotFoundError(id);
      if (current.status !== 'NEED_INFO' || current.renewsCertificationId === null) {
        throw new ProductCertificationStateError(
          'Chỉ bổ sung được hồ sơ gia hạn mà sàn đã yêu cầu bổ sung thông tin',
        );
      }

      const asset = await this.repo.findOwnDocumentAsset(dto.documentAssetId, vendorId, tx);
      if (asset === null) {
        throw new ProductCertificationStateError(
          'Tài liệu gia hạn không tồn tại hoặc không thuộc gian hàng',
        );
      }

      const updated = await this.repo.resubmitRenewal(id, vendorId, dto, tx);
      if (updated === null) throw new ProductCertificationNotFoundError(id);
      await this.repo.auditVendorMutation(
        user.id,
        vendorId,
        current.productId,
        'VENDOR_PRODUCT_CERTIFICATION_RENEWAL_RESUBMITTED',
        tx,
      );

      const product = await this.repo.findProductNameAndSlug(updated.productId, tx);
      return toVendorProductCertification({
        certification: updated,
        productName: product?.name ?? '',
        productSlug: product?.slug ?? '',
        variantCount: 0,
      });
    });
  }

  private requireVendorId(user: AuthContext): string {
    return requireVendorId(user);
  }

  private async readOwnProduct(
    id: string,
    vendorId: string,
    user: AuthContext,
    tx: Tx,
  ): Promise<ProductEntity> {
    return readOwnProduct(this.repo, id, vendorId, user, tx);
  }

  private async readOwnVariant(
    variantId: string,
    vendorId: string,
    tx: Tx,
  ): Promise<ProductVariantEntity> {
    const variant = await this.repo.findVariantById(variantId, tx);
    if (variant?.vendorId !== vendorId) {
      throw new ProductVariantNotFoundError(variantId);
    }
    return variant;
  }
}
