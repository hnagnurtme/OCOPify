import { HttpStatus } from '@nestjs/common';

import { ERROR_CODES } from '@/common/index.js';
import { AppError } from '@/core/errors/app.error.js';

export class BrowsingSessionNotFoundError extends AppError {
  readonly code = ERROR_CODES.BROWSING_SESSION_NOT_FOUND;
  readonly status = HttpStatus.NOT_FOUND;

  constructor(id?: string) {
    super(id ? `Không tìm thấy phiên duyệt web "${id}"` : 'Không tìm thấy phiên duyệt web');
  }
}

export class BrowsingSessionExpiredError extends AppError {
  readonly code = ERROR_CODES.BROWSING_SESSION_EXPIRED;
  readonly status = HttpStatus.GONE;

  constructor() {
    super('Phiên duyệt web đã hết hạn');
  }
}

export class BrowsingSessionRevokedError extends AppError {
  readonly code = ERROR_CODES.BROWSING_SESSION_REVOKED;
  readonly status = HttpStatus.GONE;

  constructor() {
    super('Phiên duyệt web đã bị thu hồi');
  }
}
