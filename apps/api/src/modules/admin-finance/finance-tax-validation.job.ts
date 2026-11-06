import {
  Inject,
  Injectable,
  Logger,
  type OnModuleDestroy,
  type OnModuleInit,
} from '@nestjs/common';

import { FINANCE_UTC_OFFSET_MS, TAX_VALIDATION_SWEEP_MS } from './admin-finance.constants.js';
import { FinanceTaxService } from './finance-tax.service.js';
import { currentQuarter } from './tax-validation.rules.js';

/**
 * Re-checks the current quarter's tax data every six hours (step 4e), with
 * the scheduler pattern of `OrderExpirationWorker`: an interval timer started
 * on module init and cleared on destroy, one sweep at a time. It only opens
 * issues; closing one needs an accountant (`resolved_by_user_id`).
 */
@Injectable()
export class FinanceTaxValidationJob implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(FinanceTaxValidationJob.name);
  private timer: ReturnType<typeof setInterval> | null = null;
  private isRunning = false;

  constructor(@Inject(FinanceTaxService) private readonly tax: FinanceTaxService) {}

  onModuleInit(): void {
    this.timer = setInterval(() => {
      void this.sweep();
    }, TAX_VALIDATION_SWEEP_MS);
    // A six-hour timer must not keep a test runner or a CLI process alive.
    this.timer.unref();
  }

  onModuleDestroy(): void {
    if (this.timer !== null) {
      clearInterval(this.timer);
      this.timer = null;
    }
  }

  async sweep(now: Date = new Date()): Promise<number> {
    if (this.isRunning) return 0;
    this.isRunning = true;
    try {
      const quarter = currentQuarter(now, FINANCE_UTC_OFFSET_MS);
      const result = await this.tax.sweepValidation(quarter);
      if (result.newIssueCount > 0) {
        this.logger.log(
          `Tax data sweep ${quarter}: ${String(result.newIssueCount)} new issue(s), ${String(result.openIssueCount)} open`,
        );
      }
      return result.newIssueCount;
    } catch (error) {
      this.logger.error('Tax data sweep failed', error);
      return 0;
    } finally {
      this.isRunning = false;
    }
  }
}
