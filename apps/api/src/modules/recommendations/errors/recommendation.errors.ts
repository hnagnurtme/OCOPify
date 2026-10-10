import { HttpStatus } from '@nestjs/common';

import { ERROR_CODES } from '@/common/index.js';
import { AppError } from '@/core/errors/app.error.js';

export class RecommendationSnapshotStaleError extends AppError {
  readonly code = ERROR_CODES.RECOMMENDATION_SNAPSHOT_STALE;
  readonly status = HttpStatus.CONFLICT;

  constructor(recommendationId?: string) {
    super(
      recommendationId
        ? `Snapshot gợi ý "${recommendationId}" đã hết hạn hoặc không hợp lệ. Vui lòng tải lại từ trang đầu.`
        : 'Snapshot gợi ý đã hết hạn hoặc không hợp lệ. Vui lòng tải lại từ trang đầu.',
    );
  }
}

export class InteractionBatchTooLargeError extends AppError {
  readonly code = ERROR_CODES.INTERACTION_BATCH_TOO_LARGE;
  readonly status = HttpStatus.BAD_REQUEST;

  constructor(max: number) {
    super(`Số lượng sự kiện trong một batch vượt quá giới hạn tối đa (${String(max)})`);
  }
}

export class SubjectRateLimitExceededError extends AppError {
  readonly code = ERROR_CODES.RATE_LIMIT_EXCEEDED;
  readonly status = HttpStatus.TOO_MANY_REQUESTS;

  constructor(message = 'Quá nhiều yêu cầu ghi nhận tương tác. Vui lòng thử lại sau.') {
    super(message);
  }
}
