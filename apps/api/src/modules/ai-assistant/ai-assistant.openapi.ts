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
  SendAiMessageDto,
} from './dto/ai-assistant.dto.js';

export function ApiAiAssistant(): ClassDecorator {
  return applyDecorators(ApiTags('AI Assistant'));
}

export function ApiGetAiAssistantStatus(): MethodDecorator {
  return applyDecorators(
    ApiOperation({
      summary: 'Lấy trạng thái và gợi ý câu hỏi của Trợ lý AI',
      description:
        'Trả về trạng thái bật/tắt (Kill-Switch), vai trò ngữ cảnh (Customer, Vendor, Admin) ' +
        'và danh sách gợi ý câu hỏi phù hợp.',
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
        'Xử lý câu hỏi của người dùng theo vai trò, truy vấn số liệu thực tế qua Postgres RLS, ' +
        'lọc bỏ dữ liệu PII và trả về câu trả lời kèm thẻ thực thể có cấu trúc.',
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
