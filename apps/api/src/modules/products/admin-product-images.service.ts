import { Inject, Injectable, Logger } from '@nestjs/common';

import { CacheService } from '@/core/cache/index.js';
import { TransactionManager } from '@/core/database/transaction.manager.js';
import {
  STORAGE_PROVIDER,
  type StorageProvider,
} from '@/integrations/storage/storage.interface.js';

import type { QueryAdminProductImagesDto } from './dto/index.js';
import { ProductImageNotFoundError, ProductImageStateError } from './errors/product.errors.js';
import { readProductDetail } from './product-detail.reader.js';
import {
  ProductImagesRepository,
  type ProductImageWithAsset,
} from './product-images.repository.js';
import {
  toAdminProductImageReviewItem,
  type AdminProductDetail,
  type AdminProductImageReviewItem,
  type MediaAssetEntity,
} from './product.mapper.js';
import { ProductsRepository } from './products.repository.js';
import type { PaginatedResult } from './products.service.js';

/** A normalized public photo that still has a file behind it. */
function publicUrlOf(asset: MediaAssetEntity, storage: StorageProvider): string | undefined {
  return asset.visibility === 'PUBLIC' &&
    (asset.status === 'PENDING' || asset.status === 'PUBLISHED')
    ? storage.getPublicUrl(asset.storageKey)
    : undefined;
}

/**
 * The platform's side of product photos (DR-0055 §2): the review queue and the
 * two decisions. Not a second admin surface for photos in general — attaching
 * and ordering stay the shop's, and `PUT admin/products/:id/images` is
 * unchanged.
 */
@Injectable()
export class AdminProductImagesService {
  private readonly logger = new Logger(AdminProductImagesService.name);

  constructor(
    @Inject(ProductsRepository) private readonly repo: ProductsRepository,
    @Inject(ProductImagesRepository) private readonly images: ProductImagesRepository,
    @Inject(TransactionManager) private readonly txManager: TransactionManager,
    @Inject(STORAGE_PROVIDER) private readonly storage: StorageProvider,
    @Inject(CacheService) private readonly cache: CacheService,
  ) {}

  async listQueue(
    dto: QueryAdminProductImagesDto,
    adminUserId: string,
  ): Promise<PaginatedResult<AdminProductImageReviewItem>> {
    return this.txManager.runAsAdmin(adminUserId, async (tx) => {
      const { items, total } = await this.images.findForReview(dto.status, dto.page, dto.limit, tx);
      return {
        items: items.map((row) =>
          toAdminProductImageReviewItem(row, publicUrlOf(row.asset, this.storage)),
        ),
        meta: {
          page: dto.page,
          limit: dto.limit,
          total,
          totalPages: total === 0 ? 0 : Math.ceil(total / dto.limit),
        },
      };
    });
  }

  /** `PENDING → PUBLISHED`. The photo now counts for `catalog_product_is_public`. */
  async approve(imageId: string, adminUserId: string): Promise<AdminProductDetail> {
    return (await this.decide(imageId, adminUserId, 'PUBLISHED')).detail;
  }

  /**
   * `PENDING → REJECTED`. The row in `product_images` stays so the shop can see
   * the label and remove the photo itself; the file is deleted from the bucket
   * after the commit, best-effort — an orphan object under a random UUID key
   * leaks nothing and breaks nothing, whereas deleting before the commit could
   * destroy a photo whose rejection then rolls back.
   */
  async reject(imageId: string, adminUserId: string): Promise<AdminProductDetail> {
    // Q67, recommended default (no stored reason): TODO(image-rejection-note), docs/ai/LANES.md §3.
    const { detail, storageKey } = await this.decide(imageId, adminUserId, 'REJECTED');
    try {
      await this.storage.deleteObject(storageKey);
    } catch (error: unknown) {
      this.logger.warn(
        `Could not delete the file of rejected product image ${imageId}: ${
          error instanceof Error ? error.message : String(error)
        }`,
      );
    }
    return detail;
  }

  private async decide(
    imageId: string,
    adminUserId: string,
    status: 'PUBLISHED' | 'REJECTED',
  ): Promise<{ detail: AdminProductDetail; storageKey: string }> {
    const result = await this.txManager.runAsAdmin(adminUserId, async (tx) => {
      const found = await this.images.findWithAsset(imageId, tx);
      if (found === null) throw new ProductImageNotFoundError(imageId);

      // Re-read under the product lock so two reviewers cannot both decide.
      await this.repo.lockProduct(found.image.productId, tx);
      const locked = await this.images.findWithAsset(imageId, tx);
      if (locked === null) throw new ProductImageNotFoundError(imageId);
      this.assertPending(locked);

      const reviewed = await this.images.reviewAsset(locked.asset.id, status, tx);
      if (reviewed === null) {
        throw new ProductImageStateError('Ảnh vừa được xử lý bởi người khác');
      }

      const product = await this.repo.findById(locked.image.productId, tx);
      await this.images.audit(
        adminUserId,
        product?.vendorId ?? locked.asset.vendorId,
        imageId,
        status === 'PUBLISHED' ? 'PRODUCT_IMAGE_APPROVED' : 'PRODUCT_IMAGE_REJECTED',
        tx,
      );

      return {
        detail: await readProductDetail(this.repo, this.storage, locked.image.productId, tx),
        storageKey: locked.asset.storageKey,
      };
    });
    await this.cache.invalidateCatalog();
    return result;
  }

  private assertPending(found: ProductImageWithAsset): void {
    if (found.asset.status !== 'PENDING') {
      throw new ProductImageStateError(
        `Ảnh đang ở trạng thái ${found.asset.status}; chỉ xử lý được ảnh chờ duyệt`,
      );
    }
  }
}
