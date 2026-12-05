import { Module } from '@nestjs/common';

import { AdminCertificationExpiriesController } from './admin-certification-expiries.controller.js';
import { AdminDashboardAnalyticsRepository } from './admin-dashboard-analytics.repository.js';
import { AdminDashboardController } from './admin-dashboard.controller.js';
import { AdminInsightsRepository } from './admin-insights.repository.js';
import { AdminInsightsService } from './admin-insights.service.js';
import { AdminVendorOperationsController } from './admin-vendor-operations.controller.js';

/**
 * Platform-admin dashboards: cross-domain aggregates, read-only
 * (`plan/09-platform-admin.md` §5). Nothing that writes may be added here; a
 * shop suspension belongs to `modules/vendors`, a product rejection to
 * `modules/products`.
 */
@Module({
  controllers: [
    AdminDashboardController,
    AdminVendorOperationsController,
    AdminCertificationExpiriesController,
  ],
  providers: [AdminInsightsRepository, AdminDashboardAnalyticsRepository, AdminInsightsService],
})
export class AdminInsightsModule {}
