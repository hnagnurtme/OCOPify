import { Module } from '@nestjs/common';

import { PaymentsModule } from '@/modules/payments/index.js';

import { FinanceDeskController } from './admin-finance.controller.js';
import { AdminFinanceRepository } from './admin-finance.repository.js';
import { AdminFinanceService } from './admin-finance.service.js';
import { FinanceOperationsController } from './finance-operations.controller.js';
import { FinanceOperationsRepository } from './finance-operations.repository.js';
import { FinanceOperationsService } from './finance-operations.service.js';
import { FinancePayoutBatchJob } from './finance-payout-batch.job.js';
import { FinancePayoutsController } from './finance-payouts.controller.js';
import { FinancePayoutsRepository } from './finance-payouts.repository.js';
import { FinancePayoutsService } from './finance-payouts.service.js';
import { FinanceTaxValidationJob } from './finance-tax-validation.job.js';
import { FinanceTaxController } from './finance-tax.controller.js';
import { FinanceTaxRepository } from './finance-tax.repository.js';
import { FinanceTaxService } from './finance-tax.service.js';

/**
 * Kế toán Sàn (finance desk) surface (plan/10, DR-0043, DR-0045). Reads of
 * 1b/2a, plus the Pha 4 writes: escrow freeze (Q50), payout batches (4c),
 * refund allocation, RTO debt and shipping differences (4d), tax (4e). Ledger
 * entries go through `FinancialLedgerService` of `PaymentsModule`, never
 * written here directly.
 */
@Module({
  imports: [PaymentsModule],
  controllers: [
    FinanceDeskController,
    FinanceOperationsController,
    FinancePayoutsController,
    FinanceTaxController,
  ],
  providers: [
    AdminFinanceRepository,
    AdminFinanceService,
    FinanceOperationsRepository,
    FinanceOperationsService,
    FinancePayoutsRepository,
    FinancePayoutsService,
    FinancePayoutBatchJob,
    FinanceTaxRepository,
    FinanceTaxService,
    FinanceTaxValidationJob,
  ],
})
export class AdminFinanceModule {}
