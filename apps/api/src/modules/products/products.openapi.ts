import { HttpStatus, applyDecorators } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';

import { ApiProblemResponses } from '@/common/decorators/api-problem.decorator.js';

import {
  AdminProductDetailResponseDto,
  AdminProductSummaryPageResponseDto,
  ProductCardPageResponseDto,
  ProductDetailResponseDto,
  ProductReviewsResponseDto,
} from './products.response.js';

export function ApiPublicProducts(): MethodDecorator & ClassDecorator {
  return applyDecorators(ApiTags('Products (Storefront)'));
}

export function ApiAdminProducts(): MethodDecorator & ClassDecorator {
  return applyDecorators(ApiTags('Admin Products'), ApiBearerAuth('access-token'));
}

export function ApiGetPublicProducts(): MethodDecorator {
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
      summary: 'Lấy danh sách sản phẩm OCOP công khai trên Storefront',
      description:
        'Hỗ trợ lọc OCOP 5 sao tiêu biểu, danh mục, địa danh, khoảng giá biến thể mặc định và sắp xếp.',
    }),
    ApiResponse({
      type: ProductCardPageResponseDto,
      status: 200,
      description: 'Danh sách sản phẩm công khai kèm phân trang',
    }),
  );
}

export function ApiGetPublicProductBySlug(): MethodDecorator {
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
    ApiOperation({ summary: 'Xem chi tiết sản phẩm công khai theo Slug' }),
    ApiResponse({
      type: ProductDetailResponseDto,
      status: 200,
      description: 'Chi tiết sản phẩm kèm danh sách biến thể và chứng nhận',
    }),
  );
}

export function ApiGetVendorPublicProducts(): MethodDecorator {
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
    ApiOperation({ summary: 'Lấy danh sách sản phẩm công khai của một Hợp tác xã' }),
    ApiResponse({
      type: ProductCardPageResponseDto,
      status: 200,
      description: 'Danh sách sản phẩm của HTX',
    }),
  );
}

export function ApiGetAdminProducts(): MethodDecorator {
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
    ApiOperation({ summary: 'Admin tra cứu danh sách toàn bộ sản phẩm' }),
    ApiResponse({
      type: AdminProductSummaryPageResponseDto,
      status: 200,
      description: 'Danh sách sản phẩm quản trị',
    }),
  );
}

export function ApiGetAdminProductById(): MethodDecorator {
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
    ApiOperation({ summary: 'Admin lấy chi tiết quản trị sản phẩm theo ID' }),
    ApiResponse({
      type: AdminProductDetailResponseDto,
      status: 200,
      description: 'Chi tiết quản trị sản phẩm',
    }),
  );
}

export function ApiCreateProduct(): MethodDecorator {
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
    ApiOperation({ summary: 'Admin tạo bản thảo sản phẩm mới (DRAFT) cho một HTX' }),
    ApiResponse({
      type: AdminProductDetailResponseDto,
      status: 201,
      headers: {
        Location: { description: 'Resource representation URL', schema: { type: 'string' } },
      },
      description: 'Tạo sản phẩm thành công',
    }),
  );
}

export function ApiUpdateProduct(): MethodDecorator {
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
    ApiOperation({ summary: 'Admin cập nhật thông tin sản phẩm' }),
    ApiResponse({
      type: AdminProductDetailResponseDto,
      status: 200,
      description: 'Cập nhật thành công',
    }),
  );
}

export function ApiArchiveProduct(): MethodDecorator {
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
    ApiOperation({ summary: 'Admin lưu kho / xóa mềm sản phẩm (ARCHIVED)' }),
    ApiResponse({ status: 204, description: 'Lưu kho thành công' }),
  );
}

export function ApiCreateProductVariant(): MethodDecorator {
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
    ApiOperation({ summary: 'Admin thêm biến thể quy cách mới cho sản phẩm' }),
    ApiResponse({
      type: AdminProductDetailResponseDto,
      status: 201,
      headers: {
        Location: { description: 'Resource representation URL', schema: { type: 'string' } },
      },
      description: 'Thêm biến thể thành công',
    }),
  );
}

export function ApiUpdateProductVariant(): MethodDecorator {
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
    ApiOperation({ summary: 'Admin cập nhật thông tin biến thể sản phẩm' }),
    ApiResponse({
      type: AdminProductDetailResponseDto,
      status: 200,
      description: 'Cập nhật thành công',
    }),
  );
}

export function ApiArchiveProductVariant(): MethodDecorator {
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
    ApiOperation({ summary: 'Admin xóa mềm biến thể sản phẩm' }),
    ApiResponse({ status: 204, description: 'Xóa biến thể thành công' }),
  );
}

export function ApiUpdateProductImages(): MethodDecorator {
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
    ApiOperation({ summary: 'Admin cập nhật toàn bộ album ảnh của sản phẩm' }),
    ApiResponse({
      type: AdminProductDetailResponseDto,
      status: 200,
      description: 'Cập nhật ảnh thành công',
    }),
  );
}

export function ApiCreateProductCertification(): MethodDecorator {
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
    ApiOperation({ summary: 'Admin khai báo chứng nhận OCOP mới cho sản phẩm' }),
    ApiResponse({
      type: AdminProductDetailResponseDto,
      status: 201,
      headers: {
        Location: { description: 'Resource representation URL', schema: { type: 'string' } },
      },
      description: 'Khai báo chứng nhận thành công',
    }),
  );
}

export function ApiUpdateProductCertification(): MethodDecorator {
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
    ApiOperation({ summary: 'Admin cập nhật chứng nhận OCOP (khi còn ở trạng thái PENDING)' }),
    ApiResponse({ status: 204, description: 'Cập nhật thành công' }),
  );
}

export function ApiVerifyProductCertification(): MethodDecorator {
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
    ApiOperation({ summary: 'Admin duyệt thẩm định chứng nhận OCOP (VERIFIED)' }),
    ApiResponse({ status: 204, description: 'Duyệt chứng nhận thành công' }),
  );
}

export function ApiRevokeProductCertification(): MethodDecorator {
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
    ApiOperation({ summary: 'Admin thu hồi chứng nhận OCOP (REVOKED)' }),
    ApiResponse({ status: 204, description: 'Thu hồi chứng nhận thành công' }),
  );
}

export function ApiPublishProduct(): MethodDecorator {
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
    ApiOperation({ summary: 'Admin thẩm định 7 điều kiện và xuất bản sản phẩm ra Storefront' }),
    ApiResponse({
      type: AdminProductDetailResponseDto,
      status: 200,
      description: 'Xuất bản thành công',
    }),
  );
}

export function ApiUnpublishProduct(): MethodDecorator {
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
    ApiOperation({ summary: 'Admin rút sản phẩm về bản thảo (DRAFT)' }),
    ApiResponse({
      type: AdminProductDetailResponseDto,
      status: 200,
      description: 'Rút về bản thảo thành công',
    }),
  );
}

export function ApiGetProductReviews(): MethodDecorator {
  return applyDecorators(
    ApiProblemResponses(
      HttpStatus.BAD_REQUEST,
      HttpStatus.NOT_FOUND,
      HttpStatus.INTERNAL_SERVER_ERROR,
    ),
    ApiOperation({
      summary: 'Lấy danh sách đánh giá sản phẩm theo Slug',
      description:
        'Hỗ trợ lọc theo số sao (1-5), lọc có hình ảnh/video, phân trang và thống kê tóm tắt.',
    }),
    ApiResponse({
      type: ProductReviewsResponseDto,
      status: 200,
      description: 'Danh sách đánh giá kèm thống kê trung bình và phân bố sao',
    }),
  );
}
