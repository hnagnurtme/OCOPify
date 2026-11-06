import { HttpStatus, applyDecorators } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';

import { ApiProblemResponses } from '@/common/decorators/api-problem.decorator.js';

import {
  AdminHomeSectionResponseDto,
  AdminHomeSectionsResponseDto,
  PublicHomeSectionsResponseDto,
} from './home-sections.response.js';

const LOCATION_HEADER = {
  Location: { description: 'Resource representation URL', schema: { type: 'string' } },
} as const;

function adminProblems(): MethodDecorator {
  return ApiProblemResponses(
    HttpStatus.BAD_REQUEST,
    HttpStatus.UNAUTHORIZED,
    HttpStatus.FORBIDDEN,
    HttpStatus.NOT_FOUND,
    HttpStatus.UNPROCESSABLE_ENTITY,
    HttpStatus.TOO_MANY_REQUESTS,
    HttpStatus.INTERNAL_SERVER_ERROR,
  );
}

export function ApiPublicHomeSections(): MethodDecorator & ClassDecorator {
  return applyDecorators(ApiTags('Home Sections (Storefront)'));
}

export function ApiAdminHomeSections(): MethodDecorator & ClassDecorator {
  return applyDecorators(ApiTags('Admin Home Sections'), ApiBearerAuth('access-token'));
}

export function ApiGetPublicHomeSections(): MethodDecorator {
  return applyDecorators(
    ApiProblemResponses(HttpStatus.TOO_MANY_REQUESTS, HttpStatus.INTERNAL_SERVER_ERROR),
    ApiOperation({
      summary: 'Các phân khu đang hiển thị trên trang chủ, theo thứ tự',
      description:
        'CAROUSEL trả `products` (sản phẩm tuyển tay còn công khai, tối đa maxItems); ' +
        'FLASH_SALE trả `flashSale` (chiến dịch đang chạy và sản phẩm của nó); ' +
        'BRAND_LIST trả `vendors` (HTX tiêu biểu). Phân khu không có gì để hiện bị bỏ khỏi danh sách.',
    }),
    ApiResponse({ type: PublicHomeSectionsResponseDto, status: 200 }),
  );
}

export function ApiListAdminHomeSections(): MethodDecorator {
  return applyDecorators(
    adminProblems(),
    ApiOperation({ summary: 'Admin xem mọi phân khu trang chủ, theo thứ tự' }),
    ApiResponse({ type: AdminHomeSectionsResponseDto, status: 200 }),
  );
}

export function ApiCreateHomeSection(): MethodDecorator {
  return applyDecorators(
    adminProblems(),
    ApiOperation({ summary: 'Admin tạo phân khu (đang ẩn, đứng cuối danh sách)' }),
    ApiResponse({ type: AdminHomeSectionResponseDto, status: 201, headers: LOCATION_HEADER }),
  );
}

export function ApiUpdateHomeSection(): MethodDecorator {
  return applyDecorators(
    adminProblems(),
    ApiOperation({ summary: 'Admin sửa tên, kiểu hiển thị, số lượng tối đa của phân khu' }),
    ApiResponse({ type: AdminHomeSectionResponseDto, status: 200 }),
  );
}

export function ApiDeleteHomeSection(): MethodDecorator {
  return applyDecorators(
    adminProblems(),
    ApiOperation({ summary: 'Admin xoá hẳn phân khu và danh sách sản phẩm của nó' }),
    ApiResponse({ status: 204, description: 'Đã xoá' }),
  );
}

export function ApiPublishHomeSection(): MethodDecorator {
  return applyDecorators(
    adminProblems(),
    ApiOperation({ summary: 'Admin hiển thị phân khu trên trang chủ (idempotent)' }),
    ApiResponse({ type: AdminHomeSectionResponseDto, status: 200 }),
  );
}

export function ApiUnpublishHomeSection(): MethodDecorator {
  return applyDecorators(
    adminProblems(),
    ApiOperation({ summary: 'Admin ẩn phân khu khỏi trang chủ (idempotent)' }),
    ApiResponse({ type: AdminHomeSectionResponseDto, status: 200 }),
  );
}

export function ApiReorderHomeSections(): MethodDecorator {
  return applyDecorators(
    adminProblems(),
    ApiOperation({
      summary: 'Admin đặt lại thứ tự mọi phân khu',
      description:
        '`sectionIds` phải gồm đúng mọi phân khu hiện có, mỗi phân khu một lần; thiếu hoặc thừa trả 422 HOME_SECTION_ORDER_MISMATCH.',
    }),
    ApiResponse({ type: AdminHomeSectionsResponseDto, status: 200 }),
  );
}

export function ApiSetHomeSectionProducts(): MethodDecorator {
  return applyDecorators(
    adminProblems(),
    ApiOperation({
      summary: 'Admin đặt danh sách sản phẩm tuyển tay của phân khu Carousel',
      description:
        'Thay toàn bộ danh sách, theo thứ tự gửi lên. Mọi sản phẩm phải đang công khai trên sàn; ' +
        'phân khu không phải CAROUSEL trả 422 HOME_SECTION_PRODUCTS_INVALID.',
    }),
    ApiResponse({ type: AdminHomeSectionResponseDto, status: 200 }),
  );
}
