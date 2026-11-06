import { Module } from '@nestjs/common';

import { AdminVendorFinanceController } from './admin-vendor-finance.controller.js';
import { VendorFinanceController } from './vendor-finance.controller.js';
import { VendorFinanceRepository } from './vendor-finance.repository.js';
import { VendorFinanceService } from './vendor-finance.service.js';

/**
 * The shop's money surface. Separate from `vendor-orders` by decision §0.2 of
 * `plan/08-vendor-orders-finance-dashboard.md`: the two modules both read
 * `sub_orders`, and neither imports the other's repository or service.
 */
@Module({
  controllers: [VendorFinanceController, AdminVendorFinanceController],
  providers: [VendorFinanceRepository, VendorFinanceService],
})
export class VendorFinanceModule {}
