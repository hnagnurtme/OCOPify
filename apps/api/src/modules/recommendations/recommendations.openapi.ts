import { applyDecorators, HttpStatus } from '@nestjs/common';
import { ApiBody, ApiOkResponse, ApiOperation, ApiQuery, ApiTags } from '@nestjs/swagger';

import { ApiProblemResponses } from '@/common/decorators/api-problem.decorator.js';

import {
  ProductRecommendationsResponseDto,
  QueryProductRecommendationsDto,
  RecordInteractionsResponseDto,
  RecordProductInteractionsDto,
} from './dto/index.js';

export function ApiRecommendations(): ClassDecorator {
  return applyDecorators(ApiTags('Recommendations'));
}

export function ApiRecordProductInteractions(): MethodDecorator {
  return applyDecorators(
    ApiOperation({
      summary: 'Ghi nhận batch sự kiện tương tác sản phẩm',
      description:
        'Ghi nhận tối đa 50 sự kiện tương tác (PRODUCT_CLICK, PRODUCT_VIEW). ' +
        'Yêu cầu Bearer Token hợp lệ hoặc cookie visitor_session hợp lệ. ' +
        'Bảo vệ bởi CSRF Double-Submit Cookie cho thao tác ghi. ' +
        'Idempotent: các clientEventId đã ghi nhận trước đó sẽ được bỏ qua an toàn.',
    }),
    ApiBody({
      type: RecordProductInteractionsDto,
      description: 'Danh sách tối đa 50 sự kiện tương tác kèm clientEventId và thời điểm xảy ra.',
    }),
    ApiOkResponse({
      description: 'Ghi nhận batch sự kiện tương tác thành công.',
      type: RecordInteractionsResponseDto,
    }),
    ApiProblemResponses(
      HttpStatus.BAD_REQUEST,
      HttpStatus.UNAUTHORIZED,
      HttpStatus.FORBIDDEN,
      HttpStatus.NOT_FOUND,
      HttpStatus.UNPROCESSABLE_ENTITY,
      HttpStatus.TOO_MANY_REQUESTS,
    ),
  );
}

export function ApiGetProductRecommendations(): MethodDecorator {
  return applyDecorators(
    ApiOperation({
      summary: 'Lấy danh sách sản phẩm gợi ý cho storefront',
      description:
        'Trả về danh sách thẻ sản phẩm gợi ý theo thuật toán behavior-v1 hoặc cold-start tuyển chọn. ' +
        'Sử dụng Redis snapshot với recommendationId cho phân trang ổn định (TTL 5 phút). ' +
        'Nếu Redis suy thoái, recommendationId có thể là null và totalPages = 1 (chỉ duyệt trang đầu). ' +
        'Tổng số sản phẩm (total) được cố định theo snapshot. Các trang kế tiếp sẽ re-check tính hợp lệ công khai ' +
        'của storefront mà không bù đắp (backfill) từ các trang sau. ' +
        'Khi snapshot hết hạn, đổi bộ lọc/limit hoặc truy cập chéo chủ thể, trả về 409 Conflict. ' +
        'Header Cache-Control: private, no-store đối với dữ liệu cá nhân hóa.',
    }),
    ApiQuery({
      type: QueryProductRecommendationsDto,
    }),
    ApiOkResponse({
      description: 'Danh sách sản phẩm gợi ý kèm metadata phân trang và mode xếp hạng.',
      type: ProductRecommendationsResponseDto,
    }),
    ApiProblemResponses(
      HttpStatus.BAD_REQUEST,
      HttpStatus.UNAUTHORIZED,
      HttpStatus.CONFLICT,
      HttpStatus.UNPROCESSABLE_ENTITY,
    ),
  );
}
