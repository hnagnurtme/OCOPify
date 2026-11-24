import { Module } from '@nestjs/common';

import { DisputesModule } from '@/modules/disputes/index.js';
import { LogisticsModule } from '@/modules/logistics/index.js';

import { AdminVendorOrdersController } from './admin-vendor-orders.controller.js';
import { VendorOrdersController } from './vendor-orders.controller.js';
import { VendorOrdersRepository } from './vendor-orders.repository.js';
import { VendorOrdersService } from './vendor-orders.service.js';

/**
 * `LogisticsModule` is imported for `MockCarrierService` only, and only so
 * `confirmation` and `cancel-review` reuse the existing implementation whole
 * rather than growing a second copy of the sub-order state rules
 * (plan/08 §4.1). Nothing in this module writes to `logistics`.
 */
@Module({
  imports: [LogisticsModule, DisputesModule],
  controllers: [VendorOrdersController, AdminVendorOrdersController],
  providers: [VendorOrdersRepository, VendorOrdersService],
  exports: [VendorOrdersService],
})
export class VendorOrdersModule {}
