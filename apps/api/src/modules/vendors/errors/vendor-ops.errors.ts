import { HttpStatus } from '@nestjs/common';

import { ERROR_CODES } from '@/common/index.js';
import { AppError } from '@/core/errors/app.error.js';

/**
 * Errors of the vendor self-serve surface (wave four).
 *
 * Kept apart from `vendor.errors.ts`, which belongs to the `contract` lane's
 * half of this module (`docs/ai/00-orchestration.md` §2).
 *
 * Every "not yours" case is a 404, never a 403: a 403 would confirm to one
 * cooperative that a given id exists and belongs to another
 * (`docs/rules/06-api-design.md` C5).
 */

export class VendorContextRequiredError extends AppError {
  readonly code = ERROR_CODES.FORBIDDEN;
  readonly status = HttpStatus.FORBIDDEN;

  constructor() {
    super('Phiên làm việc chưa gắn với gian hàng nào');
  }
}

export class VendorVoucherNotFoundError extends AppError {
  readonly code = ERROR_CODES.VENDOR_VOUCHER_NOT_FOUND;
  readonly status = HttpStatus.NOT_FOUND;

  constructor(id: string) {
    super(`Không tìm thấy ưu đãi "${id}" của gian hàng`, { id });
  }
}

export class VendorVoucherCodeConflictError extends AppError {
  readonly code = ERROR_CODES.VENDOR_VOUCHER_CODE_CONFLICT;
  readonly status = HttpStatus.CONFLICT;

  constructor(voucherCode: string) {
    super(`Mã ưu đãi "${voucherCode}" đã tồn tại trong gian hàng`, { voucherCode });
  }
}

export class VendorVoucherLockedError extends AppError {
  readonly code = ERROR_CODES.VENDOR_VOUCHER_LOCKED;
  readonly status = HttpStatus.CONFLICT;

  constructor(fields: string[]) {
    super(`Ưu đãi đã có người dùng nên không sửa được: ${fields.join(', ')}. Hãy tạo ưu đãi mới.`, {
      fields,
    });
  }
}

export class VendorVoucherUsageLimitError extends AppError {
  readonly code = ERROR_CODES.VENDOR_VOUCHER_USAGE_LIMIT_INVALID;
  readonly status = HttpStatus.UNPROCESSABLE_ENTITY;

  constructor(usageLimit: number, usedCount: number) {
    super(
      `Giới hạn lượt dùng (${String(usageLimit)}) không được nhỏ hơn số lượt đã dùng (${String(usedCount)})`,
      { usageLimit, usedCount },
    );
  }
}

export class VendorVoucherValidityWindowError extends AppError {
  readonly code = ERROR_CODES.VENDOR_VOUCHER_VALIDITY_WINDOW_INVALID;
  readonly status = HttpStatus.UNPROCESSABLE_ENTITY;

  constructor() {
    super('Ngày kết thúc của ưu đãi phải sau ngày bắt đầu');
  }
}

export class ProductReviewNotFoundError extends AppError {
  readonly code = ERROR_CODES.PRODUCT_REVIEW_NOT_FOUND;
  readonly status = HttpStatus.NOT_FOUND;

  constructor(id: string) {
    super(`Không tìm thấy đánh giá "${id}"`, { id });
  }
}

export class VendorCertificationNotFoundError extends AppError {
  readonly code = ERROR_CODES.VENDOR_CERTIFICATION_NOT_FOUND;
  readonly status = HttpStatus.NOT_FOUND;

  constructor(id: string) {
    super(`Không tìm thấy chứng nhận "${id}"`, { id });
  }
}

export class VendorCertificationStateError extends AppError {
  readonly code = ERROR_CODES.VENDOR_CERTIFICATION_STATE_INVALID;
  readonly status = HttpStatus.CONFLICT;

  constructor(current: string, detail: string) {
    super(`${detail} (trạng thái hiện tại: ${current})`, { current });
  }
}

export class SupportTicketNotFoundError extends AppError {
  readonly code = ERROR_CODES.SUPPORT_TICKET_NOT_FOUND;
  readonly status = HttpStatus.NOT_FOUND;

  constructor(id: string) {
    super(`Không tìm thấy phiếu hỗ trợ "${id}"`, { id });
  }
}

export class SupportTicketTransitionError extends AppError {
  readonly code = ERROR_CODES.SUPPORT_TICKET_TRANSITION_INVALID;
  readonly status = HttpStatus.CONFLICT;

  constructor(from: string, to: string) {
    super(`Không chuyển được phiếu hỗ trợ từ ${from} sang ${to}`, { from, to });
  }
}

export class VendorMediaAssetInvalidError extends AppError {
  readonly code = ERROR_CODES.INVALID_MEDIA_OPERATION;
  readonly status = HttpStatus.UNPROCESSABLE_ENTITY;

  constructor(detail: string) {
    super(detail, { detail });
  }
}
