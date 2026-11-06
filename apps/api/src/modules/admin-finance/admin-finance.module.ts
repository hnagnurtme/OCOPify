import { Module } from '@nestjs/common';

import { FinanceDeskController } from './admin-finance.controller.js';
import { AdminFinanceRepository } from './admin-finance.repository.js';
import { AdminFinanceService } from './admin-finance.service.js';

/**
 * Kế toán Sàn (finance desk) surface (plan/10, DR-0043, DR-0045). Read-only in
 * this wave: writes to the ledger go through `FinancialLedgerService` of
 * `modules/payments`, never from here, and wait for the Pha 3 tables.
 */
@Module({
  controllers: [FinanceDeskController],
  providers: [AdminFinanceRepository, AdminFinanceService],
})
export class AdminFinanceModule {}
