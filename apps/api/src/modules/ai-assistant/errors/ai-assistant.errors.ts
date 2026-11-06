import { HttpStatus } from '@nestjs/common';

import { ERROR_CODES } from '@/common/index.js';
import { AppError } from '@/core/errors/app.error.js';

export class AiQuotaExceededError extends AppError {
  readonly code = ERROR_CODES.AI_QUOTA_EXCEEDED;
  readonly status = HttpStatus.FORBIDDEN;

  constructor(
    message = 'Gian hàng đã sử dụng hết lượt AI khả dụng. Vui lòng mua thêm gói lượt để tiếp tục sử dụng.',
  ) {
    super(message);
  }
}

export class VendorContextRequiredForAiQuotaError extends AppError {
  readonly code = ERROR_CODES.FORBIDDEN;
  readonly status = HttpStatus.FORBIDDEN;

  constructor(message = 'Yêu cầu phiên làm việc của Gian hàng để quản lý hạn mức AI.') {
    super(message);
  }
}
