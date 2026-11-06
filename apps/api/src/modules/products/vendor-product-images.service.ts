import { Inject, Injectable } from '@nestjs/common';

import type { AuthContext } from '@/common/index.js';
import { CacheService } from '@/core/cache/index.js';
import type { Tx } from '@/core/database/drizzle.module.js';
import { TransactionManager } from '@/core/database/transaction.manager.js';
import {
  STORAGE_PROVIDER,
  type StorageProvider,
} from '@/integrations/storage/storage.interface.js';

import type { AttachProductImageDto, ReorderProductImagesDto } from './dto/index.js';
import {
  ProductImageAssetInvalidError,
  ProductImageNotFoundError,
  ProductImageStateError,
  ProductNotFoundError,
} from './errors/product.errors.js';
import { readProductDetail } from './product-detail.reader.js';
import { ProductImagesRepository } from './product-images.repository.js';
import type { AdminProductDetail } from './product.mapper.js';
import { ProductsRepository } from './products.repository.js';
import { readOwnProduct, requireVendorId } from './vendor-product-ownership.js';

/** Same ceiling as `UpdateProductImagesSchema`, the admin path to the same table. */
export const MAX_PRODUCT_IMAGES = 30;

/**
 * The shop's three photo operations (DR-0055 §2): attach an uploaded photo,
 * remove one, and put the album in order. Everything runs in the request's
 * `vendor` mode, so RLS (including the asset-ownership branch migration 0048
 * added to `product_images_access_policy`) backs the explicit checks here.
 */
@Injectable()
export class VendorProductImagesService {
  constructor(
    @Inject(ProductsRepository) private readonly repo: ProductsRepository,
    @Inject(ProductImagesRepository) private readonly images: ProductImagesRepository,
    @Inject(TransactionManager) private readonly txManager: TransactionManager,
    @Inject(STORAGE_PROVIDER) private readonly storage: StorageProvider,
    @Inject(CacheService) private readonly cache: CacheService,
  ) {}

  /**
   * Attach an uploaded photo to the end of the album.
   *
   * The asset must be the shop's own, `PUBLIC`, still `PENDING` and already
   * normalized (`width` set). Those four conditions are what keep a logo or a
   * cover (`PUBLISHED` from confirmation), a certificate scan (`PRIVATE`) and
   * an upload nobody confirmed from being slipped into a product album
   * without the review a product photo gets.
   */
  async attachImage(
    productId: string,
    dto: AttachProductImageDto,
    user: AuthContext,
  ): Promise<AdminProductDetail> {
    const vendorId = requireVendorId(user);

    return this.runThenInvalidate(async (tx) => {
      await this.repo.lockProduct(productId, tx);
      await readOwnProduct(this.repo, productId, vendorId, user, tx);

      const asset = await this.images.findAsset(dto.assetId, tx);
      if (asset?.vendorId !== vendorId) {
        throw new ProductImageAssetInvalidError('ảnh không tồn tại hoặc không thuộc gian hàng');
      }
      if (asset.visibility !== 'PUBLIC' || asset.status !== 'PENDING') {
        throw new ProductImageAssetInvalidError('chỉ gắn được ảnh sản phẩm vừa tải lên, chờ duyệt');
      }
      if (asset.width === null) {
        throw new ProductImageAssetInvalidError('ảnh chưa được xác nhận sau khi tải lên');
      }

      const current = await this.images.listForProduct(productId, tx);
      if (current.length >= MAX_PRODUCT_IMAGES) {
        throw new ProductImageStateError(`Mỗi sản phẩm tối đa ${String(MAX_PRODUCT_IMAGES)} ảnh`);
      }
      if (current.some((row) => row.image.assetId === asset.id)) {
        throw new ProductImageStateError('Ảnh này đã được gắn vào sản phẩm');
      }

      const nextOrder = current.reduce((max, row) => Math.max(max, row.image.sortOrder + 1), 0);
      const created = await this.images.insert(productId, asset.id, dto.altText, nextOrder, tx);
      await this.images.audit(user.id, vendorId, created.id, 'VENDOR_PRODUCT_IMAGE_ATTACHED', tx);
      return readProductDetail(this.repo, this.storage, productId, tx);
    });
  }

  /**
   * Remove a photo from the album. A refused photo is removed the same way:
   * the shop sees the "Bị từ chối" label and clears it itself.
   *
   * The last approved photo of a product on sale cannot go: that would pull
   * the product off the storefront (`catalog_product_is_public` needs one)
   * while its status still says `PUBLISHED`, the same trap
   * `archiveVariant` closes for the default variant.
   */
  async removeImage(imageId: string, user: AuthContext): Promise<AdminProductDetail> {
    const vendorId = requireVendorId(user);

    return this.runThenInvalidate(async (tx) => {
      const found = await this.images.findWithAsset(imageId, tx);
      if (found === null) throw new ProductImageNotFoundError(imageId);

      const productId = found.image.productId;
      await this.repo.lockProduct(productId, tx);
      const product = await readOwnProduct(this.repo, productId, vendorId, user, tx).catch(
        (error: unknown) => {
          // A product the shop does not own is "no such image", not "no such product".
          throw error instanceof ProductNotFoundError
            ? new ProductImageNotFoundError(imageId)
            : error;
        },
      );

      if (product.status === 'PUBLISHED' && found.asset.status === 'PUBLISHED') {
        const album = await this.images.listForProduct(productId, tx);
        const otherApproved = album.some(
          (row) =>
            row.image.id !== imageId &&
            row.asset.status === 'PUBLISHED' &&
            row.asset.visibility === 'PUBLIC',
        );
        if (!otherApproved) {
          throw new ProductImageStateError(
            'Không thể xoá ảnh đã duyệt cuối cùng của sản phẩm đang bán; hãy thêm ảnh khác hoặc tạm ẩn sản phẩm trước',
          );
        }
      }

      await this.images.softDelete(imageId, tx);
      await this.images.audit(user.id, vendorId, imageId, 'VENDOR_PRODUCT_IMAGE_REMOVED', tx);
      return readProductDetail(this.repo, this.storage, productId, tx);
    });
  }

  /** Put the album in the given order; the first photo is the cover. */
  async reorderImages(
    productId: string,
    dto: ReorderProductImagesDto,
    user: AuthContext,
  ): Promise<AdminProductDetail> {
    const vendorId = requireVendorId(user);

    return this.runThenInvalidate(async (tx) => {
      await this.repo.lockProduct(productId, tx);
      await readOwnProduct(this.repo, productId, vendorId, user, tx);

      const album = await this.images.listForProduct(productId, tx);
      const currentIds = new Set(album.map((row) => row.image.id));
      const sameSet =
        dto.imageIds.length === currentIds.size && dto.imageIds.every((id) => currentIds.has(id));
      if (!sameSet) {
        throw new ProductImageStateError(
          'Danh sách ảnh phải gồm đúng các ảnh hiện có của sản phẩm, mỗi ảnh một lần',
        );
      }

      for (const [index, id] of dto.imageIds.entries()) {
        await this.images.setSortOrder(id, index, tx);
      }
      await this.repo.auditVendorMutation(
        user.id,
        vendorId,
        productId,
        'VENDOR_PRODUCT_IMAGES_REORDERED',
        tx,
      );
      return readProductDetail(this.repo, this.storage, productId, tx);
    });
  }

  /** Same contract as `VendorProductsService`: retire the cached catalog after the commit. */
  private async runThenInvalidate<T>(fn: (tx: Tx) => Promise<T>): Promise<T> {
    const result = await this.txManager.runInRequestContext(fn);
    await this.cache.invalidateCatalog();
    return result;
  }
}
