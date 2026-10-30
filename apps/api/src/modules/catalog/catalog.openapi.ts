import { HttpStatus, applyDecorators } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';

import { ApiProblemResponses } from '@/common/decorators/api-problem.decorator.js';

import {
  AdminCategoryResponseListResponseDto,
  AdminCategoryResponseResponseDto,
  CategorySummaryListResponseDto,
  ProvinceSummaryListResponseDto,
  ProvinceMapStatsResponseDto,
  RegionSummaryListResponseDto,
  WardSummaryListResponseDto,
  BankSummaryListResponseDto,
} from './catalog.response.js';

export function ApiPublicCatalog(): MethodDecorator & ClassDecorator {
  return applyDecorators(ApiTags('Catalog (Storefront)'));
}

export function ApiAdminCatalog(): MethodDecorator & ClassDecorator {
  return applyDecorators(ApiTags('Admin Catalog'), ApiBearerAuth('access-token'));
}

export function ApiGetPublicCategories(): MethodDecorator {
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
      summary: 'Lấy danh mục nông sản OCOP công khai trên trang chủ',
      description: 'Chỉ trả về các danh mục đang kích hoạt (active), hỗ trợ ảnh icon/thumbnail.',
    }),
    ApiResponse({
      type: CategorySummaryListResponseDto,
      status: 200,
      description: 'Danh sách danh mục công khai',
    }),
  );
}

export function ApiGetPublicRegions(): MethodDecorator {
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
      summary: 'Lấy danh sách các vùng miền địa lý Việt Nam',
      description: 'Phục vụ bản đồ đặc sản OCOP theo vùng miền.',
    }),
    ApiResponse({
      type: RegionSummaryListResponseDto,
      status: 200,
      description: 'Danh sách vùng miền',
    }),
  );
}

export function ApiGetPublicProvinces(): MethodDecorator {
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
      summary: 'Lấy danh sách tỉnh/thành phố đang được cấu hình',
      description: 'Hỗ trợ lọc theo mã vùng miền (regionCode).',
    }),
    ApiResponse({
      type: ProvinceSummaryListResponseDto,
      status: 200,
      description: 'Danh sách tỉnh thành',
    }),
  );
}

export function ApiGetPublicProvinceMapStats(): MethodDecorator {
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
      summary: 'Lấy thống kê sản phẩm OCOP, sao và HTX theo tỉnh thành phục vụ bản đồ số',
      description:
        'Tổng hợp số lượng sản phẩm OCOP (3-5 sao), số lượng HTX và tên HTX tiêu biểu của từng tỉnh thành.',
    }),
    ApiResponse({
      type: ProvinceMapStatsResponseDto,
      status: 200,
      description: 'Thống kê sản phẩm OCOP và HTX theo tỉnh thành',
    }),
  );
}

export function ApiGetPublicWards(): MethodDecorator {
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
      summary: 'Lấy danh sách phường/xã của một tỉnh/thành',
      description:
        'Bắt buộc truyền provinceCode. Hai cấp hành chính: tỉnh/thành rồi phường/xã, không có cấp quận/huyện.',
    }),
    ApiResponse({
      type: WardSummaryListResponseDto,
      status: 200,
      description: 'Danh sách phường/xã',
    }),
  );
}

export function ApiGetPublicBanks(): MethodDecorator {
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
      summary: 'Lấy danh mục ngân hàng nhận tiền',
      description: 'Phục vụ bước thiết lập tài khoản nhận tiền của hồ sơ mở gian hàng.',
    }),
    ApiResponse({
      type: BankSummaryListResponseDto,
      status: 200,
      description: 'Danh sách ngân hàng',
    }),
  );
}

export function ApiGetAdminCategories(): MethodDecorator {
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
    ApiOperation({ summary: 'Admin lấy danh sách tất cả danh mục (bao gồm cả danh mục ẩn)' }),
    ApiResponse({
      type: AdminCategoryResponseListResponseDto,
      status: 200,
      description: 'Danh sách danh mục đầy đủ',
    }),
  );
}

export function ApiCreateAdminCategory(): MethodDecorator {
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
    ApiOperation({ summary: 'Admin tạo danh mục OCOP mới' }),
    ApiResponse({
      type: AdminCategoryResponseResponseDto,
      status: 201,
      headers: {
        Location: { description: 'Resource representation URL', schema: { type: 'string' } },
      },
      description: 'Tạo thành công',
    }),
  );
}

export function ApiGetAdminCategoryById(): MethodDecorator {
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
    ApiOperation({ summary: 'Admin lấy chi tiết một danh mục' }),
    ApiResponse({
      type: AdminCategoryResponseResponseDto,
      status: 200,
      description: 'Chi tiết danh mục',
    }),
  );
}

export function ApiUpdateAdminCategory(): MethodDecorator {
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
    ApiOperation({ summary: 'Admin cập nhật thông tin danh mục' }),
    ApiResponse({
      type: AdminCategoryResponseResponseDto,
      status: 200,
      description: 'Cập nhật thành công',
    }),
  );
}

export function ApiDeleteAdminCategory(): MethodDecorator {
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
    ApiOperation({ summary: 'Admin xóa mềm danh mục (Archive)' }),
    ApiResponse({ status: 204, description: 'Xóa thành công' }),
  );
}
