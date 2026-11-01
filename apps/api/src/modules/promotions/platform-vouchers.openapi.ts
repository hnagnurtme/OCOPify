import { HttpStatus, applyDecorators } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';

import { ApiProblemResponses } from '@/common/decorators/api-problem.decorator.js';

import {
  PlatformVoucherBudgetResponseDto,
  PlatformVoucherPageResponseDto,
  PlatformVoucherResponseDto,
  PlatformVoucherStatsResponseDto,
} from './platform-voucher.response.js';

const LOCATION_HEADER = {
  Location: { description: 'Resource representation URL', schema: { type: 'string' } },
} as const;

function problems(): MethodDecorator {
  return ApiProblemResponses(
    HttpStatus.BAD_REQUEST,
    HttpStatus.UNAUTHORIZED,
    HttpStatus.FORBIDDEN,
    HttpStatus.NOT_FOUND,
    HttpStatus.CONFLICT,
    HttpStatus.UNPROCESSABLE_ENTITY,
    HttpStatus.TOO_MANY_REQUESTS,
    HttpStatus.INTERNAL_SERVER_ERROR,
  );
}

export function ApiAdminPlatformVouchers(): MethodDecorator & ClassDecorator {
  return applyDecorators(ApiTags('Admin Platform Vouchers'), ApiBearerAuth('access-token'));
}

export function ApiListPlatformVouchers(): MethodDecorator {
  return applyDecorators(
    problems(),
    ApiOperation({
      summary: 'Admin tra cứu danh sách ưu đãi toàn sàn',
      description:
        '`state` là trường dẫn xuất: SCHEDULED (chưa tới ngày bắt đầu), EXPIRED (hết hạn hoặc hết lượt), ' +
        'PAUSED (is_active = false), RUNNING. `q` khớp mã hoặc tiêu đề.',
    }),
    ApiResponse({
      type: PlatformVoucherPageResponseDto,
      status: 200,
      description: 'Danh sách ưu đãi kèm phân trang',
    }),
  );
}

export function ApiGetPlatformVoucherStats(): MethodDecorator {
  return applyDecorators(
    problems(),
    ApiOperation({
      summary: 'Admin xem ba thẻ thống kê ưu đãi toàn sàn',
      description:
        'Tháng tính theo giờ Việt Nam; bỏ `month` thì lấy tháng hiện tại. `budget.allocatedMinor` là ngân sách ' +
        'toàn sàn của tháng (Q35), null khi chưa đặt. `spentMinor` không tính đơn mà mọi đơn con đều đã huỷ ' +
        '(voucher được hoàn). `spentMinor > allocatedMinor` là vượt trần: chỉ để cảnh báo, không voucher nào bị dừng.',
    }),
    ApiResponse({
      type: PlatformVoucherStatsResponseDto,
      status: 200,
      description: 'Số voucher đang chạy, số lượt dùng trong tháng, ngân sách đã chi',
    }),
  );
}

export function ApiCreatePlatformVoucher(): MethodDecorator {
  return applyDecorators(
    problems(),
    ApiOperation({
      summary: 'Admin tạo ưu đãi toàn sàn',
      description: 'Mã trùng với một ưu đãi chưa xoá trả về 409.',
    }),
    ApiResponse({
      type: PlatformVoucherResponseDto,
      status: 201,
      headers: LOCATION_HEADER,
      description: 'Ưu đãi vừa tạo',
    }),
  );
}

export function ApiUpdatePlatformVoucher(): MethodDecorator {
  return applyDecorators(
    problems(),
    ApiOperation({
      summary: 'Admin sửa hoặc gia hạn ưu đãi toàn sàn',
      description:
        'Gia hạn là PATCH chỉ gửi `expiresAt`. Theo Q36: khi `usedCount > 0` chỉ sửa được `title`, ' +
        '`description`, `expiresAt` (phải muộn hơn hiện tại), `usageLimit` (không nhỏ hơn `usedCount`) và ' +
        '`isActive`; trường khác (liệt kê ở `lockedFields`) trả 409.',
    }),
    ApiResponse({
      type: PlatformVoucherResponseDto,
      status: 200,
      description: 'Ưu đãi sau khi cập nhật',
    }),
  );
}

export function ApiActivatePlatformVoucher(): MethodDecorator {
  return applyDecorators(
    problems(),
    ApiOperation({ summary: 'Admin cho ưu đãi toàn sàn tiếp tục chạy' }),
    ApiResponse({ type: PlatformVoucherResponseDto, status: 200, description: 'Ưu đãi đã bật' }),
  );
}

export function ApiPausePlatformVoucher(): MethodDecorator {
  return applyDecorators(
    problems(),
    ApiOperation({
      summary: 'Admin tạm dừng ưu đãi toàn sàn',
      description: 'Ưu đãi tạm dừng không xuất hiện ở `GET cart/platform-vouchers`.',
    }),
    ApiResponse({
      type: PlatformVoucherResponseDto,
      status: 200,
      description: 'Ưu đãi đã tạm dừng',
    }),
  );
}

export function ApiDeletePlatformVoucher(): MethodDecorator {
  return applyDecorators(
    problems(),
    ApiOperation({
      summary: 'Admin xoá mềm ưu đãi toàn sàn',
      description:
        'Theo Q36: ưu đãi đã có lượt dùng không xoá được (409), chỉ tạm dừng. ' +
        'Mã của ưu đãi đã xoá dùng lại được.',
    }),
    ApiResponse({ status: 204, description: 'Đã xoá' }),
  );
}

export function ApiPutPlatformVoucherBudget(): MethodDecorator {
  return applyDecorators(
    problems(),
    ApiOperation({
      summary: 'Admin đặt hoặc sửa ngân sách trợ giá toàn sàn của một tháng',
      description:
        '`month` là YYYY-MM theo giờ Việt Nam. Tạo mới hoặc thay giá trị cũ — idempotent, nên dùng PUT. ' +
        '`amountMinor` là số nguyên không âm. Chạm hay vượt ngân sách chỉ hiện cảnh báo ở `stats`, ' +
        'không tự dừng voucher (Q35).',
    }),
    ApiResponse({
      type: PlatformVoucherBudgetResponseDto,
      status: 200,
      description: 'Ngân sách của tháng sau khi lưu',
    }),
  );
}
