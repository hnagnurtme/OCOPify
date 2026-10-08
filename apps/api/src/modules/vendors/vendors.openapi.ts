import { applyDecorators } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';

export function ApiPublicVendors(): MethodDecorator & ClassDecorator {
  return applyDecorators(ApiTags('Vendors (Storefront)'));
}

export function ApiAdminVendors(): MethodDecorator & ClassDecorator {
  return applyDecorators(ApiTags('Admin Vendors'), ApiBearerAuth());
}

export function ApiGetPublicVendors(): MethodDecorator {
  return applyDecorators(
    ApiOperation({
      summary: 'Lấy danh sách HTX tiêu biểu hoặc danh sách HTX công khai trên trang chủ',
      description: 'Chỉ trả về các HTX có trạng thái READY_FOR_SALE và isActive=true.',
    }),
    ApiResponse({ status: 200, description: 'Danh sách HTX công khai' }),
  );
}

export function ApiGetPublicVendorBySlug(): MethodDecorator {
  return applyDecorators(
    ApiOperation({ summary: 'Xem chi tiết hồ sơ gian hàng HTX theo đường dẫn slug' }),
    ApiResponse({ status: 200, description: 'Thông tin hồ sơ gian hàng' }),
    ApiResponse({ status: 404, description: 'Không tìm thấy HTX' }),
  );
}

export function ApiGetAdminVendors(): MethodDecorator {
  return applyDecorators(
    ApiOperation({ summary: 'Admin tra cứu danh sách toàn bộ gian hàng HTX' }),
    ApiResponse({ status: 200, description: 'Danh sách quản trị HTX' }),
  );
}

export function ApiGetAdminVendorById(): MethodDecorator {
  return applyDecorators(
    ApiOperation({ summary: 'Admin lấy chi tiết một HTX theo ID' }),
    ApiResponse({ status: 200, description: 'Chi tiết quản trị HTX' }),
    ApiResponse({ status: 404, description: 'Không tìm thấy HTX' }),
  );
}

export function ApiUpdateVendorProfile(): MethodDecorator {
  return applyDecorators(
    ApiOperation({ summary: 'Admin cập nhật thông tin hiển thị (logo, cover, mô tả) của HTX' }),
    ApiResponse({ status: 200, description: 'Cập nhật thành công' }),
    ApiResponse({ status: 404, description: 'Không tìm thấy HTX' }),
  );
}

export function ApiUpdateVendorOperation(): MethodDecorator {
  return applyDecorators(
    ApiOperation({ summary: 'Admin cập nhật trạng thái vận hành của HTX' }),
    ApiResponse({ status: 200, description: 'Cập nhật thành công' }),
    ApiResponse({ status: 404, description: 'Không tìm thấy HTX' }),
  );
}

export function ApiUpdateVendorFeatured(): MethodDecorator {
  return applyDecorators(
    ApiOperation({ summary: 'Admin thiết lập HTX tiêu biểu trên trang chủ' }),
    ApiResponse({ status: 200, description: 'Cập nhật thành công' }),
    ApiResponse({ status: 404, description: 'Không tìm thấy HTX' }),
  );
}
