import { Inject, Injectable } from '@nestjs/common';

import type {
  VendorApplication,
  VendorApplicationDocument,
  VendorApplicationProduct,
} from '@/core/database/schema/index.js';
import { STORAGE_PROVIDER, type StorageProvider } from '@/integrations/storage/index.js';

import { maskCccd } from './vendor-application-state.js';

export interface MappedDocument extends VendorApplicationDocument {
  /**
   * A short-lived read URL. Named as the contract names it (`signedUrl` in
   * `vendor-applications.openapi.ts`): it was `downloadUrl`, which no client
   * read, so neither the wizard preview nor the admin detail page could open a
   * document.
   */
  signedUrl: string | null;
}

/*
 * How long a document URL lives. The applicant's is for a preview beside the
 * field and is fetched again on every refetch, so ten minutes is enough; these
 * are ID cards. A reviewer reads a hồ sơ for longer and keeps the hour.
 */
const APPLICANT_URL_TTL_SECONDS = 600;
const REVIEWER_URL_TTL_SECONDS = 3600;

export interface MappedApplication {
  id: string;
  applicantUserId: string;
  status: string;
  entityType: string;
  legalName: string;
  brandName: string | null;
  taxId: string;
  hotline: string;
  hotlineZaloEnabled: boolean;
  legalRepName: string;
  legalRepCccd: string;
  addressProvince: string;
  addressWard: string;
  addressDetail: string;
  pickupAddressProvince: string | null;
  pickupAddressWard: string | null;
  pickupAddressDetail: string | null;
  bankCode: string | null;
  bankName: string | null;
  bankAccountNumber: string | null;
  bankAccountHolder: string | null;
  submittedAt: Date | null;
  reviewDueAt: Date | null;
  reviewedAt: Date | null;
  rejectionReason: string | null;
  needInfoMessage: string | null;
  requestedChanges: { fields?: string[] | undefined; documents?: string[] | undefined } | null;
  approvedVendorId: string | null;
  documents: MappedDocument[];
  products: VendorApplicationProduct[];
  createdAt: Date;
  updatedAt: Date;
}

@Injectable()
export class VendorApplicationMapper {
  constructor(@Inject(STORAGE_PROVIDER) private readonly storage: StorageProvider) {}

  async toResponse(
    app: VendorApplication,
    documents: VendorApplicationDocument[] = [],
    products: VendorApplicationProduct[] = [],
    options: { maskPii: boolean } = { maskPii: true },
  ): Promise<MappedApplication> {
    const mappedDocs: MappedDocument[] = await Promise.all(
      documents.map(async (doc) => {
        // `maskPii` is true exactly on the applicant's own reads.
        const ttl = options.maskPii ? APPLICANT_URL_TTL_SECONDS : REVIEWER_URL_TTL_SECONDS;
        let signedUrl: string | null;
        try {
          signedUrl = await this.storage.generateSignedDownloadUrl(doc.storageKey, ttl);
        } catch {
          signedUrl = null;
        }
        return {
          ...doc,
          signedUrl,
        };
      }),
    );

    return {
      id: app.id,
      applicantUserId: app.applicantUserId,
      status: app.status,
      entityType: app.entityType,
      legalName: app.legalName,
      brandName: app.brandName,
      taxId: app.taxId,
      hotline: app.hotline,
      hotlineZaloEnabled: app.hotlineZaloEnabled,
      legalRepName: app.legalRepName,
      legalRepCccd: options.maskPii ? maskCccd(app.legalRepCccd) : app.legalRepCccd,
      addressProvince: app.addressProvince,
      addressWard: app.addressWard,
      addressDetail: app.addressDetail,
      pickupAddressProvince: app.pickupAddressProvince,
      pickupAddressWard: app.pickupAddressWard,
      pickupAddressDetail: app.pickupAddressDetail,
      bankCode: app.bankCode,
      bankName: app.bankName,
      bankAccountNumber: app.bankAccountNumber,
      bankAccountHolder: app.bankAccountHolder,
      submittedAt: app.submittedAt,
      reviewDueAt: app.reviewDueAt,
      reviewedAt: app.reviewedAt,
      rejectionReason: app.rejectionReason,
      needInfoMessage: app.needInfoMessage,
      requestedChanges: app.requestedChanges,
      approvedVendorId: app.approvedVendorId,
      documents: mappedDocs,
      products,
      createdAt: app.createdAt,
      updatedAt: app.updatedAt,
    };
  }
}
