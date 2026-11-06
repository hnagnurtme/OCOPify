import { HttpStatus } from '@nestjs/common';

import { ERROR_CODES } from '@/common/index.js';
import { AppError } from '@/core/errors/app.error.js';

/** Errors of the payout-account change flow (DR-0053). */

export class BankChangeAlreadyPendingError extends AppError {
  readonly code = ERROR_CODES.BANK_CHANGE_ALREADY_PENDING;
  readonly status = HttpStatus.CONFLICT;

  constructor() {
    super(
      'Đã có một yêu cầu đổi tài khoản đang chờ xác thực OTP. Hãy hoàn tất hoặc hủy yêu cầu đó.',
    );
  }
}

export class BankChangeOtpSendLimitError extends AppError {
  readonly code = ERROR_CODES.BANK_CHANGE_OTP_SEND_LIMIT;
  readonly status = HttpStatus.CONFLICT;

  constructor(limit: number) {
    super(`Đã gửi mã tối đa ${String(limit)} lần cho yêu cầu này. Hãy hủy và tạo yêu cầu mới.`, {
      limit,
    });
  }
}

export class BankChangeNotPendingError extends AppError {
  readonly code = ERROR_CODES.BANK_CHANGE_NOT_PENDING;
  readonly status = HttpStatus.CONFLICT;

  constructor() {
    super('Không có yêu cầu đổi tài khoản nào đang chờ xác thực, hoặc yêu cầu đã hết hạn.');
  }
}

export class BankAccountHolderMismatchError extends AppError {
  readonly code = ERROR_CODES.BANK_ACCOUNT_HOLDER_MISMATCH;
  readonly status = HttpStatus.UNPROCESSABLE_ENTITY;

  constructor() {
    super('Tên chủ tài khoản phải trùng với tên pháp nhân hoặc người đại diện của gian hàng.');
  }
}

export class BankAccountUnchangedError extends AppError {
  readonly code = ERROR_CODES.BANK_ACCOUNT_UNCHANGED;
  readonly status = HttpStatus.UNPROCESSABLE_ENTITY;

  constructor() {
    super('Tài khoản mới trùng với tài khoản đang dùng.');
  }
}

export class BankNotAvailableError extends AppError {
  readonly code = ERROR_CODES.BANK_NOT_AVAILABLE;
  readonly status = HttpStatus.UNPROCESSABLE_ENTITY;

  constructor(bankCode: string) {
    super(`Ngân hàng "${bankCode}" không có trong danh mục hoặc đang tạm ngưng.`, { bankCode });
  }
}

export class BankPayoutForbiddenError extends AppError {
  readonly code = ERROR_CODES.FORBIDDEN;
  readonly status = HttpStatus.FORBIDDEN;

  constructor() {
    super('Chỉ chủ gian hàng mới được đổi tài khoản nhận tiền');
  }
}
