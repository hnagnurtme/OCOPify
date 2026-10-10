import { HttpStatus, applyDecorators } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';

import { ApiProblemResponses } from '@/common/decorators/api-problem.decorator.js';

import {
  AdminVendorDetailPageResponseDto,
  AdminVendorDetailResponseDto,
  VendorCardPageResponseDto,
  VendorCardResponseDto,
} from './vendors.response.js';

export function ApiPublicVendors(): MethodDecorator & ClassDecorator {
  return applyDecorators(ApiTags('Vendors (Storefront)'));
}

export function ApiAdminVendors(): MethodDecorator & ClassDecorator {
  return applyDecorators(ApiTags('Admin Vendors'), ApiBearerAuth('access-token'));
}

export function ApiGetPublicVendors(): MethodDecorator {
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
      summary: 'Lấy danh sách HTX tiêu biểu hoặc danh sách HTX công khai trên trang chủ',
      description: 'Chỉ trả về các HTX có trạng thái READY_FOR_SALE và isActive=true.',
    }),
    ApiResponse({
      type: VendorCardPageResponseDto,
      status: 200,
      description: 'Danh sách HTX công khai',
    }),
  );
}

export function ApiGetPublicVendorBySlug(): MethodDecorator {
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
    ApiOperation({ summary: 'Xem chi tiết hồ sơ gian hàng HTX theo đường dẫn slug' }),
    ApiResponse({
      type: VendorCardResponseDto,
      status: 200,
      description: 'Thông tin hồ sơ gian hàng',
    }),
  );
}

export function ApiGetAdminVendors(): MethodDecorator {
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
    ApiOperation({ summary: 'Admin tra cứu danh sách toàn bộ gian hàng HTX' }),
    ApiResponse({
      type: AdminVendorDetailPageResponseDto,
      status: 200,
      description: 'Danh sách quản trị HTX',
    }),
  );
}

export function ApiGetAdminVendorById(): MethodDecorator {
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
    ApiOperation({ summary: 'Admin lấy chi tiết một HTX theo ID' }),
    ApiResponse({
      type: AdminVendorDetailResponseDto,
      status: 200,
      description: 'Chi tiết quản trị HTX',
    }),
  );
}

export function ApiUpdateVendorProfile(): MethodDecorator {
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
    ApiOperation({ summary: 'Admin cập nhật thông tin hiển thị (logo, cover, mô tả) của HTX' }),
    ApiResponse({
      type: AdminVendorDetailResponseDto,
      status: 200,
      description: 'Cập nhật thành công',
    }),
  );
}

export function ApiUpdateVendorOperation(): MethodDecorator {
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
    ApiOperation({ summary: 'Admin cập nhật trạng thái vận hành của HTX' }),
    ApiResponse({
      type: AdminVendorDetailResponseDto,
      status: 200,
      description: 'Cập nhật thành công',
    }),
  );
}

export function ApiUpdateVendorFeatured(): MethodDecorator {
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
    ApiOperation({ summary: 'Admin thiết lập HTX tiêu biểu trên trang chủ' }),
    ApiResponse({
      type: AdminVendorDetailResponseDto,
      status: 200,
      description: 'Cập nhật thành công',
    }),
  );
}
