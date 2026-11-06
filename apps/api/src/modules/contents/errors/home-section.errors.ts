import { HttpStatus } from '@nestjs/common';

import { ERROR_CODES } from '@/common/index.js';
import { AppError } from '@/core/errors/app.error.js';

export class HomeSectionNotFoundError extends AppError {
  readonly code = ERROR_CODES.HOME_SECTION_NOT_FOUND;
  readonly status = HttpStatus.NOT_FOUND;

  constructor(id: string) {
    super(`Không tìm thấy phân khu "${id}"`, { id });
  }
}

/**
 * A reorder names every section exactly once. Anything else — a missing one,
 * a stale id, a section another admin just added — would leave two sections on
 * the same position, so the whole request is refused and the list re-read.
 */
export class HomeSectionOrderMismatchError extends AppError {
  readonly code = ERROR_CODES.HOME_SECTION_ORDER_MISMATCH;
  readonly status = HttpStatus.UNPROCESSABLE_ENTITY;

  constructor() {
    super(
      'Danh sách thứ tự phải gồm đúng mọi phân khu hiện có, mỗi phân khu một lần. Vui lòng tải lại danh sách rồi thử lại.',
    );
  }
}

export class HomeSectionProductsInvalidError extends AppError {
  readonly code = ERROR_CODES.HOME_SECTION_PRODUCTS_INVALID;
  readonly status = HttpStatus.UNPROCESSABLE_ENTITY;

  constructor(reason: string, details?: Record<string, unknown>) {
    super(`Không thể đặt sản phẩm cho phân khu: ${reason}`, details);
  }
}
