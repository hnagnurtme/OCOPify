import { applyDecorators } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';

export function ApiAdminMedia(): MethodDecorator & ClassDecorator {
  return applyDecorators(ApiTags('admin/media'), ApiBearerAuth());
}

export function ApiCreateMediaUpload(): MethodDecorator {
  return applyDecorators(
    ApiOperation({
      summary: 'Khởi tạo upload media lên Cloudflare R2',
      description:
        'Yêu cầu quyền Platform Admin. Tạo bản ghi PENDING và trả về Presigned PUT URL để client upload trực tiếp lên R2.',
    }),
    ApiResponse({ status: 201, description: 'Khởi tạo upload thành công kèm presigned URL' }),
    ApiResponse({ status: 401, description: 'Chưa xác thực danh tính' }),
    ApiResponse({ status: 403, description: 'Không có quyền Platform Admin' }),
    ApiResponse({ status: 422, description: 'Tham số không hợp lệ (MIME hoặc dung lượng)' }),
  );
}

export function ApiConfirmMediaUpload(): MethodDecorator {
  return applyDecorators(
    ApiOperation({
      summary: 'Xác nhận hoàn tất upload media lên Cloudflare R2',
      description:
        'Kiểm tra file vật lý trên R2 và chuyển trạng thái asset từ PENDING sang VERIFIED.',
    }),
    ApiResponse({ status: 200, description: 'Xác nhận thành công' }),
    ApiResponse({ status: 404, description: 'Asset không tồn tại' }),
    ApiResponse({ status: 409, description: 'File chưa tồn tại trên R2' }),
  );
}

export function ApiGetMediaById(): MethodDecorator {
  return applyDecorators(
    ApiOperation({ summary: 'Lấy metadata chi tiết của media asset' }),
    ApiResponse({ status: 200, description: 'Thông tin media' }),
    ApiResponse({ status: 404, description: 'Không tìm thấy asset' }),
  );
}

export function ApiDeleteMediaById(): MethodDecorator {
  return applyDecorators(
    ApiOperation({ summary: 'Xóa mềm media asset (Archive)' }),
    ApiResponse({ status: 204, description: 'Đã xóa thành công' }),
    ApiResponse({ status: 404, description: 'Không tìm thấy asset' }),
  );
}
