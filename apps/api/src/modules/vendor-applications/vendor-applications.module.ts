import { Module } from '@nestjs/common';

import { StorageModule } from '@/integrations/storage/index.js';
import { ProductsModule } from '@/modules/products/index.js';

import { AdminVendorApplicationsController } from './admin-vendor-applications.controller.js';
import { ApplicationBrandingService } from './application-branding.service.js';
import { ApplicationProductSeedingService } from './application-product-seeding.service.js';
import { ComplianceCertificationExpiryWorker } from './compliance-certification-expiry.worker.js';
import { ComplianceEscalationWorker } from './compliance-escalation.worker.js';
import { ComplianceRenewalsController } from './compliance-renewals.controller.js';
import { ComplianceRenewalsRepository } from './compliance-renewals.repository.js';
import { ComplianceRenewalsService } from './compliance-renewals.service.js';
import { ComplianceSlaController } from './compliance-sla.controller.js';
import { ComplianceSlaRepository } from './compliance-sla.repository.js';
import { ComplianceSlaService } from './compliance-sla.service.js';
import { ComplianceSummaryController } from './compliance-summary.controller.js';
import { ComplianceSummaryRepository } from './compliance-summary.repository.js';
import { ComplianceSummaryService } from './compliance-summary.service.js';
import { ApplicationProductsBackfillService } from './scripts/application-products-backfill.service.js';
import { ApplicationStorefrontBackfillService } from './scripts/application-storefront-backfill.service.js';
import { VendorBrandingBackfillService } from './scripts/vendor-branding-backfill.service.js';
import { VendorApplicationReviewService } from './vendor-application-review.service.js';
import { VendorApplicationMapper } from './vendor-application.mapper.js';
import { VendorApplicationsController } from './vendor-applications.controller.js';
import { VendorApplicationsRepository } from './vendor-applications.repository.js';
import { VendorApplicationsService } from './vendor-applications.service.js';
import { VendorLegalProfileController } from './vendor-legal-profile.controller.js';
import { VendorLegalProfileService } from './vendor-legal-profile.service.js';

@Module({
  imports: [StorageModule, ProductsModule],
  controllers: [
    VendorApplicationsController,
    AdminVendorApplicationsController,
    ComplianceSummaryController,
    ComplianceSlaController,
    ComplianceRenewalsController,
    VendorLegalProfileController,
  ],
  providers: [
    VendorApplicationsRepository,
    VendorApplicationsService,
    VendorApplicationReviewService,
    ApplicationProductSeedingService,
    ApplicationBrandingService,
    ApplicationProductsBackfillService,
    ApplicationStorefrontBackfillService,
    VendorBrandingBackfillService,
    VendorLegalProfileService,
    VendorApplicationMapper,
    ComplianceSummaryRepository,
    ComplianceSummaryService,
    ComplianceSlaRepository,
    ComplianceSlaService,
    ComplianceEscalationWorker,
    ComplianceRenewalsRepository,
    ComplianceRenewalsService,
    ComplianceCertificationExpiryWorker,
  ],
  exports: [VendorApplicationsService, VendorApplicationReviewService],
})
export class VendorApplicationsModule {}
