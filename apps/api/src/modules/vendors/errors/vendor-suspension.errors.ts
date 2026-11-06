import { HttpStatus } from '@nestjs/common';

import { ERROR_CODES } from '@/common/index.js';
import { AppError } from '@/core/errors/app.error.js';

/**
 * Errors of the manual shop suspension (plan/09 Q32). Kept apart from
 * `vendor.errors.ts`, which belongs to the `contract` lane's half of this
 * module; `VendorSuspendedError` there is the refusal `updateOperation` gives.
 */

export class VendorAlreadySuspendedError extends AppError {
  readonly code = ERROR_CODES.VENDOR_ALREADY_SUSPENDED;
  readonly status = HttpStatus.CONFLICT;

  constructor(vendorId: string, minLiftedAt: Date) {
    super('Gian hàng đang bị khoá, không tạo thêm lượt khoá', {
      vendorId,
      minLiftedAt: minLiftedAt.toISOString(),
    });
  }
}

export class VendorNotSuspendedError extends AppError {
  readonly code = ERROR_CODES.VENDOR_NOT_SUSPENDED;
  readonly status = HttpStatus.CONFLICT;

  constructor(vendorId: string) {
    super('Gian hàng không có lượt khoá nào đang mở', { vendorId });
  }
}

/** The seven-day floor is a rule of the platform, not a default (Spec §8.3). */
export class VendorSuspensionTooEarlyError extends AppError {
  readonly code = ERROR_CODES.VENDOR_SUSPENSION_TOO_EARLY;
  readonly status = HttpStatus.CONFLICT;

  constructor(vendorId: string, minLiftedAt: Date) {
    super('Chưa tới mốc tối thiểu 07 ngày, chưa gỡ khoá được', {
      vendorId,
      minLiftedAt: minLiftedAt.toISOString(),
    });
  }
}
