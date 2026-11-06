import {
  Inject,
  Injectable,
  Logger,
  type OnModuleDestroy,
  type OnModuleInit,
} from '@nestjs/common';

import { ComplianceRenewalsService } from './compliance-renewals.service.js';

/**
 * A certificate lapses at its `expires_at`, to the second; a quarter of an hour
 * is the most a lapsed product stays on sale. The storefront's own eligibility
 * check already refuses to publish one, so this closes the gap for products
 * published before the date.
 */
const EXPIRY_SWEEP_INTERVAL_MS = 15 * 60 * 1000;

/**
 * Hides products whose current OCOP certificate has lapsed (plan/10 4b, Figma
 * `504:50744`). Same in-process pattern as `OrderExpirationWorker`.
 */
@Injectable()
export class ComplianceCertificationExpiryWorker implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(ComplianceCertificationExpiryWorker.name);
  private timer: ReturnType<typeof setInterval> | null = null;
  private isSweeping = false;

  constructor(
    @Inject(ComplianceRenewalsService) private readonly renewals: ComplianceRenewalsService,
  ) {}

  onModuleInit(): void {
    this.timer = setInterval(() => {
      void this.sweep();
    }, EXPIRY_SWEEP_INTERVAL_MS);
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
      const count = await this.renewals.hideProductsWithLapsedCertificates(now);
      if (count > 0) {
        this.logger.log(`Đã ẩn ${String(count)} sản phẩm có chứng nhận OCOP hết hạn.`);
      }
      return count;
    } catch (error: unknown) {
      this.logger.error(`Lỗi khi ẩn sản phẩm hết hạn chứng nhận: ${String(error)}`);
      return 0;
    } finally {
      this.isSweeping = false;
    }
  }
}
