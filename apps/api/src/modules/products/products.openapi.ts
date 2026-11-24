import { HttpStatus, applyDecorators } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';

import { ApiProblemResponses } from '@/common/decorators/api-problem.decorator.js';

import {
  AdminProductDetailResponseDto,
  AdminProductImageReviewPageResponseDto,
  AdminProductSummaryPageResponseDto,
  ProductCardPageResponseDto,
  ProductDetailResponseDto,
  ProductFacetsResponseDto,
  ProductReviewsResponseDto,
  VendorProductCertificationPageResponseDto,
  VendorProductCertificationResponseDto,
  VendorProductSummaryPageResponseDto,
  VendorProductVariantResponseDto,
} from './products.response.js';

/**
 * Every vendor endpoint answers with the same set of problem statuses, so the
 * list is stated once: 403 when the session carries no shop, 404 when the row
 * belongs to another shop (rule 06 §C5), 409 for a status or a locked field.
 */
const VENDOR_PROBLEM_STATUSES = [
  HttpStatus.BAD_REQUEST,
  HttpStatus.UNAUTHORIZED,
  HttpStatus.FORBIDDEN,
  HttpStatus.NOT_FOUND,
  HttpStatus.CONFLICT,
  HttpStatus.UNPROCESSABLE_ENTITY,
  HttpStatus.TOO_MANY_REQUESTS,
  HttpStatus.INTERNAL_SERVER_ERROR,
];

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

export function ApiGetPublicProductFacets(): MethodDecorator {
  return applyDecorators(
    ApiProblemResponses(
      HttpStatus.BAD_REQUEST,
      HttpStatus.UNPROCESSABLE_ENTITY,
      HttpStatus.TOO_MANY_REQUESTS,
      HttpStatus.INTERNAL_SERVER_ERROR,
    ),
    ApiOperation({
      summary: 'Đếm sản phẩm công khai theo hạng sao OCOP và theo tỉnh cho bộ lọc Storefront',
      description:
        'Nhận cùng bộ lọc với GET /products (bỏ qua phân trang và sắp xếp). Mỗi nhóm được đếm với mọi bộ lọc khác, trừ bộ lọc của chính nhóm đó.',
    }),
    ApiResponse({
      type: ProductFacetsResponseDto,
      status: 200,
      description: 'Số sản phẩm theo hạng sao và theo mã tỉnh',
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

export function ApiRejectProduct(): MethodDecorator {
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
      summary: 'Admin từ chối sản phẩm đang chờ duyệt (PENDING_REVIEW → DRAFT)',
      description:
        'Lưu mã lý do (ít nhất một trong sáu) và ghi chú tuỳ chọn để gian hàng đọc, ghi audit ' +
        '`PRODUCT_REJECTED` và gửi một thông báo trong ứng dụng cho thành viên OWNER/ADMIN của ' +
        'gian hàng. 409 khi sản phẩm không ở trạng thái PENDING_REVIEW. Gian hàng gửi duyệt lại ' +
        'thì lý do bị xoá (Q37).',
    }),
    ApiResponse({
      type: AdminProductDetailResponseDto,
      status: 200,
      description: 'Đã từ chối, sản phẩm về bản nháp',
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

export function ApiVendorProducts(): MethodDecorator & ClassDecorator {
  return applyDecorators(ApiTags('Vendor Products'), ApiBearerAuth('access-token'));
}

export function ApiGetVendorProducts(): MethodDecorator {
  return applyDecorators(
    ApiProblemResponses(...VENDOR_PROBLEM_STATUSES),
    ApiOperation({
      summary: 'Gian hàng tra cứu danh sách sản phẩm của chính mình',
      description:
        'Gồm cả bản thảo và sản phẩm chờ duyệt. `meta.stats` đếm trên toàn bộ gian hàng, ' +
        'không theo trang hiện tại: SKU đang bán, sắp hết hàng và tạm hết hàng.',
    }),
    ApiResponse({
      type: VendorProductSummaryPageResponseDto,
      status: 200,
      description: 'Danh sách sản phẩm của gian hàng kèm phân trang và ba thẻ số',
    }),
  );
}

export function ApiGetVendorProductById(): MethodDecorator {
  return applyDecorators(
    ApiProblemResponses(...VENDOR_PROBLEM_STATUSES),
    ApiOperation({ summary: 'Gian hàng xem chi tiết một sản phẩm của chính mình' }),
    ApiResponse({
      type: AdminProductDetailResponseDto,
      status: 200,
      description: 'Chi tiết sản phẩm kèm biến thể, ảnh và chứng nhận',
    }),
  );
}

export function ApiCreateVendorProduct(): MethodDecorator {
  return applyDecorators(
    ApiProblemResponses(...VENDOR_PROBLEM_STATUSES),
    ApiOperation({
      summary: 'Gian hàng tạo bản thảo sản phẩm mới (DRAFT)',
      description: 'Gian hàng lấy từ phiên làm việc; body không nhận `vendorId`.',
    }),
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

export function ApiUpdateVendorProduct(): MethodDecorator {
  return applyDecorators(
    ApiProblemResponses(...VENDOR_PROBLEM_STATUSES),
    ApiOperation({
      summary: 'Gian hàng cập nhật thông tin sản phẩm của chính mình',
      description:
        'Khi sản phẩm đang `PUBLISHED`, chỉ `summary` và `description` sửa được; ' +
        '`name`, `slug`, `categoryId` và `originProvinceId` trả 409.',
    }),
    ApiResponse({
      type: AdminProductDetailResponseDto,
      status: 200,
      description: 'Cập nhật thành công',
    }),
  );
}

export function ApiCreateVendorProductVariant(): MethodDecorator {
  return applyDecorators(
    ApiProblemResponses(...VENDOR_PROBLEM_STATUSES),
    ApiOperation({ summary: 'Gian hàng thêm biến thể cho sản phẩm của chính mình' }),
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

export function ApiUpdateVendorProductVariant(): MethodDecorator {
  return applyDecorators(
    ApiProblemResponses(...VENDOR_PROBLEM_STATUSES),
    ApiOperation({
      summary: 'Gian hàng cập nhật biến thể của chính mình',
      description:
        'Khi sản phẩm đang `PUBLISHED`, quy cách đóng gói, `sku`, `name` và `isDefault` ' +
        'bị khóa; giá, tồn kho và cờ đang bán vẫn sửa được.',
    }),
    ApiResponse({
      type: AdminProductDetailResponseDto,
      status: 200,
      description: 'Cập nhật biến thể thành công',
    }),
  );
}

export function ApiUpdateVendorVariantStock(): MethodDecorator {
  return applyDecorators(
    ApiProblemResponses(...VENDOR_PROBLEM_STATUSES),
    ApiOperation({
      summary: 'Gian hàng cập nhật tồn kho của một biến thể',
      description:
        'Đường nóng của bảng sửa tồn kho tại chỗ: mỗi biến thể một request ' +
        '(DR-0012 Q14). Trả về đúng biến thể vừa sửa.',
    }),
    ApiResponse({
      type: VendorProductVariantResponseDto,
      status: 200,
      description: 'Cập nhật tồn kho thành công',
    }),
  );
}

export function ApiArchiveVendorProductVariant(): MethodDecorator {
  return applyDecorators(
    ApiProblemResponses(...VENDOR_PROBLEM_STATUSES),
    ApiOperation({ summary: 'Gian hàng xóa mềm một biến thể của chính mình' }),
    ApiResponse({ status: 204, description: 'Xóa biến thể thành công' }),
  );
}

export function ApiSubmitVendorProduct(): MethodDecorator {
  return applyDecorators(
    ApiProblemResponses(...VENDOR_PROBLEM_STATUSES),
    ApiOperation({
      summary: 'Gian hàng gửi sản phẩm đi duyệt (DRAFT → PENDING_REVIEW)',
      description:
        'Chỉ sản phẩm ở trạng thái `DRAFT` gửi duyệt được. Việc xuất bản thuộc ' +
        'quản trị sàn (DR-0012 Q7).',
    }),
    ApiResponse({
      type: AdminProductDetailResponseDto,
      status: 200,
      description: 'Đã gửi duyệt',
    }),
  );
}

export function ApiWithdrawVendorProduct(): MethodDecorator {
  return applyDecorators(
    ApiProblemResponses(...VENDOR_PROBLEM_STATUSES),
    ApiOperation({
      summary: 'Gian hàng tạm ẩn sản phẩm đang bán (PUBLISHED → DRAFT)',
      description:
        'Rút sản phẩm khỏi gian hàng và xoá ngày xuất bản. Biến thể và tồn kho giữ nguyên. ' +
        'Chỉ sản phẩm đang `PUBLISHED` tạm ẩn được; xuất bản lại vẫn là việc của quản trị sàn ' +
        '(DR-0012 Q7, Q9).',
    }),
    ApiResponse({
      type: AdminProductDetailResponseDto,
      status: 200,
      description: 'Đã tạm ẩn sản phẩm',
    }),
  );
}

export function ApiRenewVendorProductCertification(): MethodDecorator {
  return applyDecorators(
    ApiProblemResponses(...VENDOR_PROBLEM_STATUSES),
    ApiOperation({
      summary: 'Gian hàng nộp hồ sơ gia hạn một chứng nhận OCOP',
      description:
        'Tạo bản gia hạn ở trạng thái PENDING trỏ về chứng nhận cũ. Bản cũ vẫn là bản hiện hành đến khi sàn duyệt bản mới.',
    }),
    ApiResponse({
      type: VendorProductCertificationResponseDto,
      status: 201,
      description: 'Hồ sơ gia hạn vừa tạo',
    }),
  );
}

export function ApiResubmitVendorProductCertificationRenewal(): MethodDecorator {
  return applyDecorators(
    ApiProblemResponses(...VENDOR_PROBLEM_STATUSES),
    ApiOperation({
      summary: 'Gian hàng bổ sung hồ sơ gia hạn sàn đã trả về',
      description:
        'Chỉ áp dụng cho bản gia hạn đang ở trạng thái NEED_INFO; sau khi bổ sung, hồ sơ về PENDING.',
    }),
    ApiResponse({
      type: VendorProductCertificationResponseDto,
      status: 200,
      description: 'Hồ sơ gia hạn sau khi bổ sung',
    }),
  );
}

export function ApiGetVendorProductCertifications(): MethodDecorator {
  return applyDecorators(
    ApiProblemResponses(...VENDOR_PROBLEM_STATUSES),
    ApiOperation({
      summary: 'Gian hàng tra cứu chứng nhận OCOP của chính mình',
      description: 'Nuôi dải cảnh báo chứng nhận sắp hết hạn ở đầu trang sản phẩm.',
    }),
    ApiResponse({
      type: VendorProductCertificationPageResponseDto,
      status: 200,
      description: 'Danh sách chứng nhận OCOP của gian hàng',
    }),
  );
}

export function ApiAttachVendorProductImage(): MethodDecorator {
  return applyDecorators(
    ApiProblemResponses(...VENDOR_PROBLEM_STATUSES),
    ApiOperation({
      summary: 'Gian hàng gắn một ảnh đã tải lên vào sản phẩm của mình',
      description:
        'Ảnh phải là asset của chính gian hàng, đã xác nhận upload (có kích thước) và đang chờ duyệt (PENDING, PUBLIC). ' +
        'Ảnh vào cuối album và chờ sàn duyệt; 422 khi asset không hợp lệ, 409 khi ảnh đã gắn hoặc album đủ 30 ảnh.',
    }),
    ApiResponse({
      type: AdminProductDetailResponseDto,
      status: 201,
      description: 'Chi tiết sản phẩm sau khi gắn ảnh',
    }),
  );
}

export function ApiRemoveVendorProductImage(): MethodDecorator {
  return applyDecorators(
    ApiProblemResponses(...VENDOR_PROBLEM_STATUSES),
    ApiOperation({
      summary: 'Gian hàng gỡ một ảnh khỏi sản phẩm của mình',
      description:
        'Gỡ được cả ảnh bị từ chối. 409 khi đó là ảnh đã duyệt cuối cùng của sản phẩm đang bán.',
    }),
    ApiResponse({
      type: AdminProductDetailResponseDto,
      status: 200,
      description: 'Chi tiết sản phẩm sau khi gỡ ảnh',
    }),
  );
}

export function ApiReorderVendorProductImages(): MethodDecorator {
  return applyDecorators(
    ApiProblemResponses(...VENDOR_PROBLEM_STATUSES),
    ApiOperation({
      summary: 'Gian hàng sắp xếp lại album ảnh sản phẩm',
      description:
        'Gửi đủ id mọi ảnh hiện có theo thứ tự mới; ảnh đầu tiên là ảnh bìa. 409 khi danh sách thiếu, thừa hoặc trùng.',
    }),
    ApiResponse({
      type: AdminProductDetailResponseDto,
      status: 200,
      description: 'Chi tiết sản phẩm sau khi sắp xếp',
    }),
  );
}

export function ApiDeclareVendorProductCertification(): MethodDecorator {
  return applyDecorators(
    ApiProblemResponses(...VENDOR_PROBLEM_STATUSES),
    ApiOperation({
      summary: 'Gian hàng khai một chứng nhận OCOP mới cho sản phẩm',
      description:
        'Tạo chứng nhận PENDING chờ sàn xác minh. 409 khi sản phẩm đã có chứng nhận hiện hành ' +
        '(dùng endpoint gia hạn) hoặc đã có một khai mới đang chờ xử lý.',
    }),
    ApiResponse({
      type: VendorProductCertificationResponseDto,
      status: 201,
      description: 'Chứng nhận vừa khai',
    }),
  );
}

export function ApiListAdminProductImages(): MethodDecorator {
  return applyDecorators(
    ApiProblemResponses(
      HttpStatus.BAD_REQUEST,
      HttpStatus.UNAUTHORIZED,
      HttpStatus.FORBIDDEN,
      HttpStatus.TOO_MANY_REQUESTS,
      HttpStatus.INTERNAL_SERVER_ERROR,
    ),
    ApiOperation({
      summary: 'Sàn xem hàng chờ duyệt ảnh sản phẩm',
      description:
        'Mặc định trả ảnh PENDING, mới nhất trước, kèm tên sản phẩm và gian hàng. Lọc `status` để xem ảnh đã duyệt hoặc bị từ chối.',
    }),
    ApiResponse({
      type: AdminProductImageReviewPageResponseDto,
      status: 200,
      description: 'Danh sách ảnh theo trạng thái duyệt',
    }),
  );
}

export function ApiApproveAdminProductImage(): MethodDecorator {
  return applyDecorators(
    ApiProblemResponses(...VENDOR_PROBLEM_STATUSES),
    ApiOperation({
      summary: 'Sàn duyệt một ảnh sản phẩm (PENDING → PUBLISHED)',
      description: '409 khi ảnh không còn ở trạng thái PENDING.',
    }),
    ApiResponse({
      type: AdminProductDetailResponseDto,
      status: 200,
      description: 'Chi tiết sản phẩm sau khi duyệt ảnh',
    }),
  );
}

export function ApiRejectAdminProductImage(): MethodDecorator {
  return applyDecorators(
    ApiProblemResponses(...VENDOR_PROBLEM_STATUSES),
    ApiOperation({
      summary: 'Sàn từ chối một ảnh sản phẩm (PENDING → REJECTED)',
      description:
        'Tệp ảnh bị xoá khỏi bucket sau khi commit; dòng ảnh vẫn nằm trong album để gian hàng thấy nhãn và tự gỡ. 409 khi ảnh không còn ở trạng thái PENDING.',
    }),
    ApiResponse({
      type: AdminProductDetailResponseDto,
      status: 200,
      description: 'Chi tiết sản phẩm sau khi từ chối ảnh',
    }),
  );
}
