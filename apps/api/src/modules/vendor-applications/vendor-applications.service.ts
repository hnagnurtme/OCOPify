import { randomUUID } from 'node:crypto';

import { Inject, Injectable } from '@nestjs/common';

import type {
  VendorApplicationDocument,
  VendorApplicationProduct,
} from '@/core/database/schema/index.js';
import { TransactionManager } from '@/core/database/transaction.manager.js';
import {
  STORAGE_PROVIDER,
  type StorageProvider,
  type StorageUploadResult,
} from '@/integrations/storage/index.js';

import type {
  AddProductDeclarationDto,
  ConfirmDocumentUploadDto,
  CreateVendorApplicationDto,
  GetDocumentUploadUrlDto,
  UpdateProductDeclarationDto,
  UpdateVendorApplicationDto,
} from './dto/index.js';
import {
  DuplicateOpenApplicationError,
  InvalidApplicationStateTransitionError,
  InvalidVendorDocumentError,
  VendorApplicationAccessDeniedError,
  VendorApplicationIncompleteError,
  VendorApplicationNotFoundError,
} from './errors/index.js';
import { findProductCertificateGaps } from './product-certificate-gaps.js';
import { calculateReviewDueAt, canTransitionApplicationState } from './vendor-application-state.js';
import { VendorApplicationMapper, type MappedApplication } from './vendor-application.mapper.js';
import { VendorApplicationsRepository } from './vendor-applications.repository.js';

@Injectable()
export class VendorApplicationsService {
  constructor(
    @Inject(TransactionManager) private readonly txManager: TransactionManager,
    @Inject(VendorApplicationsRepository) private readonly repo: VendorApplicationsRepository,
    @Inject(VendorApplicationMapper) private readonly mapper: VendorApplicationMapper,
    @Inject(STORAGE_PROVIDER) private readonly storage: StorageProvider,
  ) {}

  /** Lấy hoặc khởi tạo hồ sơ DRAFT của người dùng */
  async getOrCreateDraft(
    userId: string,
    dto?: CreateVendorApplicationDto,
  ): Promise<MappedApplication> {
    return this.txManager.runAsCustomer(userId, async (tx) => {
      const existing = await this.repo.findOpenApplicationByUserId(userId, tx);
      if (existing) {
        if (existing.status !== 'DRAFT' && existing.status !== 'NEED_INFO') {
          throw new DuplicateOpenApplicationError(existing.id);
        }

        const [docs, prods] = await Promise.all([
          this.repo.findDocumentsByApplicationId(existing.id, tx),
          this.repo.findProductsByApplicationId(existing.id, tx),
        ]);

        return this.mapper.toResponse(existing, docs, prods, { maskPii: true });
      }

      if (!dto) {
        throw new VendorApplicationNotFoundError();
      }

      const created = await this.repo.create(
        {
          applicantUserId: userId,
          status: 'DRAFT',
          entityType: dto.entityType,
          legalName: dto.legalName,
          brandName: dto.brandName,
          taxId: dto.taxId,
          hotline: dto.hotline,
          hotlineZaloEnabled: dto.hotlineZaloEnabled,
          legalRepName: dto.legalRepName,
          legalRepCccd: dto.legalRepCccd,
          addressProvince: dto.addressProvince,
          addressWard: dto.addressWard,
          addressDetail: dto.addressDetail,
          pickupAddressProvince: dto.pickupAddressProvince,
          pickupAddressWard: dto.pickupAddressWard,
          pickupAddressDetail: dto.pickupAddressDetail,
          bankCode: dto.bankCode,
          bankName: dto.bankName,
          bankAccountNumber: dto.bankAccountNumber,
          bankAccountHolder: dto.bankAccountHolder,
        },
        tx,
      );

      await this.repo.insertEvent(
        {
          applicationId: created.id,
          actorId: userId,
          eventType: 'APPLICATION_CREATED',
          payload: { initialStatus: 'DRAFT' },
        },
        tx,
      );

      return this.mapper.toResponse(created, [], [], { maskPii: true });
    });
  }

  /** Lấy thông tin hồ sơ hiện tại của caller */
  async getMyApplication(userId: string): Promise<MappedApplication> {
    return this.txManager.runAsCustomer(userId, async (tx) => {
      const app = await this.repo.findOpenApplicationByUserId(userId, tx);
      if (!app) throw new VendorApplicationNotFoundError();

      const [docs, prods] = await Promise.all([
        this.repo.findDocumentsByApplicationId(app.id, tx),
        this.repo.findProductsByApplicationId(app.id, tx),
      ]);

      return this.mapper.toResponse(app, docs, prods, { maskPii: true });
    });
  }

  /** Cập nhật thông tin bản nháp */
  async updateDraft(
    id: string,
    userId: string,
    dto: UpdateVendorApplicationDto,
  ): Promise<MappedApplication> {
    return this.txManager.runAsCustomer(userId, async (tx) => {
      const app = await this.repo.findById(id, tx);
      if (!app) throw new VendorApplicationNotFoundError(id);
      if (app.applicantUserId !== userId) throw new VendorApplicationAccessDeniedError();

      if (app.status !== 'DRAFT' && app.status !== 'NEED_INFO') {
        throw new InvalidApplicationStateTransitionError(app.status, 'UPDATE');
      }

      const updated = await this.repo.update(id, dto, tx);
      const [docs, prods] = await Promise.all([
        this.repo.findDocumentsByApplicationId(id, tx),
        this.repo.findProductsByApplicationId(id, tx),
      ]);

      return this.mapper.toResponse(updated, docs, prods, { maskPii: true });
    });
  }

  /** Lấy Cloudflare R2 Presigned Upload URL */
  async getPresignedUploadUrl(
    id: string,
    userId: string,
    dto: GetDocumentUploadUrlDto,
  ): Promise<StorageUploadResult> {
    return this.txManager.runAsCustomer(userId, async (tx) => {
      const app = await this.repo.findById(id, tx);
      if (!app) throw new VendorApplicationNotFoundError(id);
      if (app.applicantUserId !== userId) throw new VendorApplicationAccessDeniedError();

      const extensionByMimeType: Record<string, string> = {
        'image/jpeg': 'jpg',
        'image/png': 'png',
        'image/webp': 'webp',
        'application/pdf': 'pdf',
      };
      const ext = extensionByMimeType[dto.mimeType] ?? 'bin';
      const storageKey = `vendor-applications/${id}/${dto.documentType}-${randomUUID()}.${ext}`;

      return this.storage.generatePresignedUploadUrl({
        path: storageKey,
        mimeType: dto.mimeType,
        maxSizeBytes: dto.fileSizeBytes,
        originalFileName: dto.fileName,
        expiresInSeconds: 900, // 15 phút
      });
    });
  }

  /** Xác nhận tài liệu đã upload thành công lên R2 */
  async confirmDocumentUpload(
    id: string,
    userId: string,
    dto: ConfirmDocumentUploadDto,
  ): Promise<VendorApplicationDocument> {
    return this.txManager.runAsCustomer(userId, async (tx) => {
      const app = await this.repo.findById(id, tx);
      if (!app) throw new VendorApplicationNotFoundError(id);
      if (app.applicantUserId !== userId) throw new VendorApplicationAccessDeniedError();

      const expectedPrefix = `vendor-applications/${id}/${dto.documentType}-`;
      if (!dto.storageKey.startsWith(expectedPrefix)) {
        throw new InvalidVendorDocumentError(
          'Storage key không thuộc hồ sơ hoặc loại tài liệu này',
        );
      }

      const exists = await this.storage.checkObjectExists(dto.storageKey);
      if (!exists) {
        throw new InvalidVendorDocumentError('File chưa được tải lên storage thành công');
      }

      return this.repo.insertDocument(
        {
          applicationId: id,
          documentType: dto.documentType,
          storageKey: dto.storageKey,
          fileName: dto.fileName,
          mimeType: dto.mimeType,
          fileSizeBytes: dto.fileSizeBytes,
        },
        tx,
      );
    });
  }

  /** Xóa tài liệu */
  async deleteDocument(id: string, docId: string, userId: string): Promise<{ success: boolean }> {
    return this.txManager.runAsCustomer(userId, async (tx) => {
      const app = await this.repo.findById(id, tx);
      if (!app) throw new VendorApplicationNotFoundError(id);
      if (app.applicantUserId !== userId) throw new VendorApplicationAccessDeniedError();

      const doc = await this.repo.findDocumentById(docId, tx);
      if (doc?.applicationId !== id) throw new InvalidVendorDocumentError('Tài liệu không tồn tại');

      await this.repo.deleteDocument(docId, tx);

      try {
        await this.storage.deleteObject(doc.storageKey);
      } catch {
        // Bỏ qua lỗi xóa vật lý nếu storage không khả dụng
      }

      return { success: true };
    });
  }

  /**
   * A certificate may only point at an OCOP decision of its own hồ sơ. Without
   * this, `documentFileId` accepted any document id the caller knew — another
   * applicant's CCCD included (DR-0023).
   */
  private async assertCertificateDocument(
    applicationId: string,
    documentFileId: string | undefined,
    tx: Parameters<VendorApplicationsRepository['findDocumentById']>[1],
  ): Promise<void> {
    if (documentFileId === undefined) return;

    const doc = await this.repo.findDocumentById(documentFileId, tx);
    if (doc?.applicationId !== applicationId || doc.documentType !== 'OCOP_CERTIFICATE') {
      throw new InvalidVendorDocumentError('Bản chụp quyết định OCOP không thuộc hồ sơ này');
    }
  }

  /** Thêm sản phẩm OCOP sơ bộ */
  async addProduct(
    id: string,
    userId: string,
    dto: AddProductDeclarationDto,
  ): Promise<VendorApplicationProduct> {
    return this.txManager.runAsCustomer(userId, async (tx) => {
      const app = await this.repo.findById(id, tx);
      if (!app) throw new VendorApplicationNotFoundError(id);
      if (app.applicantUserId !== userId) throw new VendorApplicationAccessDeniedError();
      await this.assertCertificateDocument(id, dto.documentFileId, tx);

      return this.repo.insertProduct(
        {
          applicationId: id,
          productName: dto.productName,
          starRating: dto.starRating,
          /*
           * The columns are NOT NULL, so an omitted certificate number becomes
           * the empty string the table already defaults to. Absent and empty
           * are the same thing here — the field is optional on the form because
           * an applicant may not have the number to hand, not because the
           * distinction means anything downstream.
           */
          certificateNumber: dto.certificateNumber ?? '',
          issuingAuthority: dto.issuingAuthority ?? '',
          /*
           * The wire carries `YYYY-MM-DD` and the column holds a timestamp, so
           * the conversion belongs here — at the boundary — rather than in a
           * Zod transform that would make the generated contract say `unknown`.
           */
          issuedDate: new Date(dto.issuedDate),
          expiresAt: new Date(dto.expiresAt),
          documentFileId: dto.documentFileId,
        },
        tx,
      );
    });
  }

  /** Cập nhật sản phẩm sơ bộ */
  async updateProduct(
    id: string,
    productId: string,
    userId: string,
    dto: UpdateProductDeclarationDto,
  ): Promise<VendorApplicationProduct> {
    return this.txManager.runAsCustomer(userId, async (tx) => {
      const app = await this.repo.findById(id, tx);
      if (!app) throw new VendorApplicationNotFoundError(id);
      if (app.applicantUserId !== userId) throw new VendorApplicationAccessDeniedError();

      const product = await this.repo.findProductById(productId, tx);
      if (product?.applicationId !== id) {
        throw new VendorApplicationNotFoundError(productId);
      }

      /*
       * Built key by key rather than spread: only what the caller sent is
       * written, and the two date fields cross the boundary from `YYYY-MM-DD`
       * to a timestamp here. A spread would carry the string types through and
       * an `undefined` would clear a date that was already set.
       */
      await this.assertCertificateDocument(id, dto.documentFileId, tx);

      return this.repo.updateProduct(
        productId,
        {
          ...(dto.productName === undefined ? {} : { productName: dto.productName }),
          ...(dto.starRating === undefined ? {} : { starRating: dto.starRating }),
          ...(dto.certificateNumber === undefined
            ? {}
            : { certificateNumber: dto.certificateNumber }),
          ...(dto.issuingAuthority === undefined ? {} : { issuingAuthority: dto.issuingAuthority }),
          ...(dto.issuedDate === undefined ? {} : { issuedDate: new Date(dto.issuedDate) }),
          ...(dto.expiresAt === undefined ? {} : { expiresAt: new Date(dto.expiresAt) }),
          ...(dto.documentFileId === undefined ? {} : { documentFileId: dto.documentFileId }),
        },
        tx,
      );
    });
  }

  /** Xóa sản phẩm sơ bộ */
  async deleteProduct(
    id: string,
    productId: string,
    userId: string,
  ): Promise<{ success: boolean }> {
    return this.txManager.runAsCustomer(userId, async (tx) => {
      const app = await this.repo.findById(id, tx);
      if (!app) throw new VendorApplicationNotFoundError(id);
      if (app.applicantUserId !== userId) throw new VendorApplicationAccessDeniedError();

      const product = await this.repo.findProductById(productId, tx);
      if (product?.applicationId !== id) {
        throw new VendorApplicationNotFoundError(productId);
      }

      await this.repo.deleteProduct(productId, tx);
      return { success: true };
    });
  }

  /** Nộp hồ sơ xét duyệt */
  async submitApplication(id: string, userId: string): Promise<MappedApplication> {
    return this.txManager.runAsCustomer(userId, async (tx) => {
      const app = await this.repo.findById(id, tx);
      if (!app) throw new VendorApplicationNotFoundError(id);
      if (app.applicantUserId !== userId) throw new VendorApplicationAccessDeniedError();

      const targetStatus = app.status === 'NEED_INFO' ? 'RESUBMITTED' : 'SUBMITTED';

      if (!canTransitionApplicationState(app.status, targetStatus)) {
        throw new InvalidApplicationStateTransitionError(app.status, targetStatus);
      }

      const [docs, products] = await Promise.all([
        this.repo.findDocumentsByApplicationId(id, tx),
        this.repo.findProductsByApplicationId(id, tx),
      ]);

      const missing: string[] = [];
      const now = new Date();
      const docTypes = new Set(docs.map((d) => d.documentType));

      if (!docTypes.has('BUSINESS_LICENSE')) missing.push('Giấy phép ĐKKD (BUSINESS_LICENSE)');
      if (!docTypes.has('CCCD_FRONT')) missing.push('Mặt trước CCCD (CCCD_FRONT)');
      if (!docTypes.has('CCCD_BACK')) missing.push('Mặt sau CCCD (CCCD_BACK)');
      if (products.length === 0) missing.push('Ít nhất 1 sản phẩm OCOP đăng ký sơ bộ');

      if (!products.some((product) => product.expiresAt.getTime() > now.getTime())) {
        missing.push('Ít nhất 1 chứng nhận OCOP còn hiệu lực');
      }

      // DR-0055 Q63: the acceptance blocks on these, so block the submit instead.
      const documentIds = new Set(docs.map((d) => d.id));
      for (const product of products) {
        const gaps = findProductCertificateGaps(product, documentIds);
        if (gaps.length > 0) {
          missing.push(`Sản phẩm "${product.productName}": ${gaps.join(', ')}`);
        }
      }

      if (missing.length > 0) {
        throw new VendorApplicationIncompleteError(missing);
      }

      const reviewDueAt = calculateReviewDueAt(now, 24);

      const updated = await this.repo.update(
        id,
        {
          status: targetStatus,
          submittedAt: now,
          reviewDueAt,
        },
        tx,
      );

      await this.repo.insertEvent(
        {
          applicationId: id,
          actorId: userId,
          eventType:
            targetStatus === 'RESUBMITTED' ? 'APPLICATION_RESUBMITTED' : 'APPLICATION_SUBMITTED',
          payload: { submittedAt: now, reviewDueAt },
        },
        tx,
      );

      return this.mapper.toResponse(updated, docs, products, { maskPii: true });
    });
  }

  /** Rút hồ sơ */
  async withdrawApplication(id: string, userId: string): Promise<MappedApplication> {
    return this.txManager.runAsCustomer(userId, async (tx) => {
      const app = await this.repo.findById(id, tx);
      if (!app) throw new VendorApplicationNotFoundError(id);
      if (app.applicantUserId !== userId) throw new VendorApplicationAccessDeniedError();

      if (!canTransitionApplicationState(app.status, 'WITHDRAWN')) {
        throw new InvalidApplicationStateTransitionError(app.status, 'WITHDRAWN');
      }

      const updated = await this.repo.update(id, { status: 'WITHDRAWN' }, tx);
      await this.repo.insertEvent(
        {
          applicationId: id,
          actorId: userId,
          eventType: 'APPLICATION_WITHDRAWN',
          payload: {},
        },
        tx,
      );

      return this.mapper.toResponse(updated, [], [], { maskPii: true });
    });
  }
}
