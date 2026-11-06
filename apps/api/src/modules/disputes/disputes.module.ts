import { Module } from '@nestjs/common';

import { PaymentsModule } from '@/modules/payments/index.js';

import { DisputesController } from './disputes.controller.js';
import { DisputesRepository } from './disputes.repository.js';
import { DisputesService } from './disputes.service.js';

/**
 * Cán bộ Phân xử (dispute desk) surface (plan/10, DR-0043, DR-0046). Reads
 * refunds, escrow and return shipments across shops; decides through the
 * `RefundService` that `PaymentsModule` exports, never by writing refunds here.
 */
@Module({
  imports: [PaymentsModule],
  controllers: [DisputesController],
  providers: [DisputesRepository, DisputesService],
})
export class DisputesModule {}
