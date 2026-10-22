import { HttpStatus, applyDecorators } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';

import { ApiProblemResponses } from '@/common/decorators/api-problem.decorator.js';

import {
  VendorVoucherDetailResponseDto,
  VendorVoucherPageResponseDto,
} from './vendor-vouchers.response.js';

const PROBLEMS = [
  HttpStatus.BAD_REQUEST,
  HttpStatus.UNAUTHORIZED,
  HttpStatus.FORBIDDEN,
  HttpStatus.NOT_FOUND,
  HttpStatus.CONFLICT,
  HttpStatus.UNPROCESSABLE_ENTITY,
  HttpStatus.TOO_MANY_REQUESTS,
  HttpStatus.INTERNAL_SERVER_ERROR,
] as const;

export function ApiVendorVouchers(): MethodDecorator & ClassDecorator {
  return applyDecorators(ApiTags('Vendor Vouchers'), ApiBearerAuth('access-token'));
}

export function ApiListVendorVouchers(): MethodDecorator {
  return applyDecorators(
    ApiProblemResponses(...PROBLEMS),
    ApiOperation({
      summary: 'Gian hàng tra cứu danh sách ưu đãi của chính mình',
      description:
        'Trạng thái hiển thị (SCHEDULED, RUNNING, PAUSED, EXHAUSTED, EXPIRED) là giá trị dẫn xuất từ mốc thời gian và số lượt đã dùng, không phải một cột trong bảng.',
    }),
    ApiResponse({
      type: VendorVoucherPageResponseDto,
      status: 200,
      description: 'Danh sách ưu đãi của gian hàng',
    }),
  );
}

export function ApiGetVendorVoucher(): MethodDecorator {
  return applyDecorators(
    ApiProblemResponses(...PROBLEMS),
    ApiOperation({ summary: 'Gian hàng xem chi tiết một ưu đãi của chính mình' }),
    ApiResponse({
      type: VendorVoucherDetailResponseDto,
      status: 200,
      description: 'Chi tiết ưu đãi',
    }),
  );
}

export function ApiCreateVendorVoucher(): MethodDecorator {
  return applyDecorators(
    ApiProblemResponses(...PROBLEMS),
    ApiOperation({
      summary: 'Gian hàng tạo ưu đãi mới',
      description: 'Mã trùng với một ưu đãi chưa xóa trả về 409.',
    }),
    ApiResponse({
      type: VendorVoucherDetailResponseDto,
      status: 201,
      description: 'Ưu đãi vừa tạo',
    }),
  );
}

export function ApiUpdateVendorVoucher(): MethodDecorator {
  return applyDecorators(
    ApiProblemResponses(...PROBLEMS),
    ApiOperation({
      summary: 'Gian hàng cập nhật ưu đãi',
      description:
        'Ưu đãi đã có lượt dùng thì khóa mã, loại giảm, giá trị giảm, mức giảm tối đa và đơn tối thiểu.',
    }),
    ApiResponse({
      type: VendorVoucherDetailResponseDto,
      status: 200,
      description: 'Ưu đãi sau khi cập nhật',
    }),
  );
}

export function ApiActivateVendorVoucher(): MethodDecorator {
  return applyDecorators(
    ApiProblemResponses(...PROBLEMS),
    ApiOperation({ summary: 'Gian hàng bật một ưu đãi' }),
    ApiResponse({
      type: VendorVoucherDetailResponseDto,
      status: 200,
      description: 'Ưu đãi đang chạy',
    }),
  );
}

export function ApiPauseVendorVoucher(): MethodDecorator {
  return applyDecorators(
    ApiProblemResponses(...PROBLEMS),
    ApiOperation({ summary: 'Gian hàng tạm dừng một ưu đãi' }),
    ApiResponse({
      type: VendorVoucherDetailResponseDto,
      status: 200,
      description: 'Ưu đãi đã tạm dừng',
    }),
  );
}

export function ApiDeleteVendorVoucher(): MethodDecorator {
  return applyDecorators(
    ApiProblemResponses(...PROBLEMS),
    ApiOperation({
      summary: 'Gian hàng xóa mềm một ưu đãi',
      description: 'Xóa mềm; mã của ưu đãi đã xóa được dùng lại cho ưu đãi mới.',
    }),
    ApiResponse({ status: 204, description: 'Đã xóa' }),
  );
}
