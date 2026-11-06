import { Inject, Injectable, Logger } from '@nestjs/common';
import { and, desc, eq } from 'drizzle-orm';

import type { AuthContext } from '@/common/index.js';
import { vendorApplications } from '@/core/database/schema/vendor-applications.js';
import { TransactionManager } from '@/core/database/transaction.manager.js';
import { STORAGE_PROVIDER, type StorageProvider } from '@/integrations/storage/index.js';
import { requireVendorId } from '@/modules/vendors/index.js';

import { maskCccd } from './vendor-application-state.js';
import { VendorApplicationsRepository } from './vendor-applications.repository.js';
import type { VendorLegalProfile } from './vendor-legal-profile.response.js';

const LEGAL_DOCUMENT_TYPES = ['BUSINESS_LICENSE', 'CCCD_FRONT', 'CCCD_BACK'] as const;
type LegalDocumentType = (typeof LEGAL_DOCUMENT_TYPES)[number];

const SIGNED_URL_TTL_SECONDS = 900;

/**
 * The legal half of a shop's own file, read from the application the platform
 * accepted. Written in `admin` mode because the application row belongs to the
 * applicant, not to the shop; the shop is taken from the session and the
 * controller already required `update Vendor`, so only an OWNER or ADMIN of
 * that shop reaches it.
 */
@Injectable()
export class VendorLegalProfileService {
  private readonly logger = new Logger(VendorLegalProfileService.name);

  constructor(
    @Inject(TransactionManager) private readonly txManager: TransactionManager,
    @Inject(VendorApplicationsRepository) private readonly repo: VendorApplicationsRepository,
    @Inject(STORAGE_PROVIDER) private readonly storage: StorageProvider,
  ) {}

  async getOwnLegalProfile(user: AuthContext): Promise<VendorLegalProfile> {
    const vendorId = requireVendorId(user);

    return this.txManager.runAsAdmin(`vendor:read-legal-profile:${vendorId}`, async (tx) => {
      const [app] = await tx
        .select()
        .from(vendorApplications)
        .where(
          and(
            eq(vendorApplications.approvedVendorId, vendorId),
            eq(vendorApplications.status, 'ACCEPTED'),
          ),
        )
        .orderBy(desc(vendorApplications.reviewedAt))
        .limit(1);
      if (!app) return { application: null, documents: [] };

      const rows = await this.repo.findDocumentsByApplicationId(app.id, tx);
      const documents: VendorLegalProfile['documents'] = [];
      for (const type of LEGAL_DOCUMENT_TYPES) {
        // Oldest first: a replaced file is a new row, and the last one wins.
        const row = [...rows].reverse().find((candidate) => candidate.documentType === type);
        if (row === undefined) continue;
        documents.push({
          id: row.id,
          documentType: type satisfies LegalDocumentType,
          fileName: row.fileName,
          mimeType: row.mimeType,
          signedUrl: await this.sign(row.storageKey),
        });
      }

      return {
        application: {
          id: app.id,
          entityType: app.entityType,
          legalName: app.legalName,
          taxId: app.taxId,
          hotline: app.hotline,
          legalRepName: app.legalRepName,
          legalRepCccd: maskCccd(app.legalRepCccd),
          addressProvince: app.addressProvince,
          addressWard: app.addressWard,
          addressDetail: app.addressDetail,
          reviewedAt: app.reviewedAt?.toISOString() ?? null,
        },
        documents,
      };
    });
  }

  private async sign(storageKey: string): Promise<string | null> {
    try {
      return await this.storage.generateSignedDownloadUrl(storageKey, SIGNED_URL_TTL_SECONDS);
    } catch (error: unknown) {
      this.logger.warn(
        `Could not sign legal document: ${error instanceof Error ? error.message : String(error)}`,
      );
      return null;
    }
  }
}
