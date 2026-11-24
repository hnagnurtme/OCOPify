import { HttpStatus, applyDecorators } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';

import { ApiProblemResponses } from '@/common/decorators/api-problem.decorator.js';

import {
  VendorOrderDetailResponseDto,
  VendorOrderPageResponseDto,
  VendorOrderStatsResponseDto,
} from './vendor-orders.response.js';

/**
 * The same set of problem statuses on every endpoint of this surface: 403 when
 * the session carries no shop, 404 when the code belongs to another shop, 400
 * when the step is outside the state machine, 409 when the shipment is missing.
 */
const VENDOR_ORDER_PROBLEMS = [
  HttpStatus.BAD_REQUEST,
  HttpStatus.UNAUTHORIZED,
  HttpStatus.FORBIDDEN,
  HttpStatus.NOT_FOUND,
  HttpStatus.CONFLICT,
  HttpStatus.UNPROCESSABLE_ENTITY,
  HttpStatus.TOO_MANY_REQUESTS,
  HttpStatus.INTERNAL_SERVER_ERROR,
] as const;

export function ApiVendorOrders(): MethodDecorator & ClassDecorator {
  return applyDecorators(ApiTags('Vendor Orders'), ApiBearerAuth('access-token'));
}

export function ApiListVendorOrders(): MethodDecorator {
  return applyDecorators(
    ApiProblemResponses(...VENDOR_ORDER_PROBLEMS),
    ApiOperation({
      summary: 'Gian hàng tra cứu danh sách đơn hàng con của chính mình',
      description:
        'Lọc theo trạng thái, khoảng thời gian tạo đơn và mã đơn. Mọi truy vấn chạy trong phiên `vendor`, nên RLS `sub_orders` là lớp chặn cuối.',
    }),
    ApiResponse({
      type: VendorOrderPageResponseDto,
      status: 200,
      description: 'Danh sách đơn hàng con kèm phân trang',
    }),
  );
}

export function ApiGetVendorOrderStats(): MethodDecorator {
  return applyDecorators(
    ApiProblemResponses(...VENDOR_ORDER_PROBLEMS),
    ApiOperation({
      summary: 'Đếm đơn hàng con theo trạng thái cho nhãn tab và thẻ KPI',
      description:
        'Đếm trên toàn bộ gian hàng, không phải trên trang đang xem. `overdueConfirmationCount` là số đơn đã quá hạn `confirm_by_at` mà chưa xác nhận.',
    }),
    ApiResponse({
      type: VendorOrderStatsResponseDto,
      status: 200,
      description: 'Số lượng đơn theo từng trạng thái',
    }),
  );
}

export function ApiGetVendorOrder(): MethodDecorator {
  return applyDecorators(
    ApiProblemResponses(...VENDOR_ORDER_PROBLEMS),
    ApiOperation({
      summary: 'Chi tiết một đơn hàng con của gian hàng',
      description:
        'Gồm danh sách mặt hàng, địa chỉ nhận lấy từ ảnh chụp trên vận đơn, vận đơn và lịch sử chuyển trạng thái.',
    }),
    ApiResponse({
      type: VendorOrderDetailResponseDto,
      status: 200,
      description: 'Chi tiết đơn hàng con',
    }),
  );
}

export function ApiConfirmVendorOrder(): MethodDecorator {
  return applyDecorators(
    ApiProblemResponses(...VENDOR_ORDER_PROBLEMS),
    ApiOperation({
      summary: 'Gian hàng xác nhận đơn hàng',
      description: 'Chuyển `AWAITING_CONFIRMATION` sang `CONFIRMED` và ghi một dòng lịch sử.',
    }),
    ApiResponse({
      type: VendorOrderDetailResponseDto,
      status: 200,
      description: 'Đơn hàng con sau khi xác nhận',
    }),
  );
}

export function ApiPackVendorOrder(): MethodDecorator {
  return applyDecorators(
    ApiProblemResponses(...VENDOR_ORDER_PROBLEMS),
    ApiOperation({
      summary: 'Gian hàng bắt đầu đóng gói',
      description: 'Chuyển `CONFIRMED` sang `PACKING` và ghi một dòng lịch sử.',
    }),
    ApiResponse({
      type: VendorOrderDetailResponseDto,
      status: 200,
      description: 'Đơn hàng con sau khi chuyển sang đóng gói',
    }),
  );
}

export function ApiHandOverVendorOrder(): MethodDecorator {
  return applyDecorators(
    ApiProblemResponses(...VENDOR_ORDER_PROBLEMS),
    ApiOperation({
      summary: 'Gian hàng bàn giao kiện hàng cho đơn vị vận chuyển',
      description:
        'Chuyển `PACKING` sang `SHIPPING` và cập nhật vận đơn đã tạo từ lúc đặt hàng sang `PICKED`. Không tạo vận đơn mới.',
    }),
    ApiResponse({
      type: VendorOrderDetailResponseDto,
      status: 200,
      description: 'Đơn hàng con sau khi bàn giao',
    }),
  );
}

export function ApiReviewVendorOrderCancellation(): MethodDecorator {
  return applyDecorators(
    ApiProblemResponses(...VENDOR_ORDER_PROBLEMS),
    ApiOperation({
      summary: 'Gian hàng duyệt hoặc từ chối yêu cầu huỷ đơn của khách',
      description:
        'Đồng ý thì hoàn tồn kho, hoàn lượt dùng mã giảm giá và huỷ vận đơn; từ chối thì ghi lý do và tiếp tục giao.',
    }),
    ApiResponse({
      type: VendorOrderDetailResponseDto,
      status: 200,
      description: 'Đơn hàng con sau khi xét duyệt yêu cầu huỷ',
    }),
  );
}

export function ApiReceiveVendorOrderReturn(): MethodDecorator {
  return applyDecorators(
    ApiProblemResponses(...VENDOR_ORDER_PROBLEMS),
    ApiOperation({
      summary: 'Gian hàng xác nhận đã nhận lại kiện hàng hoàn về',
      description:
        'Kiện chuyển hoàn (giao thất bại): đơn con sang `RETURNED`, `RESELLABLE` cộng lại tồn kho, `DISCARDED` không cộng. Kiện thu hồi theo khiếu nại: `RESELLABLE`/`DISCARDED` chốt hoàn tiền cho khách, `MISMATCH` trả ca về bàn phân xử.',
    }),
    ApiResponse({
      type: VendorOrderDetailResponseDto,
      status: 200,
      description: 'Đơn hàng con sau khi xác nhận',
    }),
  );
}
