import { HttpStatus, applyDecorators } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';

import { ApiProblemResponses } from '@/common/decorators/api-problem.decorator.js';

import {
  AdminReviewPageResponseDto,
  AdminReviewResponseDto,
  AdminReviewStatsResponseDto,
} from './admin-reviews.response.js';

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

export function ApiAdminReviews(): MethodDecorator & ClassDecorator {
  return applyDecorators(ApiTags('Admin Reviews'), ApiBearerAuth('access-token'));
}

export function ApiListAdminReviews(): MethodDecorator {
  return applyDecorators(
    problems(),
    ApiOperation({
      summary: 'Sàn tra cứu đánh giá sản phẩm của mọi gian hàng',
      description:
        'Hậu kiểm (Q38): đánh giá đăng ngay, sàn ẩn sau. Bỏ `status` thì trả cả APPROVED lẫn HIDDEN, ' +
        'mới nhất trước. `q` khớp nội dung, tên người viết, tên sản phẩm hoặc tên gian hàng.',
    }),
    ApiResponse({
      type: AdminReviewPageResponseDto,
      status: 200,
      description: 'Danh sách đánh giá kèm sản phẩm, gian hàng và lần kiểm duyệt gần nhất',
    }),
  );
}

export function ApiGetAdminReviewStats(): MethodDecorator {
  return applyDecorators(
    problems(),
    ApiOperation({
      summary: 'Sàn xem chỉ số đánh giá',
      description:
        '"7 ngày qua" là cửa sổ trượt theo giờ máy chủ cơ sở dữ liệu. Không có chỉ số gắn cờ tự động ' +
        'hay khiếu nại: hệ thống chưa có nguồn cho các số đó (DR-0042 Lệch #37).',
    }),
    ApiResponse({
      type: AdminReviewStatsResponseDto,
      status: 200,
      description: 'Tổng, đã ẩn, mới trong 7 ngày, 1–2 sao trong 7 ngày, điểm trung bình',
    }),
  );
}

export function ApiHideAdminReview(): MethodDecorator {
  return applyDecorators(
    problems(),
    ApiOperation({
      summary: 'Sàn ẩn một đánh giá',
      description:
        'APPROVED → HIDDEN, lưu người ẩn, thời điểm và lý do (bắt buộc), ghi audit. Đánh giá rời trang ' +
        'sản phẩm và không còn tính vào điểm trung bình công khai. Ẩn lại một đánh giá đã ẩn trả 409.',
    }),
    ApiResponse({ type: AdminReviewResponseDto, status: 200, description: 'Đánh giá sau khi ẩn' }),
  );
}

export function ApiUnhideAdminReview(): MethodDecorator {
  return applyDecorators(
    problems(),
    ApiOperation({
      summary: 'Sàn hiện lại một đánh giá đã ẩn',
      description:
        'HIDDEN → APPROVED, ghi audit. Lý do của lần ẩn trước được giữ làm lịch sử. Idempotent: gọi trên ' +
        'đánh giá đang hiển thị trả lại đánh giá đó, không ghi gì.',
    }),
    ApiResponse({
      type: AdminReviewResponseDto,
      status: 200,
      description: 'Đánh giá sau khi hiện lại',
    }),
  );
}
