import { applyDecorators } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';

export function ApiPublicProducts(): MethodDecorator & ClassDecorator {
  return applyDecorators(ApiTags('Products (Storefront)'));
}

export function ApiAdminProducts(): MethodDecorator & ClassDecorator {
  return applyDecorators(ApiTags('Admin Products'), ApiBearerAuth());
}

export function ApiGetPublicProducts(): MethodDecorator {
  return applyDecorators(
    ApiOperation({
      summary: 'Lấy danh sách sản phẩm OCOP công khai trên Storefront',
      description:
        'Hỗ trợ lọc OCOP 5 sao tiêu biểu, danh mục, địa danh, khoảng giá biến thể mặc định và sắp xếp.',
    }),
    ApiResponse({ status: 200, description: 'Danh sách sản phẩm công khai kèm phân trang' }),
  );
}

export function ApiGetPublicProductBySlug(): MethodDecorator {
  return applyDecorators(
    ApiOperation({ summary: 'Xem chi tiết sản phẩm công khai theo Slug' }),
    ApiResponse({
      status: 200,
      description: 'Chi tiết sản phẩm kèm danh sách biến thể và chứng nhận',
    }),
    ApiResponse({ status: 404, description: 'Không tìm thấy sản phẩm' }),
  );
}

export function ApiGetVendorPublicProducts(): MethodDecorator {
  return applyDecorators(
    ApiOperation({ summary: 'Lấy danh sách sản phẩm công khai của một Hợp tác xã' }),
    ApiResponse({ status: 200, description: 'Danh sách sản phẩm của HTX' }),
  );
}

export function ApiGetAdminProducts(): MethodDecorator {
  return applyDecorators(
    ApiOperation({ summary: 'Admin tra cứu danh sách toàn bộ sản phẩm' }),
    ApiResponse({ status: 200, description: 'Danh sách sản phẩm quản trị' }),
  );
}

export function ApiGetAdminProductById(): MethodDecorator {
  return applyDecorators(
    ApiOperation({ summary: 'Admin lấy chi tiết quản trị sản phẩm theo ID' }),
    ApiResponse({ status: 200, description: 'Chi tiết quản trị sản phẩm' }),
    ApiResponse({ status: 404, description: 'Không tìm thấy sản phẩm' }),
  );
}

export function ApiCreateProduct(): MethodDecorator {
  return applyDecorators(
    ApiOperation({ summary: 'Admin tạo bản thảo sản phẩm mới (DRAFT) cho một HTX' }),
    ApiResponse({ status: 201, description: 'Tạo sản phẩm thành công' }),
    ApiResponse({ status: 409, description: 'Đường dẫn slug đã tồn tại' }),
  );
}

export function ApiUpdateProduct(): MethodDecorator {
  return applyDecorators(
    ApiOperation({ summary: 'Admin cập nhật thông tin sản phẩm' }),
    ApiResponse({ status: 200, description: 'Cập nhật thành công' }),
    ApiResponse({ status: 404, description: 'Không tìm thấy sản phẩm' }),
  );
}

export function ApiArchiveProduct(): MethodDecorator {
  return applyDecorators(
    ApiOperation({ summary: 'Admin lưu kho / xóa mềm sản phẩm (ARCHIVED)' }),
    ApiResponse({ status: 204, description: 'Lưu kho thành công' }),
  );
}

export function ApiCreateProductVariant(): MethodDecorator {
  return applyDecorators(
    ApiOperation({ summary: 'Admin thêm biến thể quy cách mới cho sản phẩm' }),
    ApiResponse({ status: 201, description: 'Thêm biến thể thành công' }),
  );
}

export function ApiUpdateProductVariant(): MethodDecorator {
  return applyDecorators(
    ApiOperation({ summary: 'Admin cập nhật thông tin biến thể sản phẩm' }),
    ApiResponse({ status: 200, description: 'Cập nhật thành công' }),
  );
}

export function ApiArchiveProductVariant(): MethodDecorator {
  return applyDecorators(
    ApiOperation({ summary: 'Admin xóa mềm biến thể sản phẩm' }),
    ApiResponse({ status: 204, description: 'Xóa biến thể thành công' }),
  );
}

export function ApiUpdateProductImages(): MethodDecorator {
  return applyDecorators(
    ApiOperation({ summary: 'Admin cập nhật toàn bộ album ảnh của sản phẩm' }),
    ApiResponse({ status: 200, description: 'Cập nhật ảnh thành công' }),
  );
}

export function ApiCreateProductCertification(): MethodDecorator {
  return applyDecorators(
    ApiOperation({ summary: 'Admin khai báo chứng nhận OCOP mới cho sản phẩm' }),
    ApiResponse({ status: 201, description: 'Khai báo chứng nhận thành công' }),
  );
}

export function ApiUpdateProductCertification(): MethodDecorator {
  return applyDecorators(
    ApiOperation({ summary: 'Admin cập nhật chứng nhận OCOP (khi còn ở trạng thái PENDING)' }),
    ApiResponse({ status: 204, description: 'Cập nhật thành công' }),
    ApiResponse({ status: 422, description: 'Không thể sửa chứng nhận đã duyệt' }),
  );
}

export function ApiVerifyProductCertification(): MethodDecorator {
  return applyDecorators(
    ApiOperation({ summary: 'Admin duyệt thẩm định chứng nhận OCOP (VERIFIED)' }),
    ApiResponse({ status: 204, description: 'Duyệt chứng nhận thành công' }),
  );
}

export function ApiRevokeProductCertification(): MethodDecorator {
  return applyDecorators(
    ApiOperation({ summary: 'Admin thu hồi chứng nhận OCOP (REVOKED)' }),
    ApiResponse({ status: 204, description: 'Thu hồi chứng nhận thành công' }),
  );
}

export function ApiPublishProduct(): MethodDecorator {
  return applyDecorators(
    ApiOperation({ summary: 'Admin thẩm định 7 điều kiện và xuất bản sản phẩm ra Storefront' }),
    ApiResponse({ status: 200, description: 'Xuất bản thành công' }),
    ApiResponse({ status: 422, description: 'Sản phẩm chưa đủ điều kiện xuất bản' }),
  );
}

export function ApiUnpublishProduct(): MethodDecorator {
  return applyDecorators(
    ApiOperation({ summary: 'Admin rút sản phẩm về bản thảo (DRAFT)' }),
    ApiResponse({ status: 200, description: 'Rút về bản thảo thành công' }),
  );
}
