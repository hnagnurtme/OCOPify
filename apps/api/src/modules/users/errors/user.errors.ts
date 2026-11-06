import { HttpStatus } from '@nestjs/common';

import { ERROR_CODES } from '@/common/index.js';
import { AppError } from '@/core/errors/app.error.js';

/**
 * Errors of `/admin/users`. They reuse the generic codes: nothing on the web
 * branches on them, and a new code is permanent once shipped
 * (`common/constants/error-codes.ts`).
 */

/** Acting on one's own account (deactivate, change role). */
export class UserSelfActionError extends AppError {
  readonly code = ERROR_CODES.FORBIDDEN;
  readonly status = HttpStatus.FORBIDDEN;

  constructor() {
    super('Không thể tự vô hiệu hoá hoặc đổi vai trò của chính mình');
  }
}

/** Removing the last full platform admin would leave the platform with no way in. */
export class LastPlatformAdminError extends AppError {
  readonly code = ERROR_CODES.RESOURCE_CONFLICT;
  readonly status = HttpStatus.CONFLICT;

  constructor() {
    super('Đây là quản trị tổng cuối cùng đang hoạt động, không thể vô hiệu hoặc hạ vai trò');
  }
}

export class UserRoleTransitionError extends AppError {
  readonly code = ERROR_CODES.VALIDATION_FAILED;
  readonly status = HttpStatus.UNPROCESSABLE_ENTITY;

  constructor(from: string, to: string) {
    super(
      'Màn này chỉ đổi giữa Khách hàng và Quản trị sàn; vai trò gian hàng được quản lý ở màn thành viên gian hàng',
      { from, to },
    );
  }
}
