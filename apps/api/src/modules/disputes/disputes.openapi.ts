import { HttpStatus, applyDecorators } from '@nestjs/common';
import { ApiBearerAuth, ApiBody, ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';

import { ApiProblemResponses } from '@/common/decorators/api-problem.decorator.js';

import {
  DisputeCasePageResponseDto,
  DisputeCaseResponseDto,
  DisputeSummaryResponseDto,
  RtoAssessmentPageResponseDto,
  RtoAssessmentResponseDto,
} from './disputes.response.js';
import { DisputeDecisionDto, RtoAssessmentDecisionDto } from './dto/index.js';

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
        'Khiếu nại đang chờ (`disputes` `PENDING`), ký quỹ `FROZEN`, bưu kiện chuyển hoàn chờ thẩm định (`rto_assessments` `PENDING`), số ca ≤ 150.000đ (Q51), số ca job sẽ tự hoàn và hạn sớm nhất, số vận đơn thu hồi chưa được lấy sau 48 giờ. `yesterday` là con số tại 00:00 hôm nay giờ `Asia/Ho_Chi_Minh` (DR-0046 §6).',
    }),
    ApiResponse({ type: DisputeSummaryResponseDto, status: 200, description: 'Tổng quan bàn' }),
  );
}

export function ApiListDisputeCases(): MethodDecorator {
  return applyDecorators(
    ApiProblemResponses(...READ_PROBLEMS),
    ApiOperation({
      summary: 'Danh sách ca tranh chấp theo trạng thái, cũ nhất trước',
      description:
        'Mỗi ca là một dòng `disputes` kèm hoàn tiền, đơn con, khách, HTX, vận đơn thu hồi và "Đánh giá hệ thống" (ngưỡng 150k, hạn mức 2 lần/12 tháng trượt, ngoại lệ cận date). `status` mặc định `PENDING`; `q` tìm theo mã đơn con. `evidence` gồm minh chứng nộp kèm khiếu nại rồi ảnh/video trong ticket hỗ trợ có `order_ref` trùng mã đơn.',
    }),
    ApiResponse({
      type: DisputeCasePageResponseDto,
      status: 200,
      description: 'Ca tranh chấp kèm phân trang',
    }),
  );
}

export function ApiGetDisputeCase(): MethodDecorator {
  return applyDecorators(
    ApiProblemResponses(...READ_PROBLEMS, HttpStatus.NOT_FOUND),
    ApiOperation({
      summary: 'Xem một ca tranh chấp',
      description:
        'Cùng hình với một dòng của danh sách, ở mọi trạng thái, để trang chi tiết mở thẳng từ đường dẫn.',
    }),
    ApiResponse({ type: DisputeCaseResponseDto, status: 200, description: 'Ca tranh chấp' }),
  );
}

export function ApiDecideDisputeCase(): MethodDecorator {
  return applyDecorators(
    ApiProblemResponses(...READ_PROBLEMS, HttpStatus.NOT_FOUND, HttpStatus.CONFLICT),
    ApiOperation({
      summary: 'Ra phán quyết cho một ca tranh chấp',
      description:
        '`APPROVE_CUSTOMER_DISPOSES` hoàn tiền, khách tự huỷ hàng (`APPROVED_NO_RETURN`). `APPROVE_WITH_RETURN` hoàn tiền và tạo vận đơn thu hồi (`RETRIEVING`). `REJECT` cần `notes`, mở lại ký quỹ cho HTX (`REJECTED`). Hoàn tiền, sổ cái, hồ sơ và dòng `audit_logs` `DISPUTE_DECIDED` cùng một transaction. 409 khi ca đã xử lý, không còn yêu cầu hoàn tiền mở, hoặc duyệt đơn COD mà hãng vận chuyển chưa đối soát xong.',
    }),
    ApiBody({ type: DisputeDecisionDto }),
    ApiResponse({ type: DisputeCaseResponseDto, status: 200, description: 'Ca sau phán quyết' }),
  );
}

export function ApiListRtoAssessments(): MethodDecorator {
  return applyDecorators(
    ApiProblemResponses(...READ_PROBLEMS),
    ApiOperation({
      summary: 'Danh sách bưu kiện chuyển hoàn cần thẩm định',
      description:
        'Mỗi dòng là một `rto_assessments` (job mở cho lô hàng `RETURNING`/`RETURNED`), kèm cước hai chiều, nhật ký cuộc gọi bưu tá từ mock carrier (Q53) và phản ánh của khách trong ticket hỗ trợ. `status` mặc định `PENDING`; `q` tìm theo mã vận đơn.',
    }),
    ApiResponse({
      type: RtoAssessmentPageResponseDto,
      status: 200,
      description: 'Bưu kiện chuyển hoàn kèm phân trang',
    }),
  );
}

export function ApiGetRtoAssessment(): MethodDecorator {
  return applyDecorators(
    ApiProblemResponses(...READ_PROBLEMS, HttpStatus.NOT_FOUND),
    ApiOperation({
      summary: 'Xem một bưu kiện chuyển hoàn',
      description:
        'Cùng hình với một dòng của danh sách, ở mọi trạng thái, để trang chi tiết mở thẳng từ đường dẫn.',
    }),
    ApiResponse({
      type: RtoAssessmentResponseDto,
      status: 200,
      description: 'Bưu kiện chuyển hoàn',
    }),
  );
}

export function ApiAssessRto(): MethodDecorator {
  return applyDecorators(
    ApiProblemResponses(...READ_PROBLEMS, HttpStatus.NOT_FOUND, HttpStatus.CONFLICT),
    ApiOperation({
      summary: 'Phân xử cước phí của một bưu kiện chuyển hoàn',
      description:
        '`CUSTOMER_FAULT`: khách chịu cước hai chiều; đơn trả trước còn trong ký quỹ thì `customer_charge_minor` = cước, sẽ trừ vào khoản hoàn RTO (chưa ghi sổ cho tới khi khoản hoàn đó chi). Đơn COD hoặc ký quỹ đã giải ngân/hoàn thì `customer_charge_minor = 0`, audit ghi khoản không thu được. `CARRIER_FAULT`: ĐVVC đền bù cùng khoản (`carrier_compensation_minor`), ghi phải thu ĐVVC qua `FinancialLedgerService`. Cùng transaction với dòng `audit_logs` `RTO_ASSESSED`. 409 khi đã thẩm định.',
    }),
    ApiBody({ type: RtoAssessmentDecisionDto }),
    ApiResponse({
      type: RtoAssessmentResponseDto,
      status: 200,
      description: 'Bưu kiện sau thẩm định',
    }),
  );
}
