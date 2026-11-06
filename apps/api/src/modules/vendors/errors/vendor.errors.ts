import { HttpStatus } from '@nestjs/common';

import { ERROR_CODES } from '@/common/index.js';
import { AppError } from '@/core/errors/app.error.js';

export class VendorNotFoundError extends AppError {
  readonly code = ERROR_CODES.VENDOR_NOT_FOUND;
  readonly status = HttpStatus.NOT_FOUND;

  constructor(idOrSlug: string) {
    super(`Không tìm thấy thông tin Vendor "${idOrSlug}"`, { idOrSlug });
  }
}

export class VendorSlugConflictError extends AppError {
  readonly code = ERROR_CODES.VENDOR_SLUG_CONFLICT;
  readonly status = HttpStatus.CONFLICT;

  constructor(slug: string) {
    super(`Đường dẫn slug "${slug}" đã được sử dụng bởi gian hàng khác`, { slug });
  }
}

export class VendorCollectionNotFoundError extends AppError {
  readonly code = ERROR_CODES.VENDOR_COLLECTION_NOT_FOUND;
  readonly status = HttpStatus.NOT_FOUND;
  constructor(collectionSlug: string) {
    super(`Không tìm thấy bộ sưu tập "${collectionSlug}" của gian hàng`, { collectionSlug });
  }
}

export class VendorSuspendedError extends AppError {
  readonly code = ERROR_CODES.VENDOR_SUSPENDED;
  readonly status = HttpStatus.CONFLICT;

  constructor(vendorId: string, minLiftedAt: Date) {
    super('Gian hàng đang bị tạm khoá, chỉ mở bán lại được sau khi gỡ khoá', {
      vendorId,
      minLiftedAt: minLiftedAt.toISOString(),
    });
  }
}
