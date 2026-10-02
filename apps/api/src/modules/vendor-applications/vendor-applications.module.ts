import { Module } from '@nestjs/common';

import { StorageModule } from '@/integrations/storage/index.js';

import { AdminVendorApplicationsController } from './admin-vendor-applications.controller.js';
import { VendorApplicationReviewService } from './vendor-application-review.service.js';
import { VendorApplicationMapper } from './vendor-application.mapper.js';
import { VendorApplicationsController } from './vendor-applications.controller.js';
import { VendorApplicationsRepository } from './vendor-applications.repository.js';
import { VendorApplicationsService } from './vendor-applications.service.js';

@Module({
  imports: [StorageModule],
  controllers: [VendorApplicationsController, AdminVendorApplicationsController],
  providers: [
    VendorApplicationsRepository,
    VendorApplicationsService,
    VendorApplicationReviewService,
    VendorApplicationMapper,
  ],
  exports: [VendorApplicationsService, VendorApplicationReviewService],
})
export class VendorApplicationsModule {}
