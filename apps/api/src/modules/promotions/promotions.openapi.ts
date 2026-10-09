import { HttpStatus, applyDecorators } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';

import { ApiProblemResponses } from '@/common/decorators/api-problem.decorator.js';

import {
  AdminFlashSaleDetailResponseDto,
  AdminFlashSaleEntryResponseDto,
  AdminFlashSaleSummaryPageResponseDto,
  FlashSaleProductCardPageResponseDto,
  PublicCurrentFlashSaleResponseDto,
} from './promotions.response.js';

const LOCATION_HEADER = {
  Location: { description: 'Resource representation URL', schema: { type: 'string' } },
} as const;

function commonProblems(): MethodDecorator {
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

/* ==========================================================================
   Class-level tags
   ========================================================================== */

export function ApiPublicPromotions(): MethodDecorator & ClassDecorator {
  return applyDecorators(ApiTags('Flash Sales (Storefront)'));
}

export function ApiAdminPromotions(): MethodDecorator & ClassDecorator {
  return applyDecorators(ApiTags('Admin Flash Sales'), ApiBearerAuth('access-token'));
}

/* ==========================================================================
   Storefront
   ========================================================================== */

export function ApiGetCurrentFlashSale(): MethodDecorator {
  return applyDecorators(
    commonProblems(),
    ApiOperation({
      summary: 'Lấy chiến dịch Flash Sale đang diễn ra',
      description:
        'Trả về chiến dịch PUBLISHED có startsAt <= thời gian DB < endsAt. ' +
        'Không có chiến dịch thì trả 200 với data = null. serverTime dùng để đồng bộ đồng hồ đếm ngược.',
    }),
    ApiResponse({
      type: PublicCurrentFlashSaleResponseDto,
      status: 200,
      description: 'Chiến dịch hiện hành hoặc null',
    }),
  );
}

export function ApiGetFlashSaleProducts(): MethodDecorator {
  return applyDecorators(
    commonProblems(),
    ApiOperation({
      summary: 'Lấy danh sách sản phẩm của chiến dịch Flash Sale đang diễn ra',
      description:
        'Sắp xếp theo sortOrder rồi đến ID. Entry nào có sản phẩm không còn đủ điều kiện công khai, ' +
        'hoặc có giá sale không còn nhỏ hơn giá thường, sẽ bị ẩn.',
    }),
    ApiResponse({
      type: FlashSaleProductCardPageResponseDto,
      status: 200,
      description: 'Danh sách thẻ Flash Sale kèm phân trang',
    }),
  );
}

/* ==========================================================================
   Admin — Campaigns
   ========================================================================== */

export function ApiGetAdminFlashSales(): MethodDecorator {
  return applyDecorators(
    commonProblems(),
    ApiOperation({ summary: 'Admin tra cứu danh sách chiến dịch Flash Sale' }),
    ApiResponse({
      type: AdminFlashSaleSummaryPageResponseDto,
      status: 200,
      description: 'Danh sách chiến dịch kèm số entry',
    }),
  );
}

export function ApiGetAdminFlashSaleById(): MethodDecorator {
  return applyDecorators(
    commonProblems(),
    ApiOperation({ summary: 'Admin xem chi tiết chiến dịch kèm toàn bộ entry' }),
    ApiResponse({
      type: AdminFlashSaleDetailResponseDto,
      status: 200,
      description: 'Chi tiết chiến dịch',
    }),
  );
}

export function ApiCreateFlashSale(): MethodDecorator {
  return applyDecorators(
    commonProblems(),
    ApiOperation({ summary: 'Admin tạo chiến dịch Flash Sale mới (DRAFT)' }),
    ApiResponse({
      type: AdminFlashSaleDetailResponseDto,
      status: 201,
      headers: LOCATION_HEADER,
      description: 'Tạo chiến dịch thành công',
    }),
  );
}

export function ApiUpdateFlashSale(): MethodDecorator {
  return applyDecorators(
    commonProblems(),
    ApiOperation({
      summary: 'Admin cập nhật chiến dịch (chỉ khi DRAFT)',
      description:
        'Không nhận status/publishedAt. Muốn sửa chiến dịch đã xuất bản thì phải rút về DRAFT trước.',
    }),
    ApiResponse({
      type: AdminFlashSaleDetailResponseDto,
      status: 200,
      description: 'Cập nhật thành công',
    }),
  );
}

export function ApiArchiveFlashSale(): MethodDecorator {
  return applyDecorators(
    commonProblems(),
    ApiOperation({ summary: 'Admin lưu kho chiến dịch (ARCHIVED, không khôi phục)' }),
    ApiResponse({ status: 204, description: 'Lưu kho thành công' }),
  );
}

export function ApiPublishFlashSale(): MethodDecorator {
  return applyDecorators(
    commonProblems(),
    ApiOperation({
      summary: 'Admin xuất bản chiến dịch Flash Sale',
      description:
        'Yêu cầu: có ít nhất 1 entry; mọi entry phải có sản phẩm đủ điều kiện công khai và giá sale < giá thường; ' +
        'không trùng lịch với chiến dịch đã xuất bản khác (nếu trùng thì trả 409).',
    }),
    ApiResponse({
      type: AdminFlashSaleDetailResponseDto,
      status: 200,
      description: 'Xuất bản thành công',
    }),
  );
}

export function ApiUnpublishFlashSale(): MethodDecorator {
  return applyDecorators(
    commonProblems(),
    ApiOperation({ summary: 'Admin rút chiến dịch về bản thảo (DRAFT)' }),
    ApiResponse({
      type: AdminFlashSaleDetailResponseDto,
      status: 200,
      description: 'Rút về bản thảo thành công',
    }),
  );
}

/* ==========================================================================
   Admin — Entries
   ========================================================================== */

export function ApiAddFlashSaleEntry(): MethodDecorator {
  return applyDecorators(
    commonProblems(),
    ApiOperation({
      summary: 'Admin thêm biến thể sản phẩm vào chiến dịch (chỉ khi DRAFT)',
      description:
        'Mỗi chiến dịch tối đa 100 entry. Giá sale phải nhỏ hơn giá thường của chính biến thể đó.',
    }),
    ApiResponse({
      type: AdminFlashSaleEntryResponseDto,
      status: 201,
      headers: LOCATION_HEADER,
      description: 'Thêm entry thành công',
    }),
  );
}

export function ApiGetFlashSaleEntry(): MethodDecorator {
  return applyDecorators(
    commonProblems(),
    ApiOperation({ summary: 'Admin xem chi tiết một entry Flash Sale' }),
    ApiResponse({
      type: AdminFlashSaleEntryResponseDto,
      status: 200,
      description: 'Chi tiết entry',
    }),
  );
}

export function ApiUpdateFlashSaleEntry(): MethodDecorator {
  return applyDecorators(
    commonProblems(),
    ApiOperation({
      summary: 'Admin sửa giá sale / thứ tự của entry (chỉ khi DRAFT)',
      description:
        'Không cho đổi variant hay chiến dịch; muốn đổi thì xóa entry này và tạo entry mới.',
    }),
    ApiResponse({
      type: AdminFlashSaleEntryResponseDto,
      status: 200,
      description: 'Cập nhật thành công',
    }),
  );
}

export function ApiArchiveFlashSaleEntry(): MethodDecorator {
  return applyDecorators(
    commonProblems(),
    ApiOperation({ summary: 'Admin xóa mềm entry khỏi chiến dịch (chỉ khi DRAFT)' }),
    ApiResponse({ status: 204, description: 'Xóa entry thành công' }),
  );
}
