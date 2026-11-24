import { Module } from '@nestjs/common';

import { PaymentsModule } from '@/modules/payments/index.js';

import { DisputeRetrievalService } from './dispute-retrieval.service.js';
import { DisputesController } from './disputes.controller.js';
import { DisputesJob } from './disputes.job.js';
import { DisputesRepository } from './disputes.repository.js';
import { DisputesService } from './disputes.service.js';
import { RtoAssessmentsService } from './rto-assessments.service.js';

/**
 * Cán bộ Phân xử (dispute desk) surface (plan/10, DR-0043, DR-0046). Reads and
 * writes `disputes` / `rto_assessments`; moves money only through the
 * `RefundService` and `FinancialLedgerService` that `PaymentsModule` exports.
 * `DisputesJob` is the Q51 auto-refund sweep (every 10 minutes, `SYSTEM_CRON`).
 */
@Module({
  imports: [PaymentsModule],
  controllers: [DisputesController],
  providers: [
    DisputesRepository,
    DisputesService,
    RtoAssessmentsService,
    DisputeRetrievalService,
    DisputesJob,
  ],
  exports: [DisputeRetrievalService],
})
export class DisputesModule {}
