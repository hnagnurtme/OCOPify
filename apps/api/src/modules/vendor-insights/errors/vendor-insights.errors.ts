import { HttpStatus } from '@nestjs/common';

import { ERROR_CODES } from '@/common/index.js';
import { AppError } from '@/core/errors/app.error.js';

export class VendorInsightsContextRequiredError extends AppError {
  readonly code = ERROR_CODES.FORBIDDEN;
  readonly status = HttpStatus.FORBIDDEN;

  constructor() {
    super('Phiên làm việc chưa gắn với gian hàng nào');
  }
}

export class VendorInsightsForbiddenError extends AppError {
  readonly code = ERROR_CODES.FORBIDDEN;
  readonly status = HttpStatus.FORBIDDEN;

  constructor() {
    super('Tài khoản không có quyền xem báo cáo phân tích của gian hàng này');
  }
}

export class VendorInsightsPeriodTooLongError extends AppError {
  readonly code = ERROR_CODES.VALIDATION_FAILED;
  readonly status = HttpStatus.BAD_REQUEST;

  constructor(maxDays: number) {
    super(`Khoảng thời gian báo cáo không được vượt quá ${String(maxDays)} ngày`);
  }
}
