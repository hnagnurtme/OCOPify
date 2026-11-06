import { HttpStatus, applyDecorators } from '@nestjs/common';
import { ApiBearerAuth, ApiBody, ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';

import { ApiProblemResponses } from '@/common/decorators/api-problem.decorator.js';

import {
  DisputeCasePageResponseDto,
  DisputeCaseResponseDto,
  DisputeSummaryResponseDto,
} from './disputes.response.js';
import { DisputeDecisionDto } from './dto/index.js';

const READ_PROBLEMS = [
  HttpStatus.BAD_REQUEST,
  HttpStatus.UNAUTHORIZED,
  HttpStatus.FORBIDDEN,
  HttpStatus.TOO_MANY_REQUESTS,
  HttpStatus.INTERNAL_SERVER_ERROR,
] as const;

export function ApiDisputeDesk(): MethodDecorator & ClassDecorator {
  return applyDecorators(ApiTags('Dispute Desk'), ApiBearerAuth('access-token'));
}

export function ApiDisputeSummary(): MethodDecorator {
  return applyDecorators(
    ApiProblemResponses(...READ_PROBLEMS),
    ApiOperation({
      summary: 'Cán bộ Phân xử xem số liệu Tổng quan của bàn',
      description:
        'Khiếu nại đang mở (`refunds` lý do `QUALITY_DISPUTE`/`DISPUTE_WON`, trạng thái `PENDING`/`PROCESSING`), ký quỹ `FROZEN`, lô hàng hoàn (`RETURNING`/`RETURNED`) và số ca ≤ ngưỡng 150.000đ (Q51). `yesterday` là con số tại 00:00 hôm nay giờ `Asia/Ho_Chi_Minh`, dựng lại gần đúng vì chưa có lịch sử trạng thái (DR-0046 §2).',
    }),
    ApiResponse({ type: DisputeSummaryResponseDto, status: 200, description: 'Tổng quan bàn' }),
  );
}

export function ApiListDisputeCases(): MethodDecorator {
  return applyDecorators(
    ApiProblemResponses(...READ_PROBLEMS),
    ApiOperation({
      summary: 'Danh sách ca tranh chấp đang chờ phân xử, cũ nhất trước',
      description:
        'Mỗi ca là một dòng `refunds` đang mở thuộc hai lý do tranh chấp, kèm đơn con, khách, HTX. `q` tìm theo mã đơn con. `evidence` là ảnh/video khách gửi trong ticket hỗ trợ có `order_ref` trùng mã đơn con hoặc mã đơn tổng; rỗng khi không khớp.',
    }),
    ApiResponse({
      type: DisputeCasePageResponseDto,
      status: 200,
      description: 'Ca tranh chấp kèm phân trang',
    }),
  );
}

export function ApiDecideDisputeCase(): MethodDecorator {
  return applyDecorators(
    ApiProblemResponses(...READ_PROBLEMS, HttpStatus.NOT_FOUND, HttpStatus.CONFLICT),
    ApiOperation({
      summary: 'Ra phán quyết cho một ca tranh chấp',
      description:
        'Ba quyết định map về `RefundService.resolveDispute`: `APPROVE_CUSTOMER_DISPOSES` (chỉ khi ca không yêu cầu trả hàng) và `APPROVE_WITH_RETURN` (chỉ khi có) đều là duyệt hoàn tiền; `REJECT` cần `notes` và mở lại ký quỹ cho HTX. 409 khi ca đã xử lý, không phải tranh chấp, hoặc nút không khớp `isReturnRequired`. Ghi một dòng `audit_logs` `DISPUTE_DECIDED` (DR-0046 §4).',
    }),
    ApiBody({ type: DisputeDecisionDto }),
    ApiResponse({ type: DisputeCaseResponseDto, status: 200, description: 'Ca sau phán quyết' }),
  );
}
