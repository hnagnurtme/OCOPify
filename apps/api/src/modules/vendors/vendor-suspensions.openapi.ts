import { HttpStatus, applyDecorators } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';

import { ApiProblemResponses } from '@/common/decorators/api-problem.decorator.js';

import {
  VendorSuspensionLiftResponseDto,
  VendorSuspensionResponseDto,
} from './vendor-suspensions.response.js';

export function ApiAdminVendorSuspensions(): MethodDecorator & ClassDecorator {
  return applyDecorators(ApiTags('Admin Vendors'), ApiBearerAuth('access-token'));
}

export function ApiSuspendVendor(): MethodDecorator {
  return applyDecorators(
    ApiProblemResponses(
      HttpStatus.BAD_REQUEST,
      HttpStatus.UNAUTHORIZED,
      HttpStatus.FORBIDDEN,
      HttpStatus.NOT_FOUND,
      HttpStatus.CONFLICT,
      HttpStatus.UNPROCESSABLE_ENTITY,
      HttpStatus.TOO_MANY_REQUESTS,
      HttpStatus.INTERNAL_SERVER_ERROR,
    ),
    ApiOperation({
      summary: 'Admin khoá gian hàng HTX (tối thiểu 07 ngày)',
      description:
        'Tạo một lượt khoá thủ công (Q32): gian hàng chuyển `OFFLINE`, toàn bộ sản phẩm rụng khỏi sàn, `minLiftedAt = startsAt + 7 ngày`. Chủ nhiệm HTX (OWNER) nhận thông báo trong ứng dụng và email (Q34). 409 `VENDOR_ALREADY_SUSPENDED` nếu đang có lượt khoá chưa gỡ.',
    }),
    ApiResponse({
      type: VendorSuspensionResponseDto,
      status: HttpStatus.CREATED,
      description: 'Lượt khoá vừa tạo',
    }),
  );
}

export function ApiLiftVendorSuspension(): MethodDecorator {
  return applyDecorators(
    ApiProblemResponses(
      HttpStatus.BAD_REQUEST,
      HttpStatus.UNAUTHORIZED,
      HttpStatus.FORBIDDEN,
      HttpStatus.NOT_FOUND,
      HttpStatus.CONFLICT,
      HttpStatus.UNPROCESSABLE_ENTITY,
      HttpStatus.TOO_MANY_REQUESTS,
      HttpStatus.INTERNAL_SERVER_ERROR,
    ),
    ApiOperation({
      summary: 'Admin gỡ khoá gian hàng HTX',
      description:
        'Ghi `liftedAt` rồi thử mở bán lại qua đúng các điều kiện của `PATCH admin/vendors/:id/operation`. Điều kiện không đạt thì gian hàng ở lại `OFFLINE` (không còn khoá) và `reopenBlockedReason` nói lý do. 409 `VENDOR_SUSPENSION_TOO_EARLY` trước `minLiftedAt`, 409 `VENDOR_NOT_SUSPENDED` khi không có lượt khoá đang mở.',
    }),
    ApiResponse({
      type: VendorSuspensionLiftResponseDto,
      status: HttpStatus.OK,
      description: 'Kết quả gỡ khoá và mở bán lại',
    }),
  );
}
