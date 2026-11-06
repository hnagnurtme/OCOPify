import { HttpStatus } from '@nestjs/common';

import { ERROR_CODES } from '@/common/index.js';
import { AppError } from '@/core/errors/app.error.js';

/*
 * Errors of the compliance desk's SLA backlog and renewal review (plan/10 4a,
 * 4b; DR-0044 §6–§8). They reuse existing codes: `common/` is outside this
 * lane, and each of these is a plain conflict, validation or not-found case.
 */

/** Triage or escalation asked of a hồ sơ that no longer awaits a decision. */
export class ApplicationNotAwaitingReviewError extends AppError {
  readonly code = ERROR_CODES.RESOURCE_CONFLICT;
  readonly status = HttpStatus.CONFLICT;

  constructor(id: string, status: string) {
    super(`Hồ sơ "${id}" không còn chờ thẩm định (trạng thái ${status})`, { id, status });
  }
}

/** The reviewer is not compliance staff (or a full platform admin). */
export class InvalidComplianceReviewerError extends AppError {
  readonly code = ERROR_CODES.VALIDATION_FAILED;
  readonly status = HttpStatus.UNPROCESSABLE_ENTITY;

  constructor(reviewerId: string) {
    super('Chuyên viên được phân công phải là nhân sự bàn Kiểm duyệt đang hoạt động', {
      reviewerId,
    });
  }
}

/** Q48: escalation goes to a full platform admin; none is active. */
export class EscalationTargetMissingError extends AppError {
  readonly code = ERROR_CODES.RESOURCE_CONFLICT;
  readonly status = HttpStatus.CONFLICT;

  constructor() {
    super('Không có Quản trị tổng nào đang hoạt động để nhận hồ sơ leo thang');
  }
}

export class ProductRenewalNotFoundError extends AppError {
  readonly code = ERROR_CODES.PRODUCT_CERTIFICATION_NOT_FOUND;
  readonly status = HttpStatus.NOT_FOUND;

  constructor(id: string) {
    super(`Hồ sơ gia hạn chứng nhận "${id}" không tồn tại`, { id });
  }
}

/** A renewal decision on a row that is not `PENDING`. */
export class ProductRenewalStateError extends AppError {
  readonly code = ERROR_CODES.RESOURCE_CONFLICT;
  readonly status = HttpStatus.CONFLICT;

  constructor(id: string, status: string) {
    super(`Chỉ thẩm định được hồ sơ gia hạn đang chờ (hiện tại ${status})`, { id, status });
  }
}
