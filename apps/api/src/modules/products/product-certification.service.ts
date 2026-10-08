import { Inject, Injectable } from '@nestjs/common';
import { and, eq, isNull } from 'drizzle-orm';

import { type Tx } from '@/core/database/drizzle.module.js';
import { mediaAssets } from '@/core/database/schema/media-assets.js';

import {
  type CreateProductCertificationDto,
  type UpdateProductCertificationDto,
} from './dto/index.js';
import {
  ProductCertificationNotFoundError,
  ProductNotFoundError,
  ProductPublicationEligibilityError,
} from './errors/product.errors.js';
import { ProductPublicationService } from './product-publication.service.js';
import { type ProductCertificationEntity } from './product.mapper.js';
import { ProductsRepository } from './products.repository.js';

@Injectable()
export class ProductCertificationService {
  constructor(
    @Inject(ProductsRepository) private readonly repo: ProductsRepository,
    @Inject(ProductPublicationService)
    private readonly publicationService: ProductPublicationService,
  ) {}

  /** Khai báo chứng nhận OCOP mới cho sản phẩm */
  async createCertification(
    productId: string,
    dto: CreateProductCertificationDto,
    tx: Tx,
  ): Promise<ProductCertificationEntity> {
    const product = await this.repo.findById(productId, tx);
    if (!product) {
      throw new ProductNotFoundError(productId);
    }

    const [docAsset] = await tx
      .select()
      .from(mediaAssets)
      .where(and(eq(mediaAssets.id, dto.documentAssetId), isNull(mediaAssets.deletedAt)))
      .limit(1);

    if (!docAsset) {
      throw new ProductPublicationEligibilityError(
        'Tài liệu chứng nhận OCOP (documentAssetId) không tồn tại hoặc đã bị xóa',
      );
    }

    return this.repo.createCertification(productId, product.vendorId, dto, tx);
  }

  /** Cập nhật chứng nhận (Chỉ khi còn ở trạng thái PENDING) */
  async updateCertification(
    id: string,
    dto: UpdateProductCertificationDto,
    tx: Tx,
  ): Promise<ProductCertificationEntity> {
    const current = await this.repo.findCertificationById(id, tx);
    if (!current) {
      throw new ProductCertificationNotFoundError(id);
    }

    if (current.status !== 'PENDING') {
      throw new ProductPublicationEligibilityError(
        'Không thể sửa thông tin chứng nhận đã duyệt hoặc đã thu hồi. Vui lòng tạo chứng nhận mới để thẩm định lại.',
      );
    }

    const updated = await this.repo.updateCertification(id, dto, tx);
    if (!updated) {
      throw new ProductCertificationNotFoundError(id);
    }
    return updated;
  }

  /** Admin duyệt chứng nhận OCOP */
  async verifyCertification(
    id: string,
    adminUserId: string,
    tx: Tx,
  ): Promise<ProductCertificationEntity> {
    const current = await this.repo.findCertificationById(id, tx);
    if (!current) {
      throw new ProductCertificationNotFoundError(id);
    }

    await this.repo.unsetCurrentCertifications(current.productId, tx);

    const verified = await this.repo.setCertificationVerification(id, 'VERIFIED', adminUserId, tx);
    if (!verified) {
      throw new ProductCertificationNotFoundError(id);
    }

    await this.repo.updateCertification(id, { isCurrent: true }, tx);
    const updated = await this.repo.findCertificationById(id, tx);
    if (!updated) {
      throw new ProductCertificationNotFoundError(id);
    }
    return updated;
  }

  /** Admin thu hồi chứng nhận OCOP */
  async revokeCertification(
    id: string,
    adminUserId: string,
    tx: Tx,
  ): Promise<ProductCertificationEntity> {
    const current = await this.repo.findCertificationById(id, tx);
    if (!current) {
      throw new ProductCertificationNotFoundError(id);
    }

    const revoked = await this.repo.setCertificationVerification(id, 'REVOKED', adminUserId, tx);
    if (!revoked) {
      throw new ProductCertificationNotFoundError(id);
    }

    await this.repo.updateCertification(id, { isCurrent: false }, tx);

    const product = await this.repo.findById(current.productId, tx);
    if (product?.status === 'PUBLISHED') {
      await this.publicationService.unpublishProduct(product.id, tx);
    }

    const updated = await this.repo.findCertificationById(id, tx);
    if (!updated) {
      throw new ProductCertificationNotFoundError(id);
    }
    return updated;
  }
}
