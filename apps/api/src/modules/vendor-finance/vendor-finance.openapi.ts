import { HttpStatus, applyDecorators } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';

import { ApiProblemResponses } from '@/common/decorators/api-problem.decorator.js';

import {
  VendorFinanceSummaryResponseDto,
  VendorLedgerPageResponseDto,
  VendorPayoutPageResponseDto,
  VendorRevenueSeriesResponseDto,
} from './vendor-finance.response.js';

const PROBLEMS = [
  HttpStatus.BAD_REQUEST,
  HttpStatus.UNAUTHORIZED,
  HttpStatus.FORBIDDEN,
  HttpStatus.TOO_MANY_REQUESTS,
  HttpStatus.INTERNAL_SERVER_ERROR,
] as const;

export function ApiVendorFinance(): MethodDecorator & ClassDecorator {
  return applyDecorators(ApiTags('Vendor Finance'), ApiBearerAuth('access-token'));
}

export function ApiVendorFinanceSummary(): MethodDecorator {
  return applyDecorators(
    ApiProblemResponses(...PROBLEMS),
    ApiOperation({
      summary: 'Gian hàng xem số dư, tiền đang giữ và doanh thu theo kỳ',
      description:
        'Bốn chỉ số của "Doanh số & Đối soát" cộng luật chi trả. Luật chi trả trả về dưới dạng dữ liệu (thời gian giữ, điều kiện đối soát COD, tạm dừng khi tranh chấp) chứ không phải mã kỳ: hệ thống chi trả theo từng đơn, không theo kỳ.',
    }),
    ApiResponse({
      type: VendorFinanceSummaryResponseDto,
      status: 200,
      description: 'Tổng hợp dòng tiền của gian hàng',
    }),
  );
}

export function ApiVendorRevenueSeries(): MethodDecorator {
  return applyDecorators(
    ApiProblemResponses(...PROBLEMS),
    ApiOperation({
      summary: 'Chuỗi doanh thu theo thời gian của gian hàng',
      description:
        'Gom nhóm theo ngày, tuần hoặc tháng trên `sub_orders.created_at`. Đơn chưa thanh toán, đã huỷ và đã trả hàng không được tính.',
    }),
    ApiResponse({
      type: VendorRevenueSeriesResponseDto,
      status: 200,
      description: 'Chuỗi doanh thu',
    }),
  );
}

export function ApiVendorPayouts(): MethodDecorator {
  return applyDecorators(
    ApiProblemResponses(...PROBLEMS),
    ApiOperation({
      summary: 'Lịch sử chi trả của gian hàng',
      description:
        'Mỗi dòng là một đơn hàng con đã quyết toán, đọc từ `vendor_ledger_entries` với `entry_type = PAYOUT` và sắp theo `sequence_no`. Không có bản ghi kỳ chi trả nào để gom nhiều đơn thành một đợt chuyển khoản. Sao kê chi tiết của một dòng là chính đơn hàng con đó.',
    }),
    ApiResponse({
      type: VendorPayoutPageResponseDto,
      status: 200,
      description: 'Danh sách lần chi trả',
    }),
  );
}

export function ApiVendorLedger(): MethodDecorator {
  return applyDecorators(
    ApiProblemResponses(...PROBLEMS),
    ApiOperation({
      summary: 'Sổ cái của gian hàng',
      description:
        'Toàn bộ bút toán của gian hàng, lọc theo loại bút toán, sắp theo `sequence_no`. Chỉ đọc: RLS cấm gian hàng ghi vào sổ cái.',
    }),
    ApiResponse({
      type: VendorLedgerPageResponseDto,
      status: 200,
      description: 'Sổ cái gian hàng',
    }),
  );
}
