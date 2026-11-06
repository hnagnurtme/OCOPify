import { ResourceConflictError, ResourceNotFoundError } from '@/core/errors/index.js';

/** The dispute id names no row. */
export class DisputeCaseNotFoundError extends ResourceNotFoundError {
  constructor(id: string) {
    super('DisputeCase', id);
  }
}

/** Already decided: only a `PENDING` case takes a verdict. */
export class DisputeCaseNotOpenError extends ResourceConflictError {
  constructor(id: string, status: string) {
    super('Ca tranh chấp không còn chờ phân xử', { id, status });
  }
}

/**
 * A case with no refund behind it (or a refund already closed elsewhere):
 * there is no money to move, so the desk cannot rule on it.
 */
export class DisputeRefundMissingError extends ResourceConflictError {
  constructor(id: string, refundStatus: string | null) {
    super('Ca tranh chấp không còn yêu cầu hoàn tiền đang mở', { id, refundStatus });
  }
}

/** "Duyệt & Thu hồi hàng" needs the forward shipment whose addresses the return swaps. */
export class DisputeReturnShipmentMissingError extends ResourceConflictError {
  constructor(id: string, subOrderId: string) {
    super('Đơn con chưa có vận đơn chiều đi nên không tạo được vận đơn thu hồi', {
      id,
      subOrderId,
    });
  }
}

export class RtoAssessmentNotFoundError extends ResourceNotFoundError {
  constructor(id: string) {
    super('RtoAssessment', id);
  }
}

/** Already assessed: a verdict moves money and is not taken twice. */
export class RtoAssessmentNotPendingError extends ResourceConflictError {
  constructor(id: string, status: string) {
    super('Bưu kiện chuyển hoàn đã được thẩm định', { id, status });
  }
}
