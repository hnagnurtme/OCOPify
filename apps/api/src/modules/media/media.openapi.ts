import { HttpStatus, applyDecorators } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';

import { ApiProblemResponses } from '@/common/decorators/api-problem.decorator.js';

import {
  MediaAssetResponseResponseDto,
  PresignedUploadResponseResponseDto,
} from './media.response.js';

export function ApiAdminMedia(): MethodDecorator & ClassDecorator {
  return applyDecorators(ApiTags('admin/media'), ApiBearerAuth('access-token'));
}

export function ApiCreateMediaUpload(): MethodDecorator {
  return applyDecorators(
    ApiProblemResponses(
      HttpStatus.BAD_REQUEST,
      HttpStatus.UNAUTHORIZED,
      HttpStatus.FORBIDDEN,
      HttpStatus.NOT_FOUND,
      HttpStatus.CONFLICT,
      HttpStatus.UNPROCESSABLE_ENTITY,
      HttpStatus.TOO_MANY_REQUESTS,
      HttpStatus.INTERNAL_SERVER_ERROR,
    ),
    ApiOperation({
      summary: 'Khởi tạo upload media lên Cloudflare R2',
      description:
        'Yêu cầu quyền Platform Admin. Tạo bản ghi PENDING và trả về Presigned PUT URL để client upload trực tiếp lên R2.',
    }),
    ApiResponse({
      type: PresignedUploadResponseResponseDto,
      status: 201,
      headers: {
        Location: { description: 'Resource representation URL', schema: { type: 'string' } },
      },
      description: 'Khởi tạo upload thành công kèm presigned URL',
    }),
  );
}

export function ApiConfirmMediaUpload(): MethodDecorator {
  return applyDecorators(
    ApiProblemResponses(
      HttpStatus.BAD_REQUEST,
      HttpStatus.UNAUTHORIZED,
      HttpStatus.FORBIDDEN,
      HttpStatus.NOT_FOUND,
      HttpStatus.CONFLICT,
      HttpStatus.UNPROCESSABLE_ENTITY,
      HttpStatus.TOO_MANY_REQUESTS,
      HttpStatus.INTERNAL_SERVER_ERROR,
    ),
    ApiOperation({
      summary: 'Xác nhận hoàn tất upload media lên Cloudflare R2',
      description:
        'Kiểm tra file vật lý trên R2 và chuyển trạng thái asset từ PENDING sang PUBLISHED (ảnh công khai) hoặc VERIFIED (tài liệu riêng tư).',
    }),
    ApiResponse({
      type: MediaAssetResponseResponseDto,
      status: 200,
      description: 'Xác nhận thành công',
    }),
  );
}

export function ApiGetMediaById(): MethodDecorator {
  return applyDecorators(
    ApiProblemResponses(
      HttpStatus.BAD_REQUEST,
      HttpStatus.UNAUTHORIZED,
      HttpStatus.FORBIDDEN,
      HttpStatus.NOT_FOUND,
      HttpStatus.CONFLICT,
      HttpStatus.UNPROCESSABLE_ENTITY,
      HttpStatus.TOO_MANY_REQUESTS,
      HttpStatus.INTERNAL_SERVER_ERROR,
    ),
    ApiOperation({ summary: 'Lấy metadata chi tiết của media asset' }),
    ApiResponse({
      type: MediaAssetResponseResponseDto,
      status: 200,
      description: 'Thông tin media',
    }),
  );
}

export function ApiDeleteMediaById(): MethodDecorator {
  return applyDecorators(
    ApiProblemResponses(
      HttpStatus.BAD_REQUEST,
      HttpStatus.UNAUTHORIZED,
      HttpStatus.FORBIDDEN,
      HttpStatus.NOT_FOUND,
      HttpStatus.CONFLICT,
      HttpStatus.UNPROCESSABLE_ENTITY,
      HttpStatus.TOO_MANY_REQUESTS,
      HttpStatus.INTERNAL_SERVER_ERROR,
    ),
    ApiOperation({ summary: 'Xóa mềm media asset (Archive)' }),
    ApiResponse({ status: 204, description: 'Đã xóa thành công' }),
  );
}
