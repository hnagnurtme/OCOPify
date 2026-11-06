import { Module } from '@nestjs/common';

import { StorageModule } from '@/integrations/storage/index.js';

import { AdminVendorApplicationsController } from './admin-vendor-applications.controller.js';
import { ComplianceSummaryController } from './compliance-summary.controller.js';
import { ComplianceSummaryRepository } from './compliance-summary.repository.js';
import { ComplianceSummaryService } from './compliance-summary.service.js';
import { VendorApplicationReviewService } from './vendor-application-review.service.js';
import { VendorApplicationMapper } from './vendor-application.mapper.js';
import { VendorApplicationsController } from './vendor-applications.controller.js';
import { VendorApplicationsRepository } from './vendor-applications.repository.js';
import { VendorApplicationsService } from './vendor-applications.service.js';

@Module({
  imports: [StorageModule],
  controllers: [
    VendorApplicationsController,
    AdminVendorApplicationsController,
    ComplianceSummaryController,
  ],
  providers: [
    VendorApplicationsRepository,
    VendorApplicationsService,
    VendorApplicationReviewService,
    VendorApplicationMapper,
    ComplianceSummaryRepository,
    ComplianceSummaryService,
  ],
  exports: [VendorApplicationsService, VendorApplicationReviewService],
})
export class VendorApplicationsModule {}
