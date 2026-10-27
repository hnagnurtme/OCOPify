import { Module } from '@nestjs/common';

import { PaymentsModule } from '@/modules/payments/index.js';

import { LogisticsController } from './controllers/logistics.controller.js';
import { CarrierReconciliationService } from './services/carrier-reconciliation.service.js';
import { MockCarrierService } from './services/mock-carrier.service.js';

@Module({
  imports: [PaymentsModule],
  controllers: [LogisticsController],
  providers: [MockCarrierService, CarrierReconciliationService],
  exports: [MockCarrierService, CarrierReconciliationService],
})
export class LogisticsModule {}
