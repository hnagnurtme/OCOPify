import { Inject, Injectable } from '@nestjs/common';
import { and, eq, isNull } from 'drizzle-orm';

import { type Tx } from '@/core/database/drizzle.module.js';
import { categories } from '@/core/database/schema/categories.js';
import { provinces } from '@/core/database/schema/provinces.js';
import { vendors } from '@/core/database/schema/vendors.js';

import {
  ProductNotFoundError,
  ProductPublicationEligibilityError,
} from './errors/product.errors.js';
import { type ProductEntity } from './product.mapper.js';
import { ProductsRepository } from './products.repository.js';

@Injectable()
export class ProductPublicationService {
  constructor(@Inject(ProductsRepository) private readonly repo: ProductsRepository) {}

  /** Thẩm định 7 điều kiện và xuất bản sản phẩm ra Storefront */
  async publishProduct(productId: string, tx: Tx, actorId?: string): Promise<ProductEntity> {
    const now = new Date();

    await this.repo.lockProduct(productId, tx);
    const product = await this.repo.findById(productId, tx);
    if (!product) {
      throw new ProductNotFoundError(productId);
    }
    if (product.status === 'ARCHIVED') {
      throw new ProductPublicationEligibilityError(
        'Không thể xuất bản sản phẩm đã bị lưu kho hoặc đã xóa',
      );
    }

    const [vendor] = await tx
      .select()
      .from(vendors)
      .where(and(eq(vendors.id, product.vendorId), isNull(vendors.deletedAt)))
      .limit(1);

    if (!vendor || !vendor.isActive || vendor.operationalStatus !== 'READY_FOR_SALE') {
      throw new ProductPublicationEligibilityError(
        'Hợp tác xã sở hữu chưa sẵn sàng bán hàng (cần trạng thái READY_FOR_SALE và isActive=true)',
      );
    }

    const [category] = await tx
      .select()
      .from(categories)
      .where(and(eq(categories.id, product.categoryId), isNull(categories.deletedAt)))
      .limit(1);

    if (!category?.isActive) {
      throw new ProductPublicationEligibilityError(
        'Danh mục sản phẩm không tồn tại hoặc đã ngừng hoạt động',
      );
    }

    const [province] = await tx
      .select()
      .from(provinces)
      .where(eq(provinces.id, product.originProvinceId))
      .limit(1);

    if (!province?.isActive) {
      throw new ProductPublicationEligibilityError(
        'Tỉnh/thành xuất xứ của sản phẩm không hoạt động',
      );
    }

    const variants = await this.repo.findVariantsByProductId(productId, tx, true);
    const defaultVariant = variants.find((v) => v.isDefault && v.isActive);

    if (!defaultVariant || Number(defaultVariant.priceMinor) <= 0) {
      throw new ProductPublicationEligibilityError(
        'Sản phẩm cần có ít nhất một biến thể mặc định đang hoạt động với giá bán hợp lệ (> 0)',
      );
    }

    /*
     * The reviewer has just seen these photos on the review screen, so
     * publishing the product approves the ones still waiting. A photo added
     * after publication goes through the photo queue instead.
     */
    // Q66, recommended default (approve on publish): TODO(publish-approves-images), docs/ai/LANES.md §3.
    if (product.status !== 'PUBLISHED') {
      const approved = await this.repo.approvePendingImages(productId, tx);
      if (approved.length > 0 && actorId !== undefined) {
        await this.repo.auditMutation(actorId, productId, 'PRODUCT_IMAGES_APPROVED', tx);
      }
    }

    const images = await this.repo.findImagesByProductId(productId, tx);
    const hasValidImage = images.some(
      (img) =>
        img.asset?.visibility === 'PUBLIC' &&
        img.asset.status === 'PUBLISHED' &&
        !img.asset.deletedAt,
    );

    if (!hasValidImage) {
      throw new ProductPublicationEligibilityError(
        'Sản phẩm phải có ít nhất một hình ảnh công khai đã được xác thực',
      );
    }

    const certs = await this.repo.findCertificationsByProductId(productId, tx);
    const validCurrentCert = certs.find(
      (c) =>
        c.isCurrent &&
        c.status === 'VERIFIED' &&
        !c.deletedAt &&
        c.issuedAt <= now &&
        c.expiresAt > now,
    );

    if (!validCurrentCert) {
      throw new ProductPublicationEligibilityError(
        'Sản phẩm phải có chứng nhận OCOP hiện hành còn hiệu lực (chưa hết hạn) và đã được duyệt',
      );
    }

    await this.repo.setPublicationStatus(productId, 'PUBLISHED', now, tx);
    if (!(await this.repo.isPubliclyEligible(productId, tx))) {
      throw new ProductPublicationEligibilityError(
        'Sản phẩm chưa đủ điều kiện công khai; kiểm tra danh mục cha, vùng miền, hình ảnh và chứng nhận.',
      );
    }
    const updated = await this.repo.findById(productId, tx);
    if (!updated) {
      throw new ProductNotFoundError(productId);
    }
    return updated;
  }

  /** Rút sản phẩm về bản thảo (DRAFT) */
  async unpublishProduct(productId: string, tx: Tx): Promise<ProductEntity> {
    await this.repo.lockProduct(productId, tx);
    const product = await this.repo.findById(productId, tx);
    if (!product) {
      throw new ProductNotFoundError(productId);
    }

    await this.repo.setPublicationStatus(productId, 'DRAFT', null, tx);
    const updated = await this.repo.findById(productId, tx);
    if (!updated) {
      throw new ProductNotFoundError(productId);
    }
    return updated;
  }
}
