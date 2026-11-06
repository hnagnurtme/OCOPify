import { ResourceConflictError, ResourceNotFoundError } from '@/core/errors/index.js';

/** The refund id names no row. */
export class DisputeCaseNotFoundError extends ResourceNotFoundError {
  constructor(id: string) {
    super('DisputeCase', id);
  }
}

/** Already decided, or not one of the two dispute reasons the desk arbitrates. */
export class DisputeCaseNotOpenError extends ResourceConflictError {
  constructor(id: string, status: string, reason: string) {
    super('Ca tranh chấp không còn chờ phân xử', { id, status, reason });
  }
}

/**
 * "Duyệt & Khách tự Hủy" on a case filed with a return, or "Duyệt & Thu hồi"
 * on one filed without. `RefundService` follows the stored flag, so the button
 * would claim a behaviour the system does not perform (DR-0046 §3).
 */
export class DisputeDecisionMismatchError extends ResourceConflictError {
  constructor(id: string, decision: string, isReturnRequired: boolean) {
    super(
      isReturnRequired
        ? 'Ca này khách đã chọn trả hàng: chỉ duyệt được kèm thu hồi'
        : 'Ca này khách không trả hàng: chỉ duyệt được theo hướng khách tự huỷ hàng',
      { id, decision, isReturnRequired },
    );
  }
}
