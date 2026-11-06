import { HttpStatus } from '@nestjs/common';

import { ERROR_CODES } from '@/common/index.js';
import { AppError } from '@/core/errors/app.error.js';
import { ResourceConflictError, ResourceNotFoundError } from '@/core/errors/index.js';

/** A window longer than `MAX_PERIOD_DAYS` would scan the whole ledger. */
export class FinancePeriodTooLongError extends AppError {
  readonly code = ERROR_CODES.VALIDATION_FAILED;
  readonly status = HttpStatus.BAD_REQUEST;

  constructor(maxDays: number) {
    super(`Khoảng thời gian thống kê tối đa là ${String(maxDays)} ngày`);
  }
}

export class FinanceInvalidPeriodError extends AppError {
  readonly code = ERROR_CODES.VALIDATION_FAILED;
  readonly status = HttpStatus.BAD_REQUEST;
}

export class FinanceResourceNotFoundError extends ResourceNotFoundError {}

/** The row exists but is not in a state the action accepts. */
export class FinanceStateConflictError extends ResourceConflictError {}
