import { HttpStatus, applyDecorators } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';

import { ApiProblemResponses } from '@/common/decorators/api-problem.decorator.js';

import {
  AdminVendorDetailPageResponseDto,
  AdminVendorDetailResponseDto,
  VendorCardPageResponseDto,
  VendorCardResponseDto,
  VendorCategoriesResponseDto,
  VendorCollectionDetailResponseDto,
  VendorCollectionsPageResponseDto,
  VendorStoryResponseDto,
  VendorVouchersResponseDto,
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

export function ApiGetVendorVouchers(): MethodDecorator {
  return applyDecorators(
    ApiProblemResponses(
      HttpStatus.BAD_REQUEST,
      HttpStatus.NOT_FOUND,
      HttpStatus.INTERNAL_SERVER_ERROR,
    ),
    ApiOperation({ summary: 'Lấy danh sách mã ưu đãi độc quyền (Vouchers) của gian hàng' }),
    ApiResponse({
      type: VendorVouchersResponseDto,
      status: 200,
      description: 'Danh sách vouchers còn hiệu lực',
    }),
  );
}

export function ApiGetVendorCollections(): MethodDecorator {
  return applyDecorators(
    ApiProblemResponses(
      HttpStatus.BAD_REQUEST,
      HttpStatus.NOT_FOUND,
      HttpStatus.INTERNAL_SERVER_ERROR,
    ),
    ApiOperation({ summary: 'Lấy danh sách bộ sưu tập của gian hàng' }),
    ApiResponse({
      type: VendorCollectionsPageResponseDto,
      status: 200,
      description: 'Danh sách bộ sưu tập phân trang',
    }),
  );
}

export function ApiGetVendorCollectionDetail(): MethodDecorator {
  return applyDecorators(
    ApiProblemResponses(
      HttpStatus.BAD_REQUEST,
      HttpStatus.NOT_FOUND,
      HttpStatus.INTERNAL_SERVER_ERROR,
    ),
    ApiOperation({ summary: 'Xem chi tiết bộ sưu tập, danh sách sản phẩm và các bộ sưu tập khác' }),
    ApiResponse({
      type: VendorCollectionDetailResponseDto,
      status: 200,
      description: 'Chi tiết bộ sưu tập',
    }),
  );
}

export function ApiGetVendorStory(): MethodDecorator {
  return applyDecorators(
    ApiProblemResponses(
      HttpStatus.BAD_REQUEST,
      HttpStatus.NOT_FOUND,
      HttpStatus.INTERNAL_SERVER_ERROR,
    ),
    ApiOperation({ summary: 'Lấy câu chuyện nhà vườn và các chỉ số văn hóa của gian hàng' }),
    ApiResponse({
      type: VendorStoryResponseDto,
      status: 200,
      description: 'Câu chuyện nhà vườn của HTX',
    }),
  );
}

export function ApiGetVendorCategories(): MethodDecorator {
  return applyDecorators(
    ApiProblemResponses(
      HttpStatus.BAD_REQUEST,
      HttpStatus.NOT_FOUND,
      HttpStatus.INTERNAL_SERVER_ERROR,
    ),
    ApiOperation({
      summary: 'Lấy danh mục có sản phẩm thuộc HTX / Vendor',
      description: 'Chỉ trả về các danh mục mà HTX đang có sản phẩm đang kinh doanh (PUBLISHED).',
    }),
    ApiResponse({
      type: VendorCategoriesResponseDto,
      status: 200,
      description: 'Danh sách danh mục có sản phẩm thuộc HTX',
    }),
  );
}
