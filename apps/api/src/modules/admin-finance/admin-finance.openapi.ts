import { HttpStatus, applyDecorators } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';

import { ApiProblemResponses } from '@/common/decorators/api-problem.decorator.js';

import {
  EscrowFlowResponseDto,
  EscrowPageResponseDto,
  FinanceRefundPageResponseDto,
  FinanceSummaryResponseDto,
} from './admin-finance.response.js';

const PROBLEMS = [
  HttpStatus.BAD_REQUEST,
  HttpStatus.UNAUTHORIZED,
  HttpStatus.FORBIDDEN,
  HttpStatus.TOO_MANY_REQUESTS,
  HttpStatus.INTERNAL_SERVER_ERROR,
] as const;

export function ApiFinanceDesk(): MethodDecorator & ClassDecorator {
  return applyDecorators(ApiTags('Finance Desk'), ApiBearerAuth('access-token'));
}

export function ApiFinanceSummary(): MethodDecorator {
  return applyDecorators(
    ApiProblemResponses(...PROBLEMS),
    ApiOperation({
      summary: 'Kế toán sàn xem tổng quan dòng tiền của một kỳ và kỳ liền trước',
      description:
        'Tổng giá trị giao dịch là tổng bút toán CREDIT vào `PLATFORM_ESCROW` trong kỳ; doanh thu dịch vụ là CREDIT trừ DEBIT của `PLATFORM_REVENUE` trong kỳ. Số dư ký quỹ, dự chi giải ngân, hàng việc và hoạt động gần nhất là số "hiện tại", không theo kỳ. Số dư ký quỹ cộng `payable_minor` của đơn con `HOLDING`/`FROZEN` đã có tiền về sàn (trả trước có `paid_at`, COD đã giao). Dự chi cộng `vendor_net_earning_minor` của đơn con `ELIGIBLE`. Kỳ liền trước dài bằng kỳ hiện tại và kết thúc đúng lúc kỳ hiện tại bắt đầu (DR-0045).',
    }),
    ApiResponse({ type: FinanceSummaryResponseDto, status: 200, description: 'Tổng quan kế toán' }),
  );
}

export function ApiEscrowFlow(): MethodDecorator {
  return applyDecorators(
    ApiProblemResponses(...PROBLEMS),
    ApiOperation({
      summary: 'Tiền vào ký quỹ và tiền giải ngân theo ngày',
      description:
        'Mỗi ngày `Asia/Ho_Chi_Minh` một điểm, đủ `days` ngày tính cả hôm nay, ngày không có bút toán là 0. `inflowMinor` là CREDIT vào `PLATFORM_ESCROW`; `releasedMinor` là DEBIT `ESCROW_RELEASE_TO_VENDOR` khỏi `PLATFORM_ESCROW`. Hoàn tiền không tính là giải ngân.',
    }),
    ApiResponse({
      type: EscrowFlowResponseDto,
      status: 200,
      description: 'Chuỗi dòng tiền ký quỹ',
    }),
  );
}

export function ApiListEscrow(): MethodDecorator {
  return applyDecorators(
    ApiProblemResponses(...PROBLEMS),
    ApiOperation({
      summary: 'Danh sách đơn con theo trạng thái ký quỹ và chi trả',
      description:
        'Mọi đơn con đã qua `PENDING_PAYMENT`, trừ đơn huỷ mà ký quỹ vẫn `HOLDING` (huỷ trước khi có tiền). Tìm theo mã đơn con, mã đơn hoặc tên gian hàng; lọc `escrowStatus`, `payoutStatus`. Sắp mới nhất trước. Chỉ đọc: phong tỏa ký quỹ cần migration (Q50).',
    }),
    ApiResponse({ type: EscrowPageResponseDto, status: 200, description: 'Danh sách ký quỹ' }),
  );
}

export function ApiListFinanceRefunds(): MethodDecorator {
  return applyDecorators(
    ApiProblemResponses(...PROBLEMS),
    ApiOperation({
      summary: 'Danh sách hồ sơ hoàn tiền của toàn sàn',
      description:
        'Tìm theo mã hoàn tiền, mã đơn, mã đơn con hoặc tên gian hàng; lọc `reason`, `status`. Sắp mới nhất trước. Chỉ đọc: quyết định hoàn tiền là `logistics/refunds/:id/resolve` của bàn phân xử.',
    }),
    ApiResponse({
      type: FinanceRefundPageResponseDto,
      status: 200,
      description: 'Danh sách hoàn tiền',
    }),
  );
}
