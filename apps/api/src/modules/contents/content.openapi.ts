import { HttpStatus, applyDecorators } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';

import { ApiProblemResponses } from '@/common/decorators/api-problem.decorator.js';

import {
  AdminBannerDetailResponseDto,
  AdminBannersPageResponseDto,
  AdminStoriesPageResponseDto,
  AdminStoryDetailResponseDto,
  PublicBannersResponseDto,
  PublicStoriesPageResponseDto,
  PublicStoryDetailResponseDto,
} from './content.response.js';

const LOCATION_HEADER = {
  Location: { description: 'Resource representation URL', schema: { type: 'string' } },
} as const;

function commonProblems(): MethodDecorator {
  return ApiProblemResponses(
    HttpStatus.BAD_REQUEST,
    HttpStatus.UNAUTHORIZED,
    HttpStatus.FORBIDDEN,
    HttpStatus.NOT_FOUND,
    HttpStatus.CONFLICT,
    HttpStatus.UNPROCESSABLE_ENTITY,
    HttpStatus.TOO_MANY_REQUESTS,
    HttpStatus.INTERNAL_SERVER_ERROR,
  );
}

/* ==========================================================================
   Banners Swagger Decorators
   ========================================================================== */

export function ApiPublicBanners(): MethodDecorator & ClassDecorator {
  return applyDecorators(ApiTags('Banners (Storefront)'));
}

export function ApiAdminBanners(): MethodDecorator & ClassDecorator {
  return applyDecorators(ApiTags('Admin Banners'), ApiBearerAuth('access-token'));
}

export function ApiGetPublicBanners(): MethodDecorator {
  return applyDecorators(
    commonProblems(),
    ApiOperation({
      summary: 'Lấy danh sách banner công khai',
      description:
        'Lấy banner đang trong lịch hiển thị (startsAt <= now < endsAt) và có status=PUBLISHED. ' +
        'Banner có CTA trỏ tới sản phẩm/vendor/câu chuyện không còn công khai sẽ tự động bị ẩn.',
    }),
    ApiResponse({
      type: PublicBannersResponseDto,
      status: 200,
      description: 'Danh sách banner hiển thị trang chủ',
    }),
  );
}

export function ApiGetAdminBanners(): MethodDecorator {
  return applyDecorators(
    commonProblems(),
    ApiOperation({ summary: 'Admin tra cứu danh sách banner' }),
    ApiResponse({
      type: AdminBannersPageResponseDto,
      status: 200,
      description: 'Danh sách banner kèm phân trang',
    }),
  );
}

export function ApiGetAdminBannerById(): MethodDecorator {
  return applyDecorators(
    commonProblems(),
    ApiOperation({ summary: 'Admin xem chi tiết banner' }),
    ApiResponse({
      type: AdminBannerDetailResponseDto,
      status: 200,
      description: 'Chi tiết banner',
    }),
  );
}

export function ApiCreateBanner(): MethodDecorator {
  return applyDecorators(
    commonProblems(),
    ApiOperation({ summary: 'Admin tạo banner mới (DRAFT)' }),
    ApiResponse({
      type: AdminBannerDetailResponseDto,
      status: 201,
      headers: LOCATION_HEADER,
      description: 'Tạo banner thành công',
    }),
  );
}

export function ApiUpdateBanner(): MethodDecorator {
  return applyDecorators(
    commonProblems(),
    ApiOperation({
      summary: 'Admin cập nhật banner (chỉ khi DRAFT)',
      description: 'Không nhận status. Muốn sửa banner đã xuất bản thì phải rút về DRAFT trước.',
    }),
    ApiResponse({
      type: AdminBannerDetailResponseDto,
      status: 200,
      description: 'Cập nhật banner thành công',
    }),
  );
}

export function ApiArchiveBanner(): MethodDecorator {
  return applyDecorators(
    commonProblems(),
    ApiOperation({ summary: 'Admin lưu kho banner (ARCHIVED, không khôi phục)' }),
    ApiResponse({ status: 204, description: 'Lưu kho thành công' }),
  );
}

export function ApiPublishBanner(): MethodDecorator {
  return applyDecorators(
    commonProblems(),
    ApiOperation({
      summary: 'Admin xuất bản banner',
      description:
        'Yêu cầu ảnh desktop/mobile phải PUBLIC/PUBLISHED và target CTA (nếu có) phải tồn tại và hợp lệ.',
    }),
    ApiResponse({
      type: AdminBannerDetailResponseDto,
      status: 200,
      description: 'Xuất bản banner thành công',
    }),
  );
}

export function ApiUnpublishBanner(): MethodDecorator {
  return applyDecorators(
    commonProblems(),
    ApiOperation({ summary: 'Admin rút banner về bản thảo (DRAFT)' }),
    ApiResponse({
      type: AdminBannerDetailResponseDto,
      status: 200,
      description: 'Rút về bản thảo thành công',
    }),
  );
}

/* ==========================================================================
   Stories Swagger Decorators
   ========================================================================== */

export function ApiPublicStories(): MethodDecorator & ClassDecorator {
  return applyDecorators(ApiTags('Stories (Storefront)'));
}

export function ApiAdminStories(): MethodDecorator & ClassDecorator {
  return applyDecorators(ApiTags('Admin Stories'), ApiBearerAuth('access-token'));
}

export function ApiGetPublicStories(): MethodDecorator {
  return applyDecorators(
    commonProblems(),
    ApiOperation({
      summary: 'Lấy danh sách câu chuyện OCOP công khai',
      description:
        'Lấy danh sách câu chuyện đã xuất bản (PUBLISHED). Tự động ẩn các câu chuyện có vendor offline hoặc tỉnh/thành phố không hoạt động.',
    }),
    ApiResponse({
      type: PublicStoriesPageResponseDto,
      status: 200,
      description: 'Danh sách thẻ câu chuyện kèm phân trang',
    }),
  );
}

export function ApiGetPublicStoryBySlug(): MethodDecorator {
  return applyDecorators(
    commonProblems(),
    ApiOperation({
      summary: 'Lấy chi tiết câu chuyện OCOP theo slug',
      description: 'Trả về toàn bộ nội dung Markdown của câu chuyện.',
    }),
    ApiResponse({
      type: PublicStoryDetailResponseDto,
      status: 200,
      description: 'Chi tiết câu chuyện OCOP',
    }),
  );
}

export function ApiGetAdminStories(): MethodDecorator {
  return applyDecorators(
    commonProblems(),
    ApiOperation({ summary: 'Admin tra cứu danh sách câu chuyện OCOP' }),
    ApiResponse({
      type: AdminStoriesPageResponseDto,
      status: 200,
      description: 'Danh sách câu chuyện kèm phân trang',
    }),
  );
}

export function ApiGetAdminStoryById(): MethodDecorator {
  return applyDecorators(
    commonProblems(),
    ApiOperation({ summary: 'Admin xem chi tiết câu chuyện OCOP' }),
    ApiResponse({
      type: AdminStoryDetailResponseDto,
      status: 200,
      description: 'Chi tiết câu chuyện',
    }),
  );
}

export function ApiCreateStory(): MethodDecorator {
  return applyDecorators(
    commonProblems(),
    ApiOperation({ summary: 'Admin tạo câu chuyện OCOP mới (DRAFT)' }),
    ApiResponse({
      type: AdminStoryDetailResponseDto,
      status: 201,
      headers: LOCATION_HEADER,
      description: 'Tạo câu chuyện thành công',
    }),
  );
}

export function ApiUpdateStory(): MethodDecorator {
  return applyDecorators(
    commonProblems(),
    ApiOperation({
      summary: 'Admin cập nhật câu chuyện (chỉ khi DRAFT)',
      description:
        'Chỉ cập nhật khi ở DRAFT. Để sửa câu chuyện đã xuất bản, cần rút về DRAFT trước.',
    }),
    ApiResponse({
      type: AdminStoryDetailResponseDto,
      status: 200,
      description: 'Cập nhật câu chuyện thành công',
    }),
  );
}

export function ApiArchiveStory(): MethodDecorator {
  return applyDecorators(
    commonProblems(),
    ApiOperation({ summary: 'Admin lưu kho câu chuyện (ARCHIVED, không khôi phục)' }),
    ApiResponse({ status: 204, description: 'Lưu kho thành công' }),
  );
}

export function ApiPublishStory(): MethodDecorator {
  return applyDecorators(
    commonProblems(),
    ApiOperation({
      summary: 'Admin xuất bản câu chuyện OCOP',
      description:
        'Yêu cầu nội dung Markdown không trống, ảnh bìa PUBLIC/PUBLISHED, vendor gắn kèm (nếu có) phải READY_FOR_SALE và active.',
    }),
    ApiResponse({
      type: AdminStoryDetailResponseDto,
      status: 200,
      description: 'Xuất bản câu chuyện thành công',
    }),
  );
}

export function ApiUnpublishStory(): MethodDecorator {
  return applyDecorators(
    commonProblems(),
    ApiOperation({ summary: 'Admin rút câu chuyện về bản thảo (DRAFT)' }),
    ApiResponse({
      type: AdminStoryDetailResponseDto,
      status: 200,
      description: 'Rút về bản thảo thành công',
    }),
  );
}
