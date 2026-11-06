import { HttpStatus, applyDecorators } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';

import { ApiProblemResponses } from '@/common/decorators/api-problem.decorator.js';

import {
  AdminUserDetailResponseDto,
  AdminUserPageResponseDto,
  RevealedPhoneResponseDto,
} from './users.response.js';

const PROBLEMS = [
  HttpStatus.BAD_REQUEST,
  HttpStatus.UNAUTHORIZED,
  HttpStatus.FORBIDDEN,
  HttpStatus.NOT_FOUND,
  HttpStatus.CONFLICT,
  HttpStatus.UNPROCESSABLE_ENTITY,
  HttpStatus.TOO_MANY_REQUESTS,
  HttpStatus.INTERNAL_SERVER_ERROR,
] as const;

export function ApiAdminUsers(): MethodDecorator & ClassDecorator {
  return applyDecorators(ApiTags('Admin Users'), ApiBearerAuth('access-token'));
}

export function ApiListAdminUsers(): MethodDecorator {
  return applyDecorators(
    ApiProblemResponses(...PROBLEMS),
    ApiOperation({
      summary: 'Admin tra cứu danh sách người dùng',
      description:
        'Sắp xếp cố định theo ngày tạo giảm dần. Số điện thoại luôn bị che (`phoneMasked`); `passwordHash` không bao giờ trả về.',
    }),
    ApiResponse({
      type: AdminUserPageResponseDto,
      status: HttpStatus.OK,
      description: 'Danh sách người dùng',
    }),
  );
}

export function ApiGetAdminUser(): MethodDecorator {
  return applyDecorators(
    ApiProblemResponses(...PROBLEMS),
    ApiOperation({ summary: 'Admin xem chi tiết một người dùng và các thành viên gian hàng' }),
    ApiResponse({
      type: AdminUserDetailResponseDto,
      status: HttpStatus.OK,
      description: 'Chi tiết người dùng',
    }),
  );
}

export function ApiUpdateUserStatus(): MethodDecorator {
  return applyDecorators(
    ApiProblemResponses(...PROBLEMS),
    ApiOperation({
      summary: 'Admin vô hiệu hoá hoặc mở lại tài khoản',
      description:
        'Đặt `isActive`. Vô hiệu hoá thu hồi mọi phiên đăng nhập trong cùng giao dịch. Từ chối khi tự vô hiệu chính mình (403) hoặc vô hiệu quản trị tổng cuối cùng (409).',
    }),
    ApiResponse({
      type: AdminUserDetailResponseDto,
      status: HttpStatus.OK,
      description: 'Người dùng sau khi cập nhật',
    }),
  );
}

export function ApiUpdateUserRole(): MethodDecorator {
  return applyDecorators(
    ApiProblemResponses(...PROBLEMS),
    ApiOperation({
      summary: 'Admin đổi vai trò giữa Khách hàng và Quản trị sàn',
      description:
        'Chỉ `CUSTOMER` và `PLATFORM_ADMIN` (DR-0011). Người đích đang giữ vai trò gian hàng bị từ chối 422. Mọi phiên của người đích bị thu hồi. Bổ nhiệm bắt buộc gửi `platformDesk` (`null` là quản trị tổng); hạ vai trò xoá bàn về `null`. Từ chối tự đổi vai trò (403) và hạ quản trị tổng cuối cùng (409).',
    }),
    ApiResponse({
      type: AdminUserDetailResponseDto,
      status: HttpStatus.OK,
      description: 'Người dùng sau khi đổi vai trò',
    }),
  );
}

export function ApiUpdateUserDesk(): MethodDecorator {
  return applyDecorators(
    ApiProblemResponses(...PROBLEMS),
    ApiOperation({
      summary: 'Admin đổi bàn nghiệp vụ của một quản trị sàn',
      description:
        '`platformDesk` là `COMPLIANCE`, `FINANCE`, `DISPUTE` hoặc `null` (quản trị tổng). Chỉ áp dụng cho `PLATFORM_ADMIN` (422 với vai trò khác). Mọi phiên của người đích bị thu hồi trong cùng giao dịch. Giá trị không đổi thì không ghi audit. Từ chối tự đổi bàn (403) và chuyển quản trị tổng cuối cùng sang bàn (409).',
    }),
    ApiResponse({
      type: AdminUserDetailResponseDto,
      status: HttpStatus.OK,
      description: 'Người dùng sau khi đổi bàn',
    }),
  );
}

export function ApiRevealUserPhone(): MethodDecorator {
  return applyDecorators(
    ApiProblemResponses(...PROBLEMS),
    ApiOperation({
      summary: 'Admin xem số điện thoại đầy đủ của người dùng',
      description: 'Mỗi lần gọi ghi một dòng `audit_logs` `USER_PHONE_REVEALED` (không chứa số).',
    }),
    ApiResponse({
      type: RevealedPhoneResponseDto,
      status: HttpStatus.OK,
      description: 'Số điện thoại đầy đủ',
    }),
  );
}

export function ApiTriggerUserPasswordReset(): MethodDecorator {
  return applyDecorators(
    ApiProblemResponses(...PROBLEMS),
    ApiOperation({
      summary: 'Admin gửi mail đặt lại mật khẩu cho người dùng',
      description:
        'Chạy lại luồng quên mật khẩu; admin không đặt và không thấy mật khẩu. Luôn 204 dù tài khoản có đủ điều kiện nhận mail hay không.',
    }),
    ApiResponse({ status: HttpStatus.NO_CONTENT, description: 'Đã ghi nhận yêu cầu' }),
  );
}
