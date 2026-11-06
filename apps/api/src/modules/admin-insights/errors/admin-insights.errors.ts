import { HttpStatus } from '@nestjs/common';

import { ERROR_CODES } from '@/common/index.js';
import { AppError } from '@/core/errors/app.error.js';

/** A window longer than `MAX_PERIOD_DAYS` would return unbounded bucket lists. */
export class AdminInsightsPeriodTooLongError extends AppError {
  readonly code = ERROR_CODES.VALIDATION_FAILED;
  readonly status = HttpStatus.BAD_REQUEST;

  constructor(maxDays: number) {
    super(`Khoảng thời gian thống kê tối đa là ${String(maxDays)} ngày`);
  }
}
