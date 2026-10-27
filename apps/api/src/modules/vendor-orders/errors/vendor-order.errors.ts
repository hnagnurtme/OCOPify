import { HttpStatus } from '@nestjs/common';

import { ERROR_CODES } from '@/common/index.js';
import { AppError } from '@/core/errors/app.error.js';

/**
 * 404 rather than 403 for a sub-order that belongs to another cooperative
 * (rule 06 §C5): a 403 would confirm that the code exists, and the codes are
 * guessable — `OCOP-<date>-<six digits>-P<n>`.
 */
export class VendorOrderNotFoundError extends AppError {
  readonly code = ERROR_CODES.VENDOR_ORDER_NOT_FOUND;
  readonly status = HttpStatus.NOT_FOUND;

  constructor(subOrderCode: string) {
    super(`Không tìm thấy đơn hàng con "${subOrderCode}"`, { subOrderCode });
  }
}

/**
 * A step the state machine does not allow.
 *
 * 400, not 409, because `plan/08-vendor-orders-finance-dashboard.md` §6 states
 * the contract the tests assert: every step outside the allowed matrix answers
 * 400 and writes no `order_state_history` row.
 */
export class VendorOrderTransitionError extends AppError {
  readonly code = ERROR_CODES.VENDOR_ORDER_TRANSITION_INVALID;
  readonly status = HttpStatus.BAD_REQUEST;

  constructor(current: string, attempted: string) {
    super(`Đơn hàng con đang ở trạng thái "${current}", không thể chuyển sang "${attempted}".`, {
      currentStatus: current,
      attemptedStatus: attempted,
    });
  }
}

/**
 * Handover updates the shipment that checkout already created
 * (`checkout.service.ts:465`). A sub-order without one is a data fault, not a
 * reason to create a second shipment row behind the courier's back.
 */
export class VendorOrderShipmentMissingError extends AppError {
  readonly code = ERROR_CODES.VENDOR_ORDER_SHIPMENT_MISSING;
  readonly status = HttpStatus.CONFLICT;

  constructor(subOrderCode: string) {
    super(`Đơn hàng con "${subOrderCode}" chưa có vận đơn để bàn giao.`, { subOrderCode });
  }
}

/**
 * The caller holds `manage Order` but the session carries no active shop, so
 * there is no vendor scope to run the request in. Fail closed rather than fall
 * back to a wider one — the same refusal `VendorProductsService` raises.
 */
export class VendorOrderContextRequiredError extends AppError {
  readonly code = ERROR_CODES.FORBIDDEN;
  readonly status = HttpStatus.FORBIDDEN;

  constructor() {
    super('Phiên làm việc chưa gắn với gian hàng nào, không thể quản lý đơn hàng của gian hàng');
  }
}
