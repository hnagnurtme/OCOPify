import { HttpStatus } from '@nestjs/common';

import { ERROR_CODES } from '@/common/index.js';
import { AppError } from '@/core/errors/app.error.js';

export class MediaAssetNotFoundError extends AppError {
  readonly code = ERROR_CODES.MEDIA_ASSET_NOT_FOUND;
  readonly status = HttpStatus.NOT_FOUND;

  constructor(id: string) {
    super(`Tài nguyên media với ID "${id}" không tồn tại hoặc đã bị xóa`, { id });
  }
}

export class MediaUploadNotVerifiedError extends AppError {
  readonly code = ERROR_CODES.MEDIA_NOT_VERIFIED;
  readonly status = HttpStatus.CONFLICT;

  constructor(reason: string) {
    super(`Xác minh tài nguyên media thất bại: ${reason}`, { reason });
  }
}

export class InvalidMediaOperationError extends AppError {
  readonly code = ERROR_CODES.INVALID_MEDIA_OPERATION;
  readonly status = HttpStatus.UNPROCESSABLE_ENTITY;

  constructor(detail: string) {
    super(detail, { detail });
  }
}

export class VendorMediaAccessError extends AppError {
  readonly code = ERROR_CODES.FORBIDDEN;
  readonly status = HttpStatus.FORBIDDEN;

  constructor() {
    super('Phiên làm việc chưa gắn với gian hàng nào');
  }
}
