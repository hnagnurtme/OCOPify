import { HttpStatus } from '@nestjs/common';

import { ERROR_CODES } from '@/common/index.js';
import { AppError } from '@/core/errors/app.error.js';

/**
 * Two refusals, both 403, both about the caller rather than about a row: this
 * module reads aggregates, so there is no "that id belongs to another shop"
 * case to disguise as a 404.
 */

export class VendorFinanceContextRequiredError extends AppError {
  readonly code = ERROR_CODES.FORBIDDEN;
  readonly status = HttpStatus.FORBIDDEN;

  constructor() {
    super('Phiên làm việc chưa gắn với gian hàng nào');
  }
}

/**
 * Layer 2 of three. `PoliciesGuard` already asked `can('manage', 'Payout')`
 * with a string subject, and CASL ignores every condition when the subject is
 * a string — so the guard proves the role carries the rule, never that the
 * rule points at *this* shop. The service asks again with
 * `subject('Payout', { id, vendorId })`; RLS is the third and last layer.
 */
export class VendorFinanceForbiddenError extends AppError {
  readonly code = ERROR_CODES.FORBIDDEN;
  readonly status = HttpStatus.FORBIDDEN;

  constructor() {
    super('Tài khoản không có quyền xem dòng tiền của gian hàng này');
  }
}
