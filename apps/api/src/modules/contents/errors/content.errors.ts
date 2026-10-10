import { HttpStatus } from '@nestjs/common';

import { ERROR_CODES } from '@/common/index.js';
import { AppError } from '@/core/errors/app.error.js';

export class BannerNotFoundError extends AppError {
  readonly code = ERROR_CODES.BANNER_NOT_FOUND;
  readonly status = HttpStatus.NOT_FOUND;

  constructor(id: string) {
    super(`Không tìm thấy banner "${id}"`, { id });
  }
}

export class BannerInvalidStateError extends AppError {
  readonly code = ERROR_CODES.BANNER_INVALID_STATE;
  readonly status = HttpStatus.CONFLICT;

  constructor(action: string, currentStatus: string) {
    super(
      `Không thể thực hiện "${action}" khi banner đang ở trạng thái "${currentStatus}". Vui lòng rút về DRAFT trước.`,
      { action, currentStatus },
    );
  }
}

export class BannerScheduleInvalidError extends AppError {
  readonly code = ERROR_CODES.BANNER_SCHEDULE_INVALID;
  readonly status = HttpStatus.UNPROCESSABLE_ENTITY;

  constructor(message = 'Thời gian kết thúc phải sau thời gian bắt đầu') {
    super(message);
  }
}

export class BannerTargetInvalidError extends AppError {
  readonly code = ERROR_CODES.BANNER_TARGET_INVALID;
  readonly status = HttpStatus.UNPROCESSABLE_ENTITY;

  constructor(reason: string, details?: Record<string, unknown>) {
    super(`Đích đến CTA của banner không hợp lệ: ${reason}`, details);
  }
}

export class BannerPublicationFailedError extends AppError {
  readonly code = ERROR_CODES.BANNER_PUBLICATION_FAILED;
  readonly status = HttpStatus.UNPROCESSABLE_ENTITY;

  constructor(reason: string, details?: Record<string, unknown>) {
    super(`Banner chưa đủ điều kiện xuất bản: ${reason}`, details);
  }
}

export class StoryNotFoundError extends AppError {
  readonly code = ERROR_CODES.STORY_NOT_FOUND;
  readonly status = HttpStatus.NOT_FOUND;

  constructor(idOrSlug: string) {
    super(`Không tìm thấy câu chuyện OCOP "${idOrSlug}"`, { idOrSlug });
  }
}

export class StorySlugConflictError extends AppError {
  readonly code = ERROR_CODES.STORY_SLUG_CONFLICT;
  readonly status = HttpStatus.CONFLICT;

  constructor(slug: string) {
    super(`Đường dẫn slug câu chuyện "${slug}" đã được sử dụng`, { slug });
  }
}

export class StoryInvalidStateError extends AppError {
  readonly code = ERROR_CODES.STORY_INVALID_STATE;
  readonly status = HttpStatus.CONFLICT;

  constructor(action: string, currentStatus: string) {
    super(
      `Không thể thực hiện "${action}" khi câu chuyện đang ở trạng thái "${currentStatus}". Vui lòng rút về DRAFT trước.`,
      { action, currentStatus },
    );
  }
}

export class StoryBodyInvalidError extends AppError {
  readonly code = ERROR_CODES.STORY_BODY_INVALID;
  readonly status = HttpStatus.UNPROCESSABLE_ENTITY;

  constructor(reason: string) {
    super(`Nội dung câu chuyện không hợp lệ: ${reason}`);
  }
}

export class StoryPublicationFailedError extends AppError {
  readonly code = ERROR_CODES.STORY_PUBLICATION_FAILED;
  readonly status = HttpStatus.UNPROCESSABLE_ENTITY;

  constructor(reason: string, details?: Record<string, unknown>) {
    super(`Câu chuyện chưa đủ điều kiện xuất bản: ${reason}`, details);
  }
}
