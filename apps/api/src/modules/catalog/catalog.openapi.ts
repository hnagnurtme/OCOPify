import { applyDecorators } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';

export function ApiPublicCatalog(): MethodDecorator & ClassDecorator {
  return applyDecorators(ApiTags('Catalog (Storefront)'));
}

export function ApiAdminCatalog(): MethodDecorator & ClassDecorator {
  return applyDecorators(ApiTags('Admin Catalog'), ApiBearerAuth());
}

export function ApiGetPublicCategories(): MethodDecorator {
  return applyDecorators(
    ApiOperation({
      summary: 'Lấy danh mục nông sản OCOP công khai trên trang chủ',
      description: 'Chỉ trả về các danh mục đang kích hoạt (active), hỗ trợ ảnh icon/thumbnail.',
    }),
    ApiResponse({ status: 200, description: 'Danh sách danh mục công khai' }),
  );
}

export function ApiGetPublicRegions(): MethodDecorator {
  return applyDecorators(
    ApiOperation({
      summary: 'Lấy danh sách các vùng miền địa lý Việt Nam',
      description: 'Phục vụ bản đồ đặc sản OCOP theo vùng miền.',
    }),
    ApiResponse({ status: 200, description: 'Danh sách vùng miền' }),
  );
}

export function ApiGetPublicProvinces(): MethodDecorator {
  return applyDecorators(
    ApiOperation({
      summary: 'Lấy danh sách 63 tỉnh/thành phố',
      description: 'Hỗ trợ lọc theo mã vùng miền (regionCode).',
    }),
    ApiResponse({ status: 200, description: 'Danh sách tỉnh thành' }),
  );
}

export function ApiGetAdminCategories(): MethodDecorator {
  return applyDecorators(
    ApiOperation({ summary: 'Admin lấy danh sách tất cả danh mục (bao gồm cả danh mục ẩn)' }),
    ApiResponse({ status: 200, description: 'Danh sách danh mục đầy đủ' }),
  );
}

export function ApiCreateAdminCategory(): MethodDecorator {
  return applyDecorators(
    ApiOperation({ summary: 'Admin tạo danh mục OCOP mới' }),
    ApiResponse({ status: 201, description: 'Tạo thành công' }),
    ApiResponse({ status: 409, description: 'Trùng slug' }),
  );
}

export function ApiGetAdminCategoryById(): MethodDecorator {
  return applyDecorators(
    ApiOperation({ summary: 'Admin lấy chi tiết một danh mục' }),
    ApiResponse({ status: 200, description: 'Chi tiết danh mục' }),
    ApiResponse({ status: 404, description: 'Không tìm thấy danh mục' }),
  );
}

export function ApiUpdateAdminCategory(): MethodDecorator {
  return applyDecorators(
    ApiOperation({ summary: 'Admin cập nhật thông tin danh mục' }),
    ApiResponse({ status: 200, description: 'Cập nhật thành công' }),
    ApiResponse({ status: 404, description: 'Không tìm thấy danh mục' }),
    ApiResponse({ status: 409, description: 'Trùng slug' }),
    ApiResponse({ status: 422, description: 'Vòng lặp quan hệ phụ thuộc cha-con' }),
  );
}

export function ApiDeleteAdminCategory(): MethodDecorator {
  return applyDecorators(
    ApiOperation({ summary: 'Admin xóa mềm danh mục (Archive)' }),
    ApiResponse({ status: 204, description: 'Xóa thành công' }),
    ApiResponse({ status: 404, description: 'Không tìm thấy danh mục' }),
    ApiResponse({ status: 409, description: 'Danh mục đang chứa danh mục con' }),
  );
}
