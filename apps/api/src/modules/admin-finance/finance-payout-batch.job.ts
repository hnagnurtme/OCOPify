import {
  Inject,
  Injectable,
  Logger,
  type OnModuleDestroy,
  type OnModuleInit,
} from '@nestjs/common';

import {
  FINANCE_UTC_OFFSET_MS,
  MAX_PAYOUT_PERIOD_DAYS,
  MS_PER_DAY,
  PAYOUT_BATCH_SWEEP_MS,
  PAYOUT_DAYS_OF_MONTH,
} from './admin-finance.constants.js';
import { FinancePayoutsService } from './finance-payouts.service.js';

/**
 * The period to draw today, or `null` when today is not a payout day in
 * Vietnam. It ends yesterday and reaches back as far as a batch may, because
 * COD settled late or a claim closed late makes an old delivery payable now.
 */
export function automaticPayoutPeriod(
  now: Date,
): { periodStart: string; periodEnd: string } | null {
  const local = new Date(now.getTime() + FINANCE_UTC_OFFSET_MS);
  if (!PAYOUT_DAYS_OF_MONTH.includes(local.getUTCDate())) return null;
  const day = (daysAgo: number): string =>
    new Date(local.getTime() - daysAgo * MS_PER_DAY).toISOString().slice(0, 10);
  return { periodStart: day(MAX_PAYOUT_PERIOD_DAYS), periodEnd: day(1) };
}

/**
 * Draws the payout batch on the 1st and the 15th (spec 6.4, DR-0066). The batch
 * is a `DRAFT`: an accountant still locks, approves and pays it. Checked every
 * hour, so a restart on a payout day does not skip it.
 */
@Injectable()
export class FinancePayoutBatchJob implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(FinancePayoutBatchJob.name);
  private timer: ReturnType<typeof setInterval> | null = null;
  private isRunning = false;

  constructor(@Inject(FinancePayoutsService) private readonly payouts: FinancePayoutsService) {}

  onModuleInit(): void {
    this.timer = setInterval(() => {
      void this.sweep();
    }, PAYOUT_BATCH_SWEEP_MS);
    this.timer.unref();
  }

  onModuleDestroy(): void {
    if (this.timer !== null) {
      clearInterval(this.timer);
      this.timer = null;
    }
  }

  async sweep(now: Date = new Date()): Promise<boolean> {
    const period = automaticPayoutPeriod(now);
    if (period === null || this.isRunning) return false;
    this.isRunning = true;
    try {
      const batchCode = await this.payouts.createAutomaticBatch(period);
      if (batchCode === null) return false;
      this.logger.log(`Drew payout batch ${batchCode}, waiting for approval`);
      return true;
    } catch (error) {
      this.logger.error('Drawing the payout batch failed', error);
      return false;
    } finally {
      this.isRunning = false;
    }
  }
}
