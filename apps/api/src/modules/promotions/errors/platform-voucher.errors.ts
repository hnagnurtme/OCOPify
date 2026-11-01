import { HttpStatus } from '@nestjs/common';

import { ERROR_CODES } from '@/common/index.js';
import { AppError } from '@/core/errors/app.error.js';

export class PlatformVoucherNotFoundError extends AppError {
  readonly code = ERROR_CODES.PLATFORM_VOUCHER_NOT_FOUND;
  readonly status = HttpStatus.NOT_FOUND;

  constructor(id: string) {
    super(`Không tìm thấy ưu đãi toàn sàn "${id}"`, { id });
  }
}

export class PlatformVoucherCodeConflictError extends AppError {
  readonly code = ERROR_CODES.PLATFORM_VOUCHER_CODE_CONFLICT;
  readonly status = HttpStatus.CONFLICT;

  constructor(voucherCode: string) {
    super(`Mã ưu đãi toàn sàn "${voucherCode}" đã tồn tại`, { voucherCode });
  }
}

/** Q36: sau lượt dùng đầu chỉ còn sửa tên, mô tả, gia hạn, đổi giới hạn lượt dùng và tạm dừng. */
export class PlatformVoucherLockedError extends AppError {
  readonly code = ERROR_CODES.PLATFORM_VOUCHER_LOCKED;
  readonly status = HttpStatus.CONFLICT;

  constructor(fields: string[]) {
    super(
      `Ưu đãi đã có lượt dùng nên không sửa được: ${fields.join(', ')}. Chỉ được sửa tên, mô tả, gia hạn, đổi giới hạn lượt dùng hoặc tạm dừng.`,
      { fields },
    );
  }
}

/** Q36: voucher đã có lượt dùng thì không xoá, chỉ tạm dừng. */
export class PlatformVoucherHasUsageError extends AppError {
  readonly code = ERROR_CODES.PLATFORM_VOUCHER_HAS_USAGE;
  readonly status = HttpStatus.CONFLICT;

  constructor(id: string, usedCount: number) {
    super(
      `Ưu đãi đã được dùng ${String(usedCount)} lượt nên không xoá được. Hãy tạm dừng ưu đãi.`,
      {
        id,
        usedCount,
      },
    );
  }
}

export class PlatformVoucherUsageLimitError extends AppError {
  readonly code = ERROR_CODES.PLATFORM_VOUCHER_USAGE_LIMIT_INVALID;
  readonly status = HttpStatus.UNPROCESSABLE_ENTITY;

  constructor(usageLimit: number, usedCount: number) {
    super(
      `Giới hạn lượt dùng (${String(usageLimit)}) không được nhỏ hơn số lượt đã dùng (${String(usedCount)})`,
      { usageLimit, usedCount },
    );
  }
}

export class PlatformVoucherValidityWindowError extends AppError {
  readonly code = ERROR_CODES.PLATFORM_VOUCHER_VALIDITY_WINDOW_INVALID;
  readonly status = HttpStatus.UNPROCESSABLE_ENTITY;

  constructor() {
    super('Ngày kết thúc của ưu đãi phải sau ngày bắt đầu');
  }
}

export class PlatformVoucherExtensionError extends AppError {
  readonly code = ERROR_CODES.PLATFORM_VOUCHER_EXTENSION_INVALID;
  readonly status = HttpStatus.UNPROCESSABLE_ENTITY;

  constructor() {
    super('Ưu đãi đã có lượt dùng nên ngày kết thúc mới phải muộn hơn ngày kết thúc hiện tại');
  }
}

/** PATCH một phần có thể ghép ra tổ hợp loại giảm và giá trị mà DTO không nhìn thấy. */
export class PlatformVoucherDiscountShapeError extends AppError {
  readonly code = ERROR_CODES.PLATFORM_VOUCHER_DISCOUNT_SHAPE_INVALID;
  readonly status = HttpStatus.UNPROCESSABLE_ENTITY;
}
