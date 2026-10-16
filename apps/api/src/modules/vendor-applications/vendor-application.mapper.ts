import { Inject, Injectable } from '@nestjs/common';

import type {
  VendorApplication,
  VendorApplicationDocument,
  VendorApplicationProduct,
} from '@/core/database/schema/index.js';
import { STORAGE_PROVIDER, type StorageProvider } from '@/integrations/storage/index.js';

import { maskCccd } from './vendor-application-state.js';

export interface MappedDocument extends VendorApplicationDocument {
  downloadUrl?: string | undefined;
}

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
  addressDistrict: string;
  addressWard: string;
  addressDetail: string;
  pickupAddressProvince: string | null;
  pickupAddressDistrict: string | null;
  pickupAddressWard: string | null;
  pickupAddressDetail: string | null;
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
        let downloadUrl: string | undefined;
        try {
          downloadUrl = await this.storage.generateSignedDownloadUrl(doc.storageKey, 3600); // 1 giờ
        } catch {
          downloadUrl = undefined;
        }
        return {
          ...doc,
          downloadUrl,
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
      addressDistrict: app.addressDistrict,
      addressWard: app.addressWard,
      addressDetail: app.addressDetail,
      pickupAddressProvince: app.pickupAddressProvince,
      pickupAddressDistrict: app.pickupAddressDistrict,
      pickupAddressWard: app.pickupAddressWard,
      pickupAddressDetail: app.pickupAddressDetail,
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
