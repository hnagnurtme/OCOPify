import { applyDecorators, HttpStatus } from '@nestjs/common';
import {
  ApiOkResponse,
  ApiCreatedResponse,
  ApiNoContentResponse,
  ApiOperation,
} from '@nestjs/swagger';

import { ApiProblemResponses } from '@/common/decorators/api-problem.decorator.js';

import { BrowsingSessionResponseDto } from './dto/browsing-session.response.dto.js';

export function ApiCreateOrReuseBrowsingSession(): MethodDecorator {
  return applyDecorators(
    ApiOperation({
      summary: 'Khởi tạo hoặc tái sử dụng phiên duyệt web cho khách vãng lai',
      description:
        'Nếu có cookie `visitor_session` hợp lệ, phiên sẽ được tái sử dụng (200 OK). ' +
        'Nếu chưa có hoặc phiên cũ hết hạn, phiên mới sẽ được tạo cùng cookie HttpOnly mới (201 Created).',
    }),
    ApiCreatedResponse({
      description: 'Phiên mới đã được tạo thành công.',
      type: BrowsingSessionResponseDto,
      headers: {
        Location: {
          description: 'URI của phiên duyệt web hiện tại',
          schema: { type: 'string', example: '/api/v1/browsing-sessions/current' },
        },
      },
    }),
    ApiOkResponse({
      description: 'Phiên duyệt web hiện tại được tái sử dụng thành công.',
      type: BrowsingSessionResponseDto,
    }),
    ApiProblemResponses(HttpStatus.UNAUTHORIZED, HttpStatus.FORBIDDEN),
  );
}

export function ApiRevokeBrowsingSession(): MethodDecorator {
  return applyDecorators(
    ApiOperation({
      summary: 'Hủy phiên duyệt web hiện tại và xóa cookie',
      description:
        'Đánh dấu revoked_at cho phiên và yêu cầu trình duyệt xóa cookie `visitor_session`.',
    }),
    ApiNoContentResponse({
      description: 'Phiên đã được hủy hoặc không tồn tại (Idempotent).',
    }),
    ApiProblemResponses(HttpStatus.UNAUTHORIZED, HttpStatus.FORBIDDEN),
  );
}
