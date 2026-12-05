import { HttpStatus, applyDecorators } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';

import { ApiProblemResponses } from '@/common/decorators/api-problem.decorator.js';

import { VendorInsightsOverviewResponseDto } from './vendor-insights.response.js';

const PROBLEMS = [
  HttpStatus.BAD_REQUEST,
  HttpStatus.UNAUTHORIZED,
  HttpStatus.FORBIDDEN,
  HttpStatus.TOO_MANY_REQUESTS,
  HttpStatus.INTERNAL_SERVER_ERROR,
] as const;

export function ApiVendorInsights(): MethodDecorator & ClassDecorator {
  return applyDecorators(ApiTags('Vendor Insights'), ApiBearerAuth('access-token'));
}

export function ApiVendorInsightsOverview(): MethodDecorator {
  return applyDecorators(
    ApiProblemResponses(...PROBLEMS),
    ApiOperation({
      summary:
        'Tổng hợp phân tích ngành hàng, sản phẩm bán chạy, phễu đơn và đánh giá của gian hàng',
      description:
        'Chạy hoàn toàn trong ngữ cảnh RLS `vendor`. Nhân viên `STAFF` nhận đầy đủ sản lượng, tồn kho, phễu đơn và đánh giá nhưng các trường tiền tệ được ẩn (`null`) ở tầng dịch vụ nếu không có quyền `Payout`.',
    }),
    ApiResponse({
      type: VendorInsightsOverviewResponseDto,
      status: 200,
      description: 'Báo cáo phân tích tổng hợp của gian hàng',
    }),
  );
}
