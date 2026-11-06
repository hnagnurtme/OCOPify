import { applyDecorators, HttpStatus } from '@nestjs/common';
import {
  ApiBody,
  ApiHeader,
  ApiOkResponse,
  ApiOperation,
  ApiParam,
  ApiTags,
} from '@nestjs/swagger';

import { ApiProblemResponses } from '@/common/decorators/api-problem.decorator.js';

import {
  AiAssistantMessageResponseDto,
  AiAssistantStatusResponseDto,
  PurchaseVendorAiPackDto,
  PurchaseVendorAiPackResponseDto,
  SendAiMessageDto,
  VendorAiQuotaDetailsResponseDto,
  VerifyVendorAiPurchaseResponseDto,
} from './dto/ai-assistant.dto.js';

export function ApiAiAssistant(): ClassDecorator {
  return applyDecorators(ApiTags('AI Assistant'));
}

export function ApiGetAiAssistantStatus(): MethodDecorator {
  return applyDecorators(
    ApiOperation({
      summary: 'Lấy trạng thái và gợi ý câu hỏi của Trợ lý AI',
      description:
        'Trả về trạng thái bật/tắt (Kill-Switch), vai trò ngữ cảnh (Customer, Vendor, Admin), ' +
        'danh sách gợi ý câu hỏi và thông tin hạn mức nếu là gian hàng.',
    }),
    ApiOkResponse({
      description: 'Lấy trạng thái thành công',
      type: AiAssistantStatusResponseDto,
    }),
    ApiProblemResponses(HttpStatus.INTERNAL_SERVER_ERROR),
  );
}

export function ApiSendAiMessage(): MethodDecorator {
  return applyDecorators(
    ApiOperation({
      summary: 'Gửi tin nhắn chat đến Trợ lý AI',
      description:
        'Xử lý câu hỏi của người dùng theo vai trò, kiểm tra hạn mức nếu là gian hàng, ' +
        'truy vấn số liệu thực tế qua Postgres RLS, lọc bỏ dữ liệu PII và trả về câu trả lời.',
    }),
    ApiHeader({
      name: 'Idempotency-Key',
      required: false,
      description: 'Khóa chống trùng lặp request khi retry mạng',
    }),
    ApiBody({
      type: SendAiMessageDto,
      description: 'Nội dung tin nhắn và ID hội thoại',
    }),
    ApiOkResponse({
      description: 'Nhận phản hồi từ trợ lý thành công',
      type: AiAssistantMessageResponseDto,
    }),
    ApiProblemResponses(
      HttpStatus.BAD_REQUEST,
      HttpStatus.FORBIDDEN,
      HttpStatus.INTERNAL_SERVER_ERROR,
    ),
  );
}

export function ApiDeleteAiConversation(): MethodDecorator {
  return applyDecorators(
    ApiOperation({
      summary: 'Xóa lịch sử một hội thoại chat trong Redis',
    }),
    ApiParam({
      name: 'id',
      description: 'ID hội thoại cần xóa',
      type: String,
    }),
    ApiOkResponse({
      description: 'Xóa hội thoại thành công',
    }),
    ApiProblemResponses(HttpStatus.BAD_REQUEST, HttpStatus.INTERNAL_SERVER_ERROR),
  );
}

export function ApiGetVendorAiQuota(): MethodDecorator {
  return applyDecorators(
    ApiOperation({
      summary: 'Lấy thông tin chi tiết hạn mức và danh mục gói nạp lượt AI của Gian hàng',
      description:
        'Trả về số lượt AI còn lại của gian hàng, danh mục 3 gói VietQR, thông tin tài khoản ngân hàng sàn ' +
        'và lịch sử mua gói gần nhất.',
    }),
    ApiOkResponse({
      description: 'Lấy thông tin hạn mức AI thành công',
      type: VendorAiQuotaDetailsResponseDto,
    }),
    ApiProblemResponses(
      HttpStatus.UNAUTHORIZED,
      HttpStatus.FORBIDDEN,
      HttpStatus.INTERNAL_SERVER_ERROR,
    ),
  );
}

export function ApiPurchaseVendorAiPack(): MethodDecorator {
  return applyDecorators(
    ApiOperation({
      summary: 'Nạp thêm gói lượt AI cho Gian hàng qua chuyển khoản VietQR',
      description:
        'Xử lý giao dịch nạp gói lượt AI idempotently và cộng dồn số lượt vào hạn mức của gian hàng.',
    }),
    ApiHeader({
      name: 'Idempotency-Key',
      required: true,
      description: 'Khóa đảm bảo tính idempotent của giao dịch nạp gói',
    }),
    ApiBody({
      type: PurchaseVendorAiPackDto,
      description: 'Thông tin gói AI cần mua',
    }),
    ApiOkResponse({
      description: 'Nạp gói lượt AI thành công',
      type: PurchaseVendorAiPackResponseDto,
    }),
    ApiProblemResponses(
      HttpStatus.BAD_REQUEST,
      HttpStatus.UNAUTHORIZED,
      HttpStatus.FORBIDDEN,
      HttpStatus.INTERNAL_SERVER_ERROR,
    ),
  );
}

export function ApiVerifyVendorAiPurchase(): MethodDecorator {
  return applyDecorators(
    ApiOperation({
      summary: 'Xác thực trạng thái thanh toán gói AI qua PayOS VietQR',
      description:
        'Truy vấn đối soát trực tiếp cổng PayOS và tự động kích hoạt lượt hỏi AI nếu giao dịch đã thanh toán.',
    }),
    ApiParam({
      name: 'orderCode',
      description: 'Mã số giao dịch thanh toán PayOS (numeric payment code)',
      type: String,
    }),
    ApiOkResponse({
      description: 'Xác thực trạng thái thanh toán thành công',
      type: VerifyVendorAiPurchaseResponseDto,
    }),
    ApiProblemResponses(
      HttpStatus.BAD_REQUEST,
      HttpStatus.NOT_FOUND,
      HttpStatus.UNAUTHORIZED,
      HttpStatus.FORBIDDEN,
      HttpStatus.INTERNAL_SERVER_ERROR,
    ),
  );
}
