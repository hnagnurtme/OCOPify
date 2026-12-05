import { Module } from '@nestjs/common';

import { AdminVendorInsightsController } from './admin-vendor-insights.controller.js';
import { VendorInsightsController } from './vendor-insights.controller.js';
import { VendorInsightsRepository } from './vendor-insights.repository.js';
import { VendorInsightsService } from './vendor-insights.service.js';

@Module({
  controllers: [VendorInsightsController, AdminVendorInsightsController],
  providers: [VendorInsightsRepository, VendorInsightsService],
  exports: [VendorInsightsService],
})
export class VendorInsightsModule {}
