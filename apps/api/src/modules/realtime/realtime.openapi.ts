import { HttpStatus, applyDecorators } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiProduces, ApiResponse, ApiTags } from '@nestjs/swagger';

import { ApiProblemResponses } from '@/common/decorators/api-problem.decorator.js';

export function ApiRealtime(): MethodDecorator & ClassDecorator {
  return applyDecorators(ApiTags('Realtime'), ApiBearerAuth('access-token'));
}

export function ApiOrderStream(): MethodDecorator {
  return applyDecorators(
    ApiOperation({
      summary: 'Luồng SSE báo đơn hàng thay đổi',
      description:
        'Mỗi sự kiện chỉ là tín hiệu để gọi lại REST: `order.changed` (orderId, subOrderId) ' +
        'hoặc `resync`. Dòng chú thích `: ping` giữ kết nối mỗi 25 giây. Máy chủ đóng luồng ' +
        'khi access token hết hạn hoặc khi tài khoản mở quá 5 luồng.',
    }),
    ApiProduces('text/event-stream'),
    ApiResponse({
      status: HttpStatus.OK,
      description: 'Luồng sự kiện',
      content: { 'text/event-stream': { schema: { type: 'string' } } },
    }),
    ApiProblemResponses(
      HttpStatus.UNAUTHORIZED,
      HttpStatus.TOO_MANY_REQUESTS,
      HttpStatus.SERVICE_UNAVAILABLE,
    ),
  );
}
