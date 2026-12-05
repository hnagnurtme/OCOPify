import { Inject, Injectable } from '@nestjs/common';

import type { PaginationMeta } from '@repo/shared-types';

import { CACHE_NAMESPACE, CacheService, type Cacheable } from '@/core/cache/index.js';
import type { Tx } from '@/core/database/drizzle.module.js';
import { TransactionManager } from '@/core/database/transaction.manager.js';
import { ResourceNotFoundError } from '@/core/errors/app.error.js';
import {
  STORAGE_PROVIDER,
  type StorageProvider,
} from '@/integrations/storage/storage.interface.js';
import { MediaService } from '@/modules/media/index.js';

import {
  type CreateProductCertificationDto,
  type CreateProductDto,
  type CreateProductVariantDto,
  type QueryAdminProductsDto,
  type QueryProductsDto,
  type RejectProductDto,
  type UpdateProductCertificationDto,
  type UpdateProductImagesDto,
  type UpdateProductVariantDto,
  type UpdateProductDto,
} from './dto/index.js';
import {
  ProductNotFoundError,
  ProductSlugConflictError,
  ProductStatusTransitionError,
  ProductVariantNotFoundError,
} from './errors/product.errors.js';
import { ProductCertificationService } from './product-certification.service.js';
import { CERT_LINK_TTL_SECONDS, readProductDetail } from './product-detail.reader.js';
import { ProductPublicationService } from './product-publication.service.js';
import { buildProductRejectionNotification } from './product-rejection.js';
import {
  toAdminProductSummary,
  toProductCard,
  toProductDetail,
  type AdminProductDetail,
  type AdminProductSummary,
  type ProductCard,
  type ProductDetail,
  type PublicImage,
} from './product.mapper.js';
import { ProductsPublicRepository } from './products-public.repository.js';
import { ProductsRepository } from './products.repository.js';
import type { ProductFacets } from './products.response.js';
import { ReviewsRepository } from './reviews.repository.js';

export interface PaginatedResult<T> {
  items: T[];
  meta: PaginationMeta;
}

/**
 * Every field of `QueryProductsDto`, in a fixed order, as the cache key of a
 * public product listing.
 *
 * Written out field by field rather than hashing the DTO object: a filter added
 * to the schema but not to this list would silently make two different result
 * sets share one key, and the listing is destructured so that omission is a
 * compile error instead.
 */
function publicProductsCacheKey(dto: QueryProductsDto): Cacheable[] {
  const {
    page,
    limit,
    search,
    categorySlug,
    regionCode,
    provinceCode,
    provinceCodes,
    ocopStarRating,
    ocopStarRatings,
    isFeatured,
    minPriceMinor,
    maxPriceMinor,
    sortBy,
    sortOrder,
  } = dto;

  return [
    page,
    limit,
    search ?? null,
    categorySlug ?? null,
    regionCode ?? null,
    provinceCode ?? null,
    provinceCodes && provinceCodes.length > 0 ? provinceCodes.slice().sort().join(',') : null,
    ocopStarRating ?? null,
    ocopStarRatings && ocopStarRatings.length > 0 ? ocopStarRatings.slice().sort().join(',') : null,
    isFeatured ?? null,
    minPriceMinor ?? null,
    maxPriceMinor ?? null,
    sortBy,
    sortOrder,
  ];
}

@Injectable()
export class ProductsService {
  constructor(
    @Inject(ProductsRepository) private readonly repo: ProductsRepository,
    @Inject(ProductPublicationService)
    private readonly publicationService: ProductPublicationService,
    @Inject(ProductCertificationService)
    private readonly certificationService: ProductCertificationService,
    @Inject(TransactionManager) private readonly txManager: TransactionManager,
    @Inject(STORAGE_PROVIDER) private readonly storage: StorageProvider,
    @Inject(MediaService) private readonly media: MediaService,
    @Inject(ProductsPublicRepository) private readonly publicRepo: ProductsPublicRepository,
    @Inject(CacheService) private readonly cache: CacheService,
    @Inject(ReviewsRepository) private readonly reviewsRepo?: ReviewsRepository,
  ) {}

  /** Internal batch API. Caller retains its transaction; eligibility is always checked. */
  async getPublicCardsByIds(ids: string[], tx: Tx): Promise<ProductCard[]> {
    if (ids.length === 0) return [];
    const uniqueIds = [...new Set(ids)];
    const { items } = await this.publicRepo.findPublicProducts(
      {
        page: 1,
        limit: uniqueIds.length,
        sortBy: 'publishedAt',
        sortOrder: 'desc',
      },
      tx,
      undefined,
      uniqueIds,
    );
    return items.map((row) =>
      toProductCard(
        row,
        row.thumbnailAsset ? this.storage.getPublicUrl(row.thumbnailAsset.storageKey) : undefined,
      ),
    );
  }

  async getPublicVariantsByIds(
    ids: string[],
    tx: Tx,
  ): Promise<
    {
      variantId: string;
      variantName: string;
      priceMinor: number;
      currencyCode: string;
      product: ProductCard;
    }[]
  > {
    const variants = await this.publicRepo.findPublicVariantsByIds(ids, tx);
    const cards = await this.getPublicCardsByIds(
      variants.map((variant) => variant.productId),
      tx,
    );
    const byId = new Map(cards.map((card) => [card.id, card]));
    return variants.flatMap((variant) => {
      const product = byId.get(variant.productId);
      return product
        ? [
            {
              variantId: variant.id,
              variantName: variant.name,
              priceMinor: Number(variant.priceMinor),
              currencyCode: variant.currencyCode,
              product,
            },
          ]
        : [];
    });
  }

  /** Lấy danh sách sản phẩm công khai trên Storefront (Trang chủ / Danh mục / Bộ lọc) */
  async getPublicProducts(dto: QueryProductsDto): Promise<PaginatedResult<ProductCard>> {
    /* The DTO is the whole cache key: two requests differing by one filter are
       two different result sets. It is spread field by field rather than passed
       as an object so that adding a filter to the DTO without adding it here
       becomes a type error instead of a wrong cache hit. */
    return this.cache.getOrSet(CACHE_NAMESPACE.publicProducts, publicProductsCacheKey(dto), () =>
      this.loadPublicProducts(dto),
    );
  }

  private async loadPublicProducts(dto: QueryProductsDto): Promise<PaginatedResult<ProductCard>> {
    return this.txManager.runAsPublic(async (tx) => {
      const { items, total } = await this.publicRepo.findPublicProducts(dto, tx);

      const data = items.map((row) => {
        const thumbUrl = row.thumbnailAsset
          ? this.storage.getPublicUrl(row.thumbnailAsset.storageKey)
          : undefined;
        return toProductCard(row, thumbUrl);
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

  /** Đếm sản phẩm công khai theo hạng sao và theo tỉnh cho bộ lọc Storefront */
  async getPublicProductFacets(dto: QueryProductsDto): Promise<ProductFacets> {
    return this.cache.getOrSet(
      CACHE_NAMESPACE.publicProductFacets,
      publicProductsCacheKey(dto),
      () =>
        this.txManager.runAsPublic(async (tx) => {
          const { stars, provinces } = await this.publicRepo.countPublicProductFacets(dto, tx);
          return {
            stars: stars
              .filter((r): r is { value: 3 | 4 | 5; count: number } => [3, 4, 5].includes(r.value))
              .sort((a, b) => b.value - a.value),
            provinces,
          };
        }),
    );
  }

  /** Xem chi tiết sản phẩm công khai theo Slug */
  async getPublicProductBySlug(slug: string): Promise<ProductDetail> {
    return this.cache.getOrSet(CACHE_NAMESPACE.publicProductDetail, [slug], () =>
      this.loadPublicProductBySlug(slug),
    );
  }

  private async loadPublicProductBySlug(slug: string): Promise<ProductDetail> {
    const publicSnapshot = await this.txManager.runAsPublic(async (tx) => {
      const row = await this.publicRepo.findPublicBySlug(slug, tx);
      if (!row) {
        throw new ProductNotFoundError(slug);
      }

      const [ratingSummary, imageRows, variants] = await Promise.all([
        this.reviewsRepo
          ? this.reviewsRepo.getRatingSummary(row.product.id, tx)
          : Promise.resolve(undefined),
        this.repo.findImagesByProductId(row.product.id, tx),
        this.repo.findVariantsByProductId(row.product.id, tx, true),
      ]);

      const images: PublicImage[] = [];
      for (const img of imageRows) {
        if (img.asset?.visibility === 'PUBLIC' && !img.asset.deletedAt) {
          images.push({
            url: this.storage.getPublicUrl(img.asset.storageKey),
            altText: img.entity.altText ?? row.product.name,
            width: img.asset.width,
            height: img.asset.height,
          });
        }
      }

      const thumbUrl = row.thumbnailAsset
        ? this.storage.getPublicUrl(row.thumbnailAsset.storageKey)
        : undefined;

      return { row, ratingSummary, images, variants, thumbUrl };
    });

    /*
     * Bản chụp Quyết định OCOP nằm trong bucket private (`visibility = 'PRIVATE'`,
     * `status = 'VERIFIED'`, DR-0023 & DR-0034), nên nhánh `public` của
     * `media_assets_access_policy` không mở bảng `media_assets` cho truy vấn tự do.
     * Chỉ sau khi `runAsPublic` xác thực sản phẩm và chứng nhận đương nhiệm đang
     * `VERIFIED` còn hiệu lực, server mới đọc đúng `documentAssetId` đó và ký URL
     * 600 giây (dài hơn `CATALOG_TTL_SECONDS = 60` giây của cache danh mục).
     */
    let certDocumentUrl: string | undefined;
    const documentAssetId = publicSnapshot.row.currentCertification.documentAssetId;
    if (documentAssetId) {
      const certAsset = await this.txManager.runAsAdmin(
        'products:public-certification-document',
        (tx) => this.media.findAssetById(documentAssetId, tx),
      );
      if (certAsset && !certAsset.deletedAt) {
        if (certAsset.visibility === 'PUBLIC' && certAsset.status === 'PUBLISHED') {
          certDocumentUrl = this.storage.getPublicUrl(certAsset.storageKey);
        } else if (certAsset.visibility === 'PRIVATE' && certAsset.status === 'VERIFIED') {
          certDocumentUrl = await this.storage.generateSignedDownloadUrl(
            certAsset.storageKey,
            CERT_LINK_TTL_SECONDS,
          );
        }
      }
    }

    return toProductDetail(
      publicSnapshot.row,
      publicSnapshot.thumbUrl,
      publicSnapshot.images,
      publicSnapshot.variants,
      publicSnapshot.row.currentCertification,
      certDocumentUrl,
      publicSnapshot.ratingSummary,
    );
  }

  /** Lấy danh sách sản phẩm thuộc một HTX (Storefront) */
  async getVendorPublicProducts(
    vendorSlug: string,
    dto: QueryProductsDto,
  ): Promise<PaginatedResult<ProductCard>> {
    return this.cache.getOrSet(
      CACHE_NAMESPACE.vendorPublicProducts,
      [vendorSlug, ...publicProductsCacheKey(dto)],
      () => this.loadVendorPublicProducts(vendorSlug, dto),
    );
  }

  private async loadVendorPublicProducts(
    vendorSlug: string,
    dto: QueryProductsDto,
  ): Promise<PaginatedResult<ProductCard>> {
    return this.txManager.runAsPublic(async (tx) => {
      if (!(await this.publicRepo.findPublicVendorBySlug(vendorSlug, tx)))
        throw new ResourceNotFoundError('Vendor', vendorSlug);
      const { items, total } = await this.publicRepo.findPublicProducts(dto, tx, vendorSlug);

      const data = items.map((row) => {
        const thumbUrl = row.thumbnailAsset
          ? this.storage.getPublicUrl(row.thumbnailAsset.storageKey)
          : undefined;
        return toProductCard(row, thumbUrl);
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

  /** Hàm phục vụ liên module: Lấy số lượng sản phẩm thật của HTX */
  async getVendorLiveProductCounts(
    vendorId: string,
  ): Promise<{ publishedProductCount: number; fiveStarProductCount: number }> {
    return this.cache.getOrSet(CACHE_NAMESPACE.vendorLiveCounts, [vendorId], () =>
      this.loadVendorLiveProductCounts(vendorId),
    );
  }

  private async loadVendorLiveProductCounts(
    vendorId: string,
  ): Promise<{ publishedProductCount: number; fiveStarProductCount: number }> {
    return this.txManager.runAsPublic(async (tx) => {
      const { publishedCount, fiveStarCount } = await this.publicRepo.countLiveProductsByVendor(
        vendorId,
        tx,
      );
      return {
        publishedProductCount: publishedCount,
        fiveStarProductCount: fiveStarCount,
      };
    });
  }

  /** Admin tra cứu danh sách toàn bộ sản phẩm */
  async getProductsForAdmin(
    dto: QueryAdminProductsDto,
    userId: string,
  ): Promise<PaginatedResult<AdminProductSummary>> {
    return this.txManager.runAsAdmin(userId, async (tx) => {
      const { items, total } = await this.repo.findAllForAdmin(dto, tx);

      // One statement for the whole page: the shop name, the category name,
      // the cheapest price, the sellable stock and the star rating all arrive
      // as correlated sub-selects on the list query, so adding a column here
      // never adds a query per row.
      const data: AdminProductSummary[] = items.map(toAdminProductSummary);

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

  /** Admin xem chi tiết quản trị sản phẩm */
  async getProductByIdForAdmin(id: string, userId: string): Promise<AdminProductDetail> {
    return this.txManager.runAsAdmin(userId, (tx) => this.readAdminDetail(id, tx));
  }

  private async readAdminDetail(id: string, tx: Tx): Promise<AdminProductDetail> {
    return readProductDetail(this.repo, this.storage, id, tx);
  }

  /** Admin tạo mới sản phẩm cho một HTX */
  async createProduct(
    vendorId: string,
    dto: CreateProductDto,
    userId: string,
  ): Promise<AdminProductDetail> {
    return this.runAsAdminThenInvalidate(userId, async (tx) => {
      const existing = await this.repo.findBySlug(dto.slug, tx);
      if (existing) {
        throw new ProductSlugConflictError(dto.slug);
      }

      await this.repo.validateReferences(vendorId, dto.categoryId, dto.originProvinceId, tx);
      const created = await this.repo.createProduct(vendorId, dto, tx);
      await this.repo.auditMutation(userId, created.id, 'PRODUCT_CREATED', tx);
      return this.readAdminDetail(created.id, tx);
    });
  }

  /** Admin cập nhật thông tin sản phẩm */
  async updateProduct(
    id: string,
    dto: UpdateProductDto,
    userId: string,
  ): Promise<AdminProductDetail> {
    return this.runAsAdminThenInvalidate(userId, async (tx) => {
      await this.repo.lockProduct(id, tx);
      const current = await this.repo.findById(id, tx);
      if (!current) throw new ProductNotFoundError(id);

      if (dto.slug && dto.slug !== current.slug) {
        const existing = await this.repo.findBySlug(dto.slug, tx);
        if (existing) throw new ProductSlugConflictError(dto.slug);
      }

      await this.repo.validateReferences(
        current.vendorId,
        dto.categoryId ?? current.categoryId,
        dto.originProvinceId ?? current.originProvinceId,
        tx,
      );
      await this.repo.updateProduct(id, dto, tx);
      await this.repo.auditMutation(userId, id, 'PRODUCT_UPDATED', tx);
      return this.readAdminDetail(id, tx);
    });
  }

  /** Admin lưu kho / xóa mềm sản phẩm */
  async archiveProduct(id: string, userId: string): Promise<void> {
    return this.runAsAdminThenInvalidate(userId, async (tx) => {
      await this.repo.lockProduct(id, tx);
      const current = await this.repo.findById(id, tx);
      if (!current) throw new ProductNotFoundError(id);

      await this.repo.archiveProduct(id, tx);
      await this.repo.auditMutation(userId, id, 'PRODUCT_ARCHIVED', tx);
    });
  }

  /** Admin thêm biến thể cho sản phẩm */
  async createVariant(
    productId: string,
    dto: CreateProductVariantDto,
    userId: string,
  ): Promise<AdminProductDetail> {
    return this.runAsAdminThenInvalidate(userId, async (tx) => {
      await this.repo.lockProduct(productId, tx);
      const product = await this.repo.findById(productId, tx);
      if (!product) throw new ProductNotFoundError(productId);

      await this.repo.createVariant(productId, product.vendorId, dto, tx);
      await this.repo.auditMutation(userId, productId, 'PRODUCT_VARIANT_CREATED', tx);
      return this.readAdminDetail(productId, tx);
    });
  }

  /** Admin cập nhật biến thể */
  async updateVariant(
    variantId: string,
    dto: UpdateProductVariantDto,
    userId: string,
  ): Promise<AdminProductDetail> {
    return this.runAsAdminThenInvalidate(userId, async (tx) => {
      const current = await this.repo.findVariantById(variantId, tx);
      if (!current) throw new ProductVariantNotFoundError(variantId);

      await this.repo.updateVariant(variantId, dto, tx);
      await this.repo.auditMutation(userId, current.productId, 'PRODUCT_VARIANT_UPDATED', tx);
      return this.readAdminDetail(current.productId, tx);
    });
  }

  /** Admin xóa biến thể */
  async archiveVariant(variantId: string, userId: string): Promise<void> {
    return this.runAsAdminThenInvalidate(userId, async (tx) => {
      const current = await this.repo.findVariantById(variantId, tx);
      if (!current) throw new ProductVariantNotFoundError(variantId);

      await this.repo.lockProduct(current.productId, tx);
      await this.repo.archiveVariant(variantId, tx);
      await this.repo.auditMutation(userId, current.productId, 'PRODUCT_VARIANT_ARCHIVED', tx);
    });
  }

  /** Admin cập nhật bộ sưu tập ảnh sản phẩm */
  async updateImages(
    productId: string,
    dto: UpdateProductImagesDto,
    userId: string,
  ): Promise<AdminProductDetail> {
    return this.runAsAdminThenInvalidate(userId, async (tx) => {
      await this.repo.lockProduct(productId, tx);
      const product = await this.repo.findById(productId, tx);
      if (!product) throw new ProductNotFoundError(productId);

      await this.media.requirePublicImages(
        dto.images.map((image) => image.assetId),
        tx,
      );
      await this.repo.replaceImages(productId, dto.images, tx);
      await this.repo.auditMutation(userId, productId, 'PRODUCT_IMAGES_UPDATED', tx);
      return this.readAdminDetail(productId, tx);
    });
  }

  /** Admin khai báo chứng nhận OCOP mới */
  async createCertification(
    productId: string,
    dto: CreateProductCertificationDto,
    userId: string,
  ): Promise<AdminProductDetail> {
    return this.runAsAdminThenInvalidate(userId, async (tx) => {
      await this.repo.lockProduct(productId, tx);
      await this.certificationService.createCertification(productId, dto, tx);
      await this.repo.auditMutation(userId, productId, 'PRODUCT_CERTIFICATION_CREATED', tx);
      return this.readAdminDetail(productId, tx);
    });
  }

  /** Admin cập nhật chứng nhận OCOP */
  async updateCertification(
    certId: string,
    dto: UpdateProductCertificationDto,
    userId: string,
  ): Promise<void> {
    return this.runAsAdminThenInvalidate(userId, async (tx) => {
      await this.certificationService.updateCertification(certId, dto, tx);
    });
  }

  /** Admin duyệt chứng nhận OCOP */
  async verifyCertification(certId: string, userId: string): Promise<void> {
    return this.runAsAdminThenInvalidate(userId, async (tx) => {
      await this.certificationService.verifyCertification(certId, userId, tx);
    });
  }

  /** Admin thu hồi chứng nhận OCOP */
  async revokeCertification(certId: string, userId: string): Promise<void> {
    return this.runAsAdminThenInvalidate(userId, async (tx) => {
      await this.certificationService.revokeCertification(certId, userId, tx);
    });
  }

  /** Admin duyệt xuất bản sản phẩm (PUBLISHED) */
  async publishProduct(productId: string, userId: string): Promise<AdminProductDetail> {
    return this.runAsAdminThenInvalidate(userId, async (tx) => {
      await this.publicationService.publishProduct(productId, tx, userId);
      await this.repo.auditMutation(userId, productId, 'PRODUCT_PUBLISHED', tx);
      return this.readAdminDetail(productId, tx);
    });
  }

  /** Admin rút sản phẩm về bản thảo (DRAFT) */
  async unpublishProduct(productId: string, userId: string): Promise<AdminProductDetail> {
    return this.runAsAdminThenInvalidate(userId, async (tx) => {
      await this.publicationService.unpublishProduct(productId, tx);
      await this.repo.auditMutation(userId, productId, 'PRODUCT_UNPUBLISHED', tx);
      return this.readAdminDetail(productId, tx);
    });
  }

  /**
   * Admin từ chối sản phẩm đang chờ duyệt (Q37): `PENDING_REVIEW` → `DRAFT`,
   * keeping the reasons for the shop to read, and one in-app notice to each
   * active `OWNER`/`ADMIN` member of the shop.
   *
   * Only from `PENDING_REVIEW`: rejecting a draft would stamp a refusal on
   * something nobody submitted, and rejecting a product on sale is
   * `DELETE …/publication`, a different act with a different dialog. Any other
   * status is a 409 naming the current one.
   *
   * The notices are written inside the same transaction as the refusal, so a
   * shop never receives a notice about a rejection that rolled back.
   */
  async rejectProduct(
    productId: string,
    dto: RejectProductDto,
    userId: string,
  ): Promise<AdminProductDetail> {
    return this.runAsAdminThenInvalidate(userId, async (tx) => {
      await this.repo.lockProduct(productId, tx);
      const current = await this.repo.findById(productId, tx);
      if (current?.deletedAt !== null) throw new ProductNotFoundError(productId);

      if (current.status !== 'PENDING_REVIEW') {
        throw new ProductStatusTransitionError(
          current.status,
          'DRAFT',
          'Chỉ từ chối được sản phẩm đang chờ duyệt.',
        );
      }

      const note = dto.note === undefined || dto.note === '' ? null : dto.note;
      const rejected = await this.repo.rejectProduct(
        productId,
        {
          reasonCodes: [...new Set(dto.reasonCodes)],
          note,
          rejectedAt: new Date(),
          rejectedByUserId: userId,
        },
        tx,
      );
      if (!rejected?.rejectedAt || !rejected.rejectionReasonCodes) {
        throw new ProductNotFoundError(productId);
      }

      await this.repo.auditRejection(userId, rejected, tx);

      const { rejectedAt, rejectionReasonCodes } = rejected;
      const recipients = await this.repo.findVendorManagerUserIds(rejected.vendorId, tx);
      await this.repo.insertNotifications(
        recipients.map((recipientId) =>
          buildProductRejectionNotification({
            userId: recipientId,
            productId,
            productName: rejected.name,
            reasonCodes: rejectionReasonCodes,
            rejectedAt,
          }),
        ),
        tx,
      );

      return this.readAdminDetail(productId, tx);
    });
  }

  /**
   * An admin write, followed by retiring the cached catalog.
   *
   * Every mutating method here goes through this instead of calling
   * `runAsAdmin` directly, because the alternative is remembering to invalidate
   * at thirteen call sites. Revoking a certification is what proved the point:
   * it unpublishes the product deep inside `ProductCertificationService`, so a
   * hand-placed bump on publish and unpublish alone left the storefront serving
   * a product that had just lost its certificate.
   *
   * The bump lands after the commit, never inside it. Issued while the
   * transaction is still open, a concurrent reader could repopulate the new
   * generation from rows nobody can see yet and pin that stale answer for a
   * whole TTL.
   *
   * Some of these writes — a variant's stock, an image's alt text — cannot
   * change what the storefront shows. They invalidate anyway: an unnecessary
   * bump costs cache misses, a missing one serves wrong data.
   */
  private async runAsAdminThenInvalidate<T>(
    userId: string,
    fn: (tx: Tx) => Promise<T>,
  ): Promise<T> {
    const result = await this.txManager.runAsAdmin(userId, fn);
    await this.cache.invalidateCatalog();
    return result;
  }
}
