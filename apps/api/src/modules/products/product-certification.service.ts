import { Inject, Injectable } from '@nestjs/common';
import { and, eq, isNull } from 'drizzle-orm';

import { type Tx } from '@/core/database/drizzle.module.js';
import { mediaAssets } from '@/core/database/schema/media-assets.js';
import { VENDOR_CERTIFICATION_PREFIX } from '@/integrations/storage/r2-storage.service.js';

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
import { type MediaAssetEntity, type ProductCertificationEntity } from './product.mapper.js';
import { ProductsRepository } from './products.repository.js';

/**
 * A scan the platform can verify a certificate against: one it already
 * verified (admin-created or seeded from an application), or a shop's own
 * upload that is still waiting, provided it is private, belongs to the same
 * shop as the certificate and sits under the certificate prefix.
 */
function isAcceptableDocument(
  document: MediaAssetEntity,
  certification: ProductCertificationEntity,
): boolean {
  if (document.status === 'VERIFIED') return true;
  return (
    document.status === 'PENDING' &&
    document.vendorId !== null &&
    document.vendorId === certification.vendorId &&
    document.storageKey.startsWith(VENDOR_CERTIFICATION_PREFIX)
  );
}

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
      .limit(1)
      .for('share');

    if (docAsset?.visibility !== 'PRIVATE' || docAsset.status !== 'VERIFIED') {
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
    const initial = await this.repo.findCertificationById(id, tx);
    if (!initial) throw new ProductCertificationNotFoundError(id);
    await this.repo.lockProduct(initial.productId, tx);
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
    const initial = await this.repo.findCertificationById(id, tx);
    if (!initial) throw new ProductCertificationNotFoundError(id);
    await this.repo.lockProduct(initial.productId, tx);
    const current = await this.repo.findCertificationById(id, tx);
    if (!current) {
      throw new ProductCertificationNotFoundError(id);
    }

    if (current.status !== 'PENDING') {
      throw new ProductPublicationEligibilityError('Chỉ được xác minh chứng nhận PENDING');
    }
    const now = new Date();
    if (current.issuedAt > now || current.expiresAt <= now) {
      throw new ProductPublicationEligibilityError(
        'Chứng nhận hiện hành phải nằm trong thời hạn hiệu lực',
      );
    }
    const [document] = await tx
      .select()
      .from(mediaAssets)
      .where(and(eq(mediaAssets.id, current.documentAssetId), isNull(mediaAssets.deletedAt)))
      .for('share');
    if (document?.visibility !== 'PRIVATE' || !isAcceptableDocument(document, current)) {
      throw new ProductPublicationEligibilityError(
        'Tài liệu chứng nhận phải là PRIVATE và VERIFIED, hoặc là tệp PENDING do chính gian hàng tải lên',
      );
    }
    if (document.status === 'PENDING') {
      /*
       * The reviewer is vouching for the scan by verifying the certificate that
       * points at it, in the same transaction. Nothing else ever promotes a
       * shop's own upload out of `PENDING`, which is why no certificate a shop
       * declared or renewed could be verified before (DR-0055 §3).
       */
      await this.repo.markDocumentVerified(document.id, tx);
    }
    await this.repo.unsetCurrentCertifications(current.productId, tx);

    const verified = await this.repo.setCertificationVerification(id, 'VERIFIED', adminUserId, tx);
    if (!verified) {
      throw new ProductCertificationNotFoundError(id);
    }

    const updated = await this.repo.findCertificationById(id, tx);
    if (!updated) {
      throw new ProductCertificationNotFoundError(id);
    }
    await this.repo.auditCertification(adminUserId, updated, 'PRODUCT_CERTIFICATION_VERIFIED', tx);
    return updated;
  }

  /** Admin thu hồi chứng nhận OCOP */
  async revokeCertification(
    id: string,
    adminUserId: string,
    tx: Tx,
  ): Promise<ProductCertificationEntity> {
    const initial = await this.repo.findCertificationById(id, tx);
    if (!initial) throw new ProductCertificationNotFoundError(id);
    await this.repo.lockProduct(initial.productId, tx);
    const current = await this.repo.findCertificationById(id, tx);
    if (!current) {
      throw new ProductCertificationNotFoundError(id);
    }

    if (current.status !== 'VERIFIED')
      throw new ProductPublicationEligibilityError('Chỉ được thu hồi chứng nhận VERIFIED');
    const revoked = await this.repo.setCertificationVerification(id, 'REVOKED', adminUserId, tx);
    if (!revoked) {
      throw new ProductCertificationNotFoundError(id);
    }

    const product = await this.repo.findById(current.productId, tx);
    if (current.isCurrent && product?.status === 'PUBLISHED') {
      await this.publicationService.unpublishProduct(product.id, tx);
    }

    const updated = await this.repo.findCertificationById(id, tx);
    if (!updated) {
      throw new ProductCertificationNotFoundError(id);
    }
    await this.repo.auditCertification(adminUserId, updated, 'PRODUCT_CERTIFICATION_REVOKED', tx);
    return updated;
  }
}
