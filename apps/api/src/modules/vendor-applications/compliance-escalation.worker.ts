import {
  Inject,
  Injectable,
  Logger,
  type OnModuleDestroy,
  type OnModuleInit,
} from '@nestjs/common';

import { ComplianceSlaService } from './compliance-sla.service.js';

/**
 * How often the sweep looks. The work is keyed to the latest 17:00, not to the
 * moment of the sweep, so the interval only bounds how late after 17:00 the
 * head sees the batch.
 */
const ESCALATION_SWEEP_INTERVAL_MS = 5 * 60 * 1000;

/**
 * The 17:00 escalation of the compliance desk (plan/10 4a, Figma `504:50443`,
 * Q48). Same in-process pattern as `OrderExpirationWorker`: an interval, a
 * re-entrancy flag, and an idempotent service call whose `WHERE` makes a race
 * between replicas harmless.
 */
@Injectable()
export class ComplianceEscalationWorker implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(ComplianceEscalationWorker.name);
  private timer: ReturnType<typeof setInterval> | null = null;
  private isSweeping = false;

  constructor(@Inject(ComplianceSlaService) private readonly slaService: ComplianceSlaService) {}

  onModuleInit(): void {
    this.timer = setInterval(() => {
      void this.sweep();
    }, ESCALATION_SWEEP_INTERVAL_MS);
  }

  onModuleDestroy(): void {
    if (this.timer !== null) {
      clearInterval(this.timer);
      this.timer = null;
    }
  }

  async sweep(now: Date = new Date()): Promise<number> {
    if (this.isSweeping) return 0;
    this.isSweeping = true;
    try {
      const count = await this.slaService.runScheduledEscalation(now);
      if (count > 0) {
        this.logger.log(`Đã leo thang ${String(count)} hồ sơ quá hạn trên 48 giờ.`);
      }
      return count;
    } catch (error: unknown) {
      this.logger.error(`Lỗi khi leo thang hồ sơ quá hạn: ${String(error)}`);
      return 0;
    } finally {
      this.isSweeping = false;
    }
  }
}
