import { Module } from '@nestjs/common';

import { DisputesModule } from '@/modules/disputes/index.js';
import { LogisticsModule } from '@/modules/logistics/index.js';
import { PaymentsModule } from '@/modules/payments/index.js';

import { AdminVendorOrdersController } from './admin-vendor-orders.controller.js';
import { SubOrderLifecycleService } from './sub-order-lifecycle.service.js';
import { VendorOrdersController } from './vendor-orders.controller.js';
import { VendorOrdersRepository } from './vendor-orders.repository.js';
import { VendorOrdersService } from './vendor-orders.service.js';

/**
 * The shop's side of an order. `LogisticsModule` gives the receipt of returned
 * parcels, `PaymentsModule` the ledger behind a cancellation refund.
 */
@Module({
  imports: [LogisticsModule, PaymentsModule, DisputesModule],
  controllers: [VendorOrdersController, AdminVendorOrdersController],
  providers: [VendorOrdersRepository, SubOrderLifecycleService, VendorOrdersService],
  exports: [VendorOrdersService],
})
export class VendorOrdersModule {}
