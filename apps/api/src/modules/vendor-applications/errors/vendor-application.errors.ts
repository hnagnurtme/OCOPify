import { HttpStatus } from '@nestjs/common';

import { ERROR_CODES } from '@/common/index.js';
import { AppError } from '@/core/errors/app.error.js';

export class VendorApplicationNotFoundError extends AppError {
  readonly code = ERROR_CODES.VENDOR_APPLICATION_NOT_FOUND;
  readonly status = HttpStatus.NOT_FOUND;

  constructor(id?: string) {
    super(`Hồ sơ đăng ký vendor${id ? ` "${id}"` : ''} không tồn tại`, { id });
  }
}

export class DuplicateOpenApplicationError extends AppError {
  readonly code = ERROR_CODES.DUPLICATE_OPEN_APPLICATION;
  readonly status = HttpStatus.CONFLICT;

  constructor(applicationId: string) {
    super('Bạn đang có một hồ sơ đăng ký đang chờ xử lý hoặc chưa hoàn tất', {
      activeApplicationId: applicationId,
    });
  }
}

export class DuplicateTaxCodeError extends AppError {
  readonly code = ERROR_CODES.DUPLICATE_TAX_CODE;
  readonly status = HttpStatus.CONFLICT;

  constructor(taxId: string) {
    super(`Mã số thuế "${taxId}" đã được đăng ký cho một gian hàng khác trên hệ thống`, { taxId });
  }
}

export class InvalidApplicationStateTransitionError extends AppError {
  readonly code = ERROR_CODES.INVALID_VENDOR_APPLICATION_TRANSITION;
  readonly status = HttpStatus.UNPROCESSABLE_ENTITY;

  constructor(fromState: string, toState: string) {
    super(`Không thể chuyển trạng thái hồ sơ từ "${fromState}" sang "${toState}"`, {
      fromState,
      toState,
    });
  }
}

export class VendorApplicationIncompleteError extends AppError {
  readonly code = ERROR_CODES.VENDOR_APPLICATION_INCOMPLETE;
  readonly status = HttpStatus.UNPROCESSABLE_ENTITY;

  constructor(missingRequirements: string[]) {
    super('Hồ sơ chưa đủ điều kiện nộp xét duyệt', {
      missingRequirements,
    });
  }
}

export class VendorApplicationAccessDeniedError extends AppError {
  readonly code = ERROR_CODES.VENDOR_APPLICATION_ACCESS_DENIED;
  readonly status = HttpStatus.FORBIDDEN;

  constructor() {
    super('Bạn không có quyền truy cập hoặc chỉnh sửa hồ sơ đăng ký này');
  }
}

export class InvalidVendorDocumentError extends AppError {
  readonly code = ERROR_CODES.INVALID_VENDOR_DOCUMENT;
  readonly status = HttpStatus.UNPROCESSABLE_ENTITY;

  constructor(message: string) {
    super(message);
  }
}
