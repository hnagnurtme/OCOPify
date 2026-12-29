import { HttpStatus, applyDecorators } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';

import { ApiProblemResponses } from '@/common/decorators/api-problem.decorator.js';

import {
  CertificationExpiryPageResponseDto,
  CertificationExpiryStatsResponseDto,
  DashboardAnalyticsResponseDto,
  DashboardRevenueSeriesResponseDto,
  DashboardSummaryResponseDto,
  VendorOperationsPageResponseDto,
  VendorOperationsStatsResponseDto,
} from './admin-insights.response.js';

const PROBLEMS = [
  HttpStatus.BAD_REQUEST,
  HttpStatus.UNAUTHORIZED,
  HttpStatus.FORBIDDEN,
  HttpStatus.TOO_MANY_REQUESTS,
  HttpStatus.INTERNAL_SERVER_ERROR,
] as const;

export function ApiAdminDashboard(): MethodDecorator & ClassDecorator {
  return applyDecorators(ApiTags('Admin Dashboard'), ApiBearerAuth('access-token'));
}

export function ApiAdminVendorOperations(): MethodDecorator & ClassDecorator {
  return applyDecorators(ApiTags('Admin Vendor Operations'), ApiBearerAuth('access-token'));
}

export function ApiAdminCertificationExpiries(): MethodDecorator & ClassDecorator {
  return applyDecorators(ApiTags('Admin Certification Expiries'), ApiBearerAuth('access-token'));
}

export function ApiDashboardSummary(): MethodDecorator {
  return applyDecorators(
    ApiProblemResponses(...PROBLEMS),
    ApiOperation({
      summary: 'Quản trị viên sàn xem số liệu tổng quan của một kỳ và kỳ liền trước',
      description:
        'Sáu chỉ số cho mỗi kỳ. GMV tạm tính (Q40, `TODO(admin-gmv-definition)`): tổng `sub_orders.payable_minor` của đơn con đã thanh toán trong kỳ, trừ `CANCELLED` và `RETURNED`; đơn COD tính từ lúc tạo vì không có thời điểm thanh toán trước. Tỷ lệ huỷ là basis point, mẫu số là mọi đơn con đã thanh toán kể cả đơn đã huỷ; tử số đếm mọi đơn huỷ bất kể ai huỷ — đây là số thống kê toàn sàn, khác tỷ lệ phạt gian hàng của `vendor-operations` (Q33). Kỳ liền trước dài bằng kỳ hiện tại và kết thúc đúng lúc kỳ hiện tại bắt đầu.',
    }),
    ApiResponse({ type: DashboardSummaryResponseDto, status: 200, description: 'Tổng quan' }),
  );
}

export function ApiDashboardAnalytics(): MethodDecorator {
  return applyDecorators(
    ApiProblemResponses(...PROBLEMS),
    ApiOperation({
      summary:
        'Phân tích chuyên sâu toàn sàn: hoa hồng, ngành hàng, vùng miền, thanh toán, phễu, Top 5 và đánh giá',
      description:
        'Tổng hợp dữ liệu đa chiều trong cùng cửa sổ thời gian với `summary`: cơ cấu ngành hàng & hạng sao OCOP, xếp hạng tỉnh thành đặc sản, cơ cấu COD vs Online, phễu chuyển đổi từ `product_interactions` tới `sub_orders`, bảng vàng Top 5 sản phẩm & HTX, chỉ số đánh giá Bayesian và nguyên nhân huỷ/khiếu nại.',
    }),
    ApiResponse({
      type: DashboardAnalyticsResponseDto,
      status: 200,
      description: 'Phân tích chuyên sâu toàn sàn',
    }),
  );
}

export function ApiDashboardRevenueSeries(): MethodDecorator {
  return applyDecorators(
    ApiProblemResponses(...PROBLEMS),
    ApiOperation({
      summary: 'Chuỗi GMV và số đơn giao thành công / bị huỷ theo ngày, tuần hoặc tháng',
      description:
        'Nhóm theo giờ `Asia/Ho_Chi_Minh` theo thời điểm đơn con vào tập đã thanh toán (cùng tập với `summary`); `bucket` là đầu kỳ nhóm kèm offset `+07:00`. Chuỗi thưa: kỳ nhóm không có đơn con đã thanh toán thì vắng mặt chứ không phải số 0. Cùng định nghĩa GMV với `summary`. `deliveredSubOrderCount` đếm đơn con hiện ở `DELIVERED` hoặc `COMPLETED`, `cancelledSubOrderCount` đếm mọi đơn con hiện ở `CANCELLED` bất kể ai huỷ (thống kê, không phải tỷ lệ phạt của Q33) — đếm theo đợt thanh toán, không theo ngày giao hay ngày huỷ (DR-0042).',
    }),
    ApiResponse({
      type: DashboardRevenueSeriesResponseDto,
      status: 200,
      description: 'Chuỗi doanh thu toàn sàn',
    }),
  );
}

export function ApiListVendorOperations(): MethodDecorator {
  return applyDecorators(
    ApiProblemResponses(...PROBLEMS),
    ApiOperation({
      summary: 'Mỗi gian hàng một dòng: đơn con, đơn huỷ, tỷ lệ huỷ và mức kỷ luật',
      description:
        'Cửa sổ `windowDays` ngày gần nhất. Đơn huỷ chỉ đếm đơn con đã thanh toán bị huỷ do gian hàng (`cancel_initiator` là `VENDOR` hoặc `SYSTEM_SLA`, Q33); mẫu số vẫn là mọi đơn con đã thanh toán trong cửa sổ. Dưới 10 đơn đã thanh toán thì mức là `INSUFFICIENT_DATA`. Ngưỡng nằm trong `meta.thresholds`. `activeSuspension` là lượt khoá đang mở (`vendor_suspensions`), `null` khi gian hàng không bị khoá.',
    }),
    ApiResponse({
      type: VendorOperationsPageResponseDto,
      status: 200,
      description: 'Bảng kiểm soát vận hành kèm phân trang',
    }),
  );
}

export function ApiVendorOperationsStats(): MethodDecorator {
  return applyDecorators(
    ApiProblemResponses(...PROBLEMS),
    ApiOperation({
      summary: 'Đếm gian hàng theo mức kỷ luật',
      description:
        'Cùng cửa sổ, cùng công thức với danh sách, đếm trên toàn bộ gian hàng chứ không phải trang đang xem.',
    }),
    ApiResponse({
      type: VendorOperationsStatsResponseDto,
      status: 200,
      description: 'Số gian hàng theo từng mức kỷ luật',
    }),
  );
}

export function ApiListCertificationExpiries(): MethodDecorator {
  return applyDecorators(
    ApiProblemResponses(...PROBLEMS),
    ApiOperation({
      summary: 'Chứng nhận của sản phẩm và cơ sở theo thời hạn',
      description:
        'Chỉ chứng nhận hiện hành đã xác thực. `state=EXPIRED` là đã quá hạn, `EXPIRING` là còn hạn nhưng hết trong `withinDays` ngày, `VALID` là còn hạn lâu hơn `withinDays` ngày, `ALL` là mọi chứng nhận. Bỏ trống là `EXPIRED` cộng `EXPIRING`. `validityState` dùng ngưỡng 30 ngày của gian hàng. `hiddenProductCount` theo đúng điều kiện chứng nhận của `catalog_product_is_public`; chứng nhận cơ sở luôn là 0 vì hàm đó không đọc chúng.',
    }),
    ApiResponse({
      type: CertificationExpiryPageResponseDto,
      status: 200,
      description: 'Danh sách chứng nhận kèm phân trang',
    }),
  );
}

export function ApiCertificationExpiryStats(): MethodDecorator {
  return applyDecorators(
    ApiProblemResponses(...PROBLEMS),
    ApiOperation({
      summary: 'Thẻ KPI giám sát chứng nhận hết hạn',
      description:
        'Đã hết hạn; còn ≤ 30, ≤ 60, ≤ 90 ngày (cộng dồn); số sản phẩm đang bị ẩn khỏi sàn vì chứng nhận quá hạn.',
    }),
    ApiResponse({
      type: CertificationExpiryStatsResponseDto,
      status: 200,
      description: 'Số liệu KPI chứng nhận',
    }),
  );
}
